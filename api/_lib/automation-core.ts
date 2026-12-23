/**
 * JADHUMAN Automation Runner
 * - Runs in GitHub Actions (cron) or manually.
 * - Reads automation config from Firestore via firebase-admin.
 * - Executes due presensi/produktifitas presets against Ponorogo API.
 *
 * Required env:
 *   FIREBASE_SERVICE_ACCOUNT  - JSON or base64 JSON service account
 *   (optional) FIREBASE_PROJECT_ID
 *   (optional) AUTOMATION_DRY_RUN=1
 *   (optional) AUTOMATION_FORCE=1  - ignore random-time gate (still respects dedup)
 */
import admin from 'firebase-admin';

type HariKerja = 0|1|2|3|4|5|6;

interface Account {
  id: string; label: string; idPegawai: string; nip: string; nama: string;
  deviceId: string; latitude: string; longitude: string; idLokasi: string;
  kodeInstansi: string; kodeUnor: string; workMode: string; versi: string;
  bedgenumber: string; enabled: boolean;
}
interface Location { id: string; accountId: string; nama: string; latitude: number; longitude: number; }
interface Photo { id: string; nama: string; dataUrl: string; url?: string; kategori?: string; }
interface AutoProduktifitasItem {
  presetId?: string;
  tipe: 'mulai_tupoksi' | 'mulai_non_tupoksi';
  idTupoksi?: string;
  namaTupoksi?: string;
  tugas?: string;
  keterangan?: string;
}
interface Preset {
  id: string; accountId: string; kind: 'presensi'|'produktifitas'; nama: string;
  tipe: string; jamMulai: string; jamSelesai: string; hariAktif: HariKerja[];
  aktif: boolean;
  presensi?: { lokasiIds: string[]; stockFotoIds: string[]; autoProduktifitas?: AutoProduktifitasItem[] };
  produktifitas?: { tipe: string; idTupoksi?: string; namaTupoksi?: string; tugas?: string; keterangan?: string; stockFotoIds?: string[] };
}

const COLL_ACCOUNTS = 'automation_accounts';
const COLL_PRESETS = 'automation_presets';
const COLL_LOCATIONS = 'automation_locations';
const COLL_PHOTOS = 'automation_stock_photos';
const COLL_LOGS = 'automation_logs';
const COLL_RUNTIME = 'automation_runtime';
const COLL_META = 'automation_meta';

const PONOROGO_BASE = 'http://103.109.206.102:8089/Ponorogo-absensApi/index.php';
function isDryRun() { return process.env.AUTOMATION_DRY_RUN === '1'; }
function isForce() { return process.env.AUTOMATION_FORCE === '1'; }

function log(...args: any[]) { console.log('[automation]', ...args); }
function warn(...args: any[]) { console.warn('[automation]', ...args); }
function errlog(...args: any[]) { console.error('[automation]', ...args); }

function initFirebase() {
  if (admin.apps.length) return admin.app();
  let saRaw = process.env.FIREBASE_SERVICE_ACCOUNT || '';
  if (!saRaw) {
    // fallback to individual env vars for minimal setup
    const projectId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n');
    if (projectId && clientEmail && privateKey) {
      return admin.initializeApp({ credential: admin.credential.cert({ projectId, clientEmail, privateKey }) });
    }
    throw new Error('Missing FIREBASE_SERVICE_ACCOUNT (or FIREBASE_PROJECT_ID+FIREBASE_CLIENT_EMAIL+FIREBASE_PRIVATE_KEY)');
  }
  saRaw = saRaw.trim();
  if (!saRaw.startsWith('{')) {
    // base64
    saRaw = Buffer.from(saRaw, 'base64').toString('utf8');
  }
  const sa = JSON.parse(saRaw);
  if (sa.private_key) sa.private_key = sa.private_key.replace(/\\n/g, '\n');
  return admin.initializeApp({ credential: admin.credential.cert(sa), projectId: sa.project_id });
}

function getWIBDate(): Date {
  const now = new Date();
  // WIB = UTC+7
  return new Date(now.getTime() + 7 * 60 * 60 * 1000);
}
function todayWIB(): string {
  return getWIBDate().toISOString().slice(0, 10);
}
function nowHHMM(): string {
  const d = getWIBDate();
  return `${String(d.getUTCHours()).padStart(2,'0')}:${String(d.getUTCMinutes()).padStart(2,'0')}`;
}
function wibDay(): HariKerja {
  return getWIBDate().getUTCDay() as HariKerja;
}
function toMenit(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm||'').trim());
  if (!m) return -1;
  const h = +m[1], mm = +m[2];
  if (h<0||h>23||mm<0||mm>59) return -1;
  return h*60+mm;
}
function dalamRentang(mulai: string, selesai: string, sekarang: string): boolean {
  const a=toMenit(mulai), b=toMenit(selesai), c=toMenit(sekarang);
  if (a<0||b<0||c<0) return false;
  if (a<=b) return c>=a && c<=b;
  return c>=a || c<=b;
}
function waktuAcakDeterministik(presetId: string, tanggal: string, mulai: string, selesai: string): string | null {
  const a=toMenit(mulai), b=toMenit(selesai);
  if (a<0||b<0||!tanggal) return null;
  const durasi=(b-a+1440)%1440;
  const seed=`${presetId}:${tanggal}`;
  let hash=2166136261;
  for (let i=0;i<seed.length;i++) hash=Math.imul(hash ^ seed.charCodeAt(i), 16777619);
  const menit=(a + ((hash>>>0)%(durasi+1))) % 1440;
  return `${String(Math.floor(menit/60)).padStart(2,'0')}:${String(menit%60).padStart(2,'0')}`;
}
function waktuSudahTiba(presetId: string, tanggal: string, mulai: string, selesai: string, sekarang: string): boolean {
  const a=toMenit(mulai), b=toMenit(selesai), c=toMenit(sekarang);
  const target=waktuAcakDeterministik(presetId, tanggal, mulai, selesai);
  if (a<0||b<0||c<0||!target) return false;
  const durasi=(b-a+1440)%1440;
  const berjalan=(c-a+1440)%1440;
  const targetBerjalan=(toMenit(target)-a+1440)%1440;
  return berjalan <= durasi && berjalan >= targetBerjalan;
}

async function postPonorogo(endpoint: string, payload: Record<string, any>): Promise<any> {
  const url = `${PONOROGO_BASE}${endpoint}`;
  const params = new URLSearchParams();
  for (const [k,v] of Object.entries(payload)) {
    if (v !== undefined && v !== null) params.append(k, String(v));
  }
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept': 'application/json, text/plain, */*',
    },
    body: params.toString(),
  });
  const text = await res.text();
  try { return JSON.parse(text); } catch { return { raw: text, httpStatus: res.status }; }
}

function pickRandom<T>(arr: T[]): T | null {
  if (!arr.length) return null;
  return arr[Math.floor(Math.random() * arr.length)];
}


function isServerAccepted(res: any): boolean {
  if (!res || typeof res !== 'object') return false;
  // explicit failure
  if (res.success === false || res.status === false) return false;
  if (res.success === 'false' || res.status === 'false' || res.status === '0') return false;
  // explicit success
  if (res.success === true || res.success === 'true' || res.success === 1 || res.success === '1') return true;
  if (res.status === true || res.status === 'true' || res.status === 1 || res.status === '1' || res.status === 'success') return true;
  if (res.code === 200 || res.code === '200') return true;
  // if HTTP error shape from our parser
  if (res.httpStatus && Number(res.httpStatus) >= 400) return false;
  return false;
}
function stripDataUrl(dataUrl: string): string {
  const m = /^data:.*?;base64,(.*)$/s.exec(dataUrl || '');
  return m ? m[1] : (dataUrl || '');
}

async function resolvePhotoBase64(photo: Photo): Promise<string | null> {
  const src = String(photo?.dataUrl || photo?.url || '').trim();
  if (!src) return null;
  // data URL
  if (src.startsWith('data:image/')) {
    const b64 = stripDataUrl(src);
    return b64 || null;
  }
  // raw base64 (no prefix)
  if (/^[A-Za-z0-9+/=\s]+$/.test(src) && src.length > 100 && !src.startsWith('http') && !src.startsWith('/')) {
    return src.replace(/\s/g, '');
  }
  // URL or path - fetch and convert
  try {
    let url = src;
    if (url.startsWith('/')) url = `${PONOROGO_BASE}${url}`;
    else if (!/^https?:\/\//i.test(url)) url = `${PONOROGO_BASE}/${url.replace(/^\/+/, '')}`;
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'image/*,*/*;q=0.8' } });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length) return null;
    return buf.toString('base64');
  } catch {
    return null;
  }
}

const AUTO_END_MINUTES = 120;

function parseWibDate(ts: string): number {
  if (!ts) return NaN;
  const s = String(ts).trim();
  // "YYYY-MM-DD HH:mm:ss" atau ISO - perlakukan sebagai WIB jika tanpa offset
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(s) && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(s)) {
    const iso = s.replace(' ', 'T');
    const ms = Date.parse(iso + '+07:00');
    return ms;
  }
  const ms = Date.parse(s.replace(' ', 'T'));
  return ms;
}

async function autoEndOngoingProduktivitas(db: admin.firestore.Firestore, accounts: Account[], tanggal: string, presets: Preset[], photos: Photo[]) {
  let ended = 0, checked = 0, errors = 0;
  const details: string[] = [];
  for (const acc of accounts) {
    if (!acc?.enabled || !acc?.idPegawai) continue;
    try {
      const res = await postPonorogo('/Tupoksi/ambilDataAktivitas', {
        id_pegawai: acc.idPegawai,
        tgl_mulai: tanggal,
        tgl_akhir: tanggal,
      });
      const rows = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
      const active = rows.filter((x: any) => {
        const st = String(x?.status || '').toUpperCase();
        const selesai = x?.tgl_selesai;
        return st === 'BELUM DIAKHIRI' || st === 'PROSES' || selesai === null || selesai === undefined || selesai === '';
      });
      if (active.length === 0) continue;

      // Cari foto stok produktivitas dari preset yang terakhir memulai aktivitas,
      // lalu fallback ke seluruh preset produktivitas aktif milik akun ini.
      const accountProdPresets = presets.filter(p => p.kind === 'produktifitas' && p.accountId === acc.id && p.aktif !== false);
      let preferredPreset: Preset | undefined;
      try {
        const lastSnap = await db.collection(COLL_RUNTIME).doc(`lastprod_${acc.id}`).get();
        const lastPresetId = lastSnap.exists ? String((lastSnap.data() as any)?.presetId || '') : '';
        if (lastPresetId) preferredPreset = accountProdPresets.find(p => p.id === lastPresetId);
      } catch { /* abaikan, pakai fallback */ }
      const photoSources = preferredPreset ? [preferredPreset] : accountProdPresets;
      const fotoIds = Array.from(new Set(photoSources.flatMap(p => p.produktifitas?.stockFotoIds || [])));
      const fotoKandidat = fotoIds
        .map(id => photos.find(p => p.id === id))
        .filter((p): p is Photo => !!p && p.kategori === 'produktifitas');

      for (const task of active) {
        checked++;
        const taskId = String(task?.id || task?.id_log || task?.id_aktifitas || '').trim();
        if (!taskId) continue;
        const startMs = parseWibDate(String(task?.tgl_mulai || task?.tgl || ''));
        if (!Number.isFinite(startMs)) continue;
        const elapsedMin = (Date.now() - startMs) / 60000;
        if (elapsedMin < AUTO_END_MINUTES) continue;

        const dedupKey = `${acc.id}__autoend__${taskId}__${tanggal}`;
        const dedupRef = db.collection(COLL_RUNTIME).doc(dedupKey);
        const dedupSnap = await dedupRef.get();
        if (dedupSnap.exists && (dedupSnap.data() as any)?.executed) continue;

        if (isDryRun()) {
          details.push(`[DRY] ${acc.nama || acc.nip}: ${taskId} (${Math.floor(elapsedMin)}m)`);
          ended++;
          continue;
        }

        // Pilih acak foto stok produktivitas untuk lampiran pengakhiran aktivitas.
        let chosenPhoto: Photo | null = null;
        let lampiranBase64 = '';
        const shuffled = [...fotoKandidat].sort(() => Math.random() - 0.5);
        for (const ph of shuffled) {
          const b64 = await resolvePhotoBase64(ph);
          if (b64) { chosenPhoto = ph; lampiranBase64 = b64; break; }
        }

        const payload = {
          id_pegawai: acc.idPegawai,
          id_aktifitas: taskId,
          id_log: taskId,
          id: taskId,
          lampiran: lampiranBase64,
          lokasi: '',
        };

        const endRes = await postPonorogo('/Tupoksi/akhiriAktivitas', payload);
        const ok = isServerAccepted(endRes);
        const nowMs = Date.now();
        const msg = String(endRes?.message || endRes?.msg || (ok ? 'Auto-akhiri 2 jam' : 'Gagal auto-akhiri')).slice(0, 300);
        await dedupRef.set({
          key: dedupKey, accountId: acc.id, taskId, tanggal,
          executed: ok, executedAt: nowMs, status: ok ? 'success' : 'failed',
          message: msg, elapsedMin: Math.floor(elapsedMin),
          fotoId: chosenPhoto?.id || '', presetId: preferredPreset?.id || '',
          _server: admin.firestore.FieldValue.serverTimestamp(),
        }, { merge: true });
        await db.collection(COLL_LOGS).doc(`${dedupKey}_${nowMs}`).set({
          accountId: acc.id, presetId: preferredPreset?.id || 'auto-end',
          presetNama: preferredPreset ? `Auto Akhiri: ${preferredPreset.nama}` : 'Auto Akhiri Produktivitas (2 jam)',
          accountLabel: acc.label || acc.nama || acc.nip,
          kind: 'produktifitas', tipe: 'auto_end', tanggal,
          status: ok ? 'success' : 'failed', message: msg,
          executedAt: nowMs, trigger: 'cron',
          _server: admin.firestore.FieldValue.serverTimestamp(),
        }, { merge: true });

        if (ok) { ended++; details.push(`OK ${acc.nama || acc.nip}:${taskId}${chosenPhoto ? ` [foto]` : ''}`); }
        else { errors++; details.push(`FAIL ${acc.nama || acc.nip}:${taskId} ${msg}`); }
      }
    } catch (e: any) {
      errors++;
      warn('autoEnd check failed for', acc.id, e?.message || e);
    }
  }
  return { ended, checked, errors, details };
}

export async function runAutomation() {
  const app = initFirebase();
  const db = admin.firestore();
  log('Firebase initialized', app.options.projectId || '');

  const metaSnap = await db.collection(COLL_META).doc('global').get();
  const meta = metaSnap.exists ? metaSnap.data() as any : {};
  if (meta.schedulerEnabled === false) {
    log('Scheduler disabled globally. Exit.');
    return;
  }

  const tanggal = todayWIB();
  const hhmm = nowHHMM();
  const day = wibDay();
  log(`Now WIB: ${tanggal} ${hhmm} (day ${day}) dryRun=${isDryRun()} force=${isForce()}`);

  const [accSnap, presetSnap, locSnap, photoSnap] = await Promise.all([
    db.collection(COLL_ACCOUNTS).get(),
    db.collection(COLL_PRESETS).get(),
    db.collection(COLL_LOCATIONS).get(),
    db.collection(COLL_PHOTOS).get(),
  ]);
  const accounts = accSnap.docs.map(d => ({ id: d.id, ...d.data() } as Account));
  const presets = presetSnap.docs.map(d => ({ id: d.id, ...d.data() } as Preset));
  const locations = locSnap.docs.map(d => ({ id: d.id, ...d.data() } as Location));
  const photos = photoSnap.docs.map(d => ({ id: d.id, ...d.data() } as Photo));

  log(`Loaded: ${accounts.length} accounts, ${presets.length} presets, ${locations.length} locations, ${photos.length} photos`);

  // Auto-akhiri produktivitas yang sudah berjalan >= 2 jam.
  const autoEnd = await autoEndOngoingProduktivitas(db, accounts.filter(a => a.enabled), tanggal, presets, photos);
  log(`Auto-end produktivitas: ended=${autoEnd.ended} checked=${autoEnd.checked} errors=${autoEnd.errors}`);

  const accById = new Map(accounts.map(a => [a.id, a]));

  let executed = 0, skipped = 0, failed = 0;
  const summary: string[] = [...autoEnd.details.slice(0, 10)];

  for (const preset of presets) {
    try {
      if (!preset.aktif) { skipped++; continue; }
      const acc = accById.get(preset.accountId);
      if (!acc) { warn('Account not found for preset', preset.id); skipped++; continue; }
      if (!acc.enabled) { skipped++; continue; }
      if (!Array.isArray(preset.hariAktif) || !preset.hariAktif.includes(day)) { skipped++; continue; }
      if (!dalamRentang(preset.jamMulai, preset.jamSelesai, hhmm)) { skipped++; continue; }

      // dedup runtime
      const runtimeKey = `${preset.accountId}__${preset.id}__${tanggal}`;
      const runtimeRef = db.collection(COLL_RUNTIME).doc(runtimeKey);
      const runtimeSnap = await runtimeRef.get();
      const runtime = runtimeSnap.exists ? (runtimeSnap.data() as any) : {};

      if (runtime.executed === true) { skipped++; continue; }

      const randomTime = waktuAcakDeterministik(preset.id, tanggal, preset.jamMulai, preset.jamSelesai);
      if (!isForce() && randomTime) {
        if (!waktuSudahTiba(preset.id, tanggal, preset.jamMulai, preset.jamSelesai, hhmm)) {
          // not yet
          continue;
        }
      }

      log(`Executing preset ${preset.nama} (${preset.kind}/${preset.tipe}) for ${acc.nama || acc.nip}`);

      let status: 'success'|'failed'|'skipped' = 'success';
      let message = '';
      let detail = '';

      if (preset.kind === 'presensi') {
        const res = await executePresensi(acc, preset, locations, photos);
        status = res.ok ? 'success' : 'failed';
        message = res.message;
        detail = res.detail || '';
        // Auto-start produktifitas setelah presensi sukses
        if (res.ok && preset.presensi?.autoProduktifitas?.length) {
          const autos = preset.presensi.autoProduktifitas.slice(0, 3);
          for (let i = 0; i < autos.length; i++) {
            const ap = autos[i];
            try {
              // Jika item merujuk preset produktivitas yang sudah ada, ambil konfigurasi
              // terbaru dari preset tersebut (termasuk foto stok pengakhiran).
              const linkedPreset = ap.presetId ? presets.find(p => p.id === ap.presetId && p.kind === 'produktifitas' && p.accountId === preset.accountId) : undefined;
              const cfg = linkedPreset?.produktifitas;
              const apTipe = (cfg?.tipe === 'mulai_non_tupoksi' || (!cfg?.tipe && ap.tipe === 'mulai_non_tupoksi')) ? 'mulai_non_tupoksi' : 'mulai_tupoksi';
              const apNama = linkedPreset?.nama || (apTipe === 'mulai_non_tupoksi' ? (ap.tugas || `Auto Produktifitas ${i+1}`) : (ap.namaTupoksi || `Auto Tupoksi ${i+1}`));
              const apPreset: Preset = {
                id: linkedPreset?.id || `${preset.id}_auto_${i}`,
                accountId: preset.accountId,
                kind: 'produktifitas',
                nama: apNama,
                tipe: apTipe,
                jamMulai: preset.jamMulai,
                jamSelesai: preset.jamSelesai,
                hariAktif: preset.hariAktif,
                aktif: true,
                produktifitas: {
                  tipe: apTipe,
                  idTupoksi: cfg?.idTupoksi || ap.idTupoksi || '',
                  namaTupoksi: cfg?.namaTupoksi || ap.namaTupoksi || '',
                  tugas: cfg?.tugas || ap.tugas || '',
                  keterangan: cfg?.keterangan || ap.keterangan || `Auto setelah presensi: ${preset.nama}`,
                  stockFotoIds: cfg?.stockFotoIds || [],
                },
              };
              const apRes = await executeProduktifitas(acc, apPreset);
              if (apRes.ok && !isDryRun()) {
                await db.collection(COLL_RUNTIME).doc(`lastprod_${acc.id}`).set({
                  key: `lastprod_${acc.id}`, accountId: acc.id,
                  presetId: linkedPreset?.id || apPreset.id,
                  fotoIds: cfg?.stockFotoIds || [],
                  executedAt: Date.now(),
                  _server: admin.firestore.FieldValue.serverTimestamp(),
                }, { merge: true });
              }
              const apNowMs = Date.now();
              const apLogDoc = {
                accountId: acc.id,
                presetId: linkedPreset?.id || preset.id,
                presetNama: `[Auto dari ${preset.nama}] ${apPreset.nama}`,
                accountLabel: acc.label || acc.nama || acc.nip,
                kind: 'produktifitas' as const,
                tipe: apTipe,
                tanggal,
                status: apRes.ok ? 'success' : 'failed',
                message: apRes.message.slice(0, 500),
                detail: (apRes.detail || '').slice(0, 1000),
                executedAt: apNowMs,
                trigger: 'cron',
                _server: admin.firestore.FieldValue.serverTimestamp(),
              };
              if (!isDryRun()) {
                await db.collection(COLL_LOGS).doc(`${runtimeKey}_auto${i}_${apNowMs}`).set(apLogDoc, { merge: true });
              }
              message += ` | AutoProd#${i+1}: ${apRes.ok ? 'OK' : 'FAIL'} ${apRes.message.slice(0, 80)}`;
              summary.push(`${apRes.ok ? 'OK' : 'FAIL'} ${acc.nama}:AutoProd#${i+1}(${apPreset.nama})`);
              if (!apRes.ok) failed++;
              else executed++;
            } catch (e: any) {
              message += ` | AutoProd#${i+1}: ERROR ${String(e?.message || e).slice(0, 60)}`;
              warn('Auto produktifitas failed', e);
            }
          }
        }
      } else if (preset.kind === 'produktifitas') {
        const res = await executeProduktifitas(acc, preset);
        status = res.ok ? 'success' : 'failed';
        message = res.message;
        detail = res.detail || '';
        // Simpan preset terakhir yang memulai produktivitas agar auto-akhiri
        // memakai foto stok produktivitas dari preset tersebut.
        if (res.ok && !isDryRun()) {
          await db.collection(COLL_RUNTIME).doc(`lastprod_${acc.id}`).set({
            key: `lastprod_${acc.id}`, accountId: acc.id, presetId: preset.id,
            fotoIds: preset.produktifitas?.stockFotoIds || [],
            executedAt: Date.now(),
            _server: admin.firestore.FieldValue.serverTimestamp(),
          }, { merge: true });
        }
      } else {
        status = 'skipped';
        message = 'Jenis preset tidak dikenal';
      }

      const nowMs = Date.now();
      const logDoc = {
        accountId: acc.id,
        presetId: preset.id,
        presetNama: preset.nama,
        accountLabel: acc.label || acc.nama || acc.nip,
        kind: preset.kind,
        tipe: preset.tipe,
        tanggal,
        status,
        message: message.slice(0, 500),
        detail: detail.slice(0, 1000),
        executedAt: nowMs,
        trigger: 'cron',
        _server: admin.firestore.FieldValue.serverTimestamp(),
      };

      if (!isDryRun()) {
        await db.collection(COLL_LOGS).doc(`${runtimeKey}_${nowMs}`).set(logDoc, { merge: true });
        await runtimeRef.set({
          key: runtimeKey, accountId: acc.id, presetId: preset.id, tanggal,
          randomTime: randomTime || '', executed: status !== 'failed' ? true : false,
          // if failed, allow retry? keep executed=false so it can retry in next cron window
          executedAt: nowMs, status, message: message.slice(0, 300),
          _server: admin.firestore.FieldValue.serverTimestamp(),
        }, { merge: true });
      }

      if (status === 'success') { executed++; summary.push(`OK ${acc.nama}:${preset.nama}`); }
      else if (status === 'failed') { failed++; summary.push(`FAIL ${acc.nama}:${preset.nama} - ${message}`); }
      else { skipped++; }

      log(`Result ${status}: ${message}`);
    } catch (e: any) {
      failed++;
      errlog('Preset error', preset?.id, e?.message || e);
    }
  }

  // best-effort log retention: keep newest 500 logs, delete older than 3 days
  if (!isDryRun()) {
    try {
      const cutoff = Date.now() - 3 * 24 * 60 * 60 * 1000;
      const logSnap = await db.collection(COLL_LOGS).get();
      const allLogs = logSnap.docs.map(d => ({ id: d.id, t: Number((d.data() as any).executedAt || 0) }))
        .sort((a,b) => b.t - a.t);
      const toDelete = allLogs.filter((l, i) => i >= 500 || (l.t > 0 && l.t < cutoff));
      for (let i = 0; i < toDelete.length; i += 400) {
        const batch = db.batch();
        toDelete.slice(i, i + 400).forEach(l => batch.delete(db.collection(COLL_LOGS).doc(l.id)));
        await batch.commit();
      }
      if (toDelete.length) log(`Pruned ${toDelete.length} old logs`);
    } catch (e: any) {
      warn('Log retention failed', e?.message || e);
    }
  }

  const runSummary = `${tanggal} ${hhmm} WIB - ok:${executed} fail:${failed} skip:${skipped}`;
  if (!isDryRun()) {
    await db.collection(COLL_META).doc('global').set({
      lastRunAt: Date.now(),
      lastRunSummary: runSummary,
      lastRunDetail: summary.slice(0, 30).join(' | ').slice(0, 1500),
      _server: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });
  }

  log('Done.', runSummary);
  return { ok: true, summary: runSummary, executed, failed, skipped };
}

async function executePresensi(acc: Account, preset: Preset, locations: Location[], photos: Photo[]) {
  const cfg = preset.presensi || { lokasiIds: [], stockFotoIds: [] };
  const fotoCandidates = (cfg.stockFotoIds || []).map(id => photos.find(p => p.id === id)).filter(Boolean) as Photo[];
  const foto = pickRandom(fotoCandidates);
  if (!foto) return { ok: false, message: 'Tidak ada foto stok untuk preset presensi.' };

  const lampiranBase64 = await resolvePhotoBase64(foto);
  if (!lampiranBase64) return { ok: false, message: 'Foto stok tidak dapat diproses (format/link tidak valid).' };

  // pick location
  let lat = acc.latitude, lng = acc.longitude, idLokasi = acc.idLokasi;
  const locCandidates = (cfg.lokasiIds || []).map(id => locations.find(l => l.id === id)).filter(Boolean) as Location[];
  const pickedLoc = pickRandom(locCandidates);
  if (pickedLoc) {
    lat = String(pickedLoc.latitude);
    lng = String(pickedLoc.longitude);
    idLokasi = String(pickedLoc.id);
  }

  const tanggal = todayWIB();
  const payload: Record<string, any> = {
    tanggal,
    keterangan: 'Presensi Reguler',
    lampiran: lampiranBase64,
    sim_serial: acc.deviceId,
    lattitude: lat,
    longitude: lng,
    imei: acc.deviceId,
    kode_instansi: acc.kodeInstansi,
    kode_unor: acc.kodeUnor,
    id_lokasi: idLokasi,
    work_mode: acc.workMode || '1',
    id_pegawai: acc.idPegawai,
    nip: acc.nip,
    bedgenumber: acc.bedgenumber || acc.deviceId,
    versi: acc.versi || '2.0.0',
  };

  if (isDryRun()) return { ok: true, message: '[DRY RUN] Presensi siap dikirim', detail: `lat=${lat},lng=${lng}` };

  const res = await postPonorogo('/login/absen_mobile', payload);
  const ok = isServerAccepted(res);
  const message = res?.message || res?.msg || (ok ? 'Presensi berhasil' : 'Presensi gagal - server tidak menerima');
  return { ok, message: String(message), detail: JSON.stringify(res).slice(0, 800) };
}

async function executeProduktifitas(acc: Account, preset: Preset) {
  const cfg = preset.produktifitas || { tipe: 'mulai_tupoksi' };
  const isNon = cfg.tipe === 'mulai_non_tupoksi' || preset.tipe === 'mulai_non_tupoksi';
  const endpoint = isNon ? '/Tupoksi/simpanNonTupoksi' : '/Tupoksi/simpanTupoksi';
  const payload: Record<string, any> = {
    id_pegawai: acc.idPegawai,
    lokasi: '',
  };
  if (isNon) {
    payload.tugas = cfg.tugas || preset.nama || 'Aktivitas Otomatis';
    payload.keterangan = cfg.keterangan || '';
    payload.deskr_tupoksi = cfg.keterangan || '';
  } else {
    payload.id_tupoksi = cfg.idTupoksi || '';
    payload.deskr_tupoksi = cfg.keterangan || cfg.namaTupoksi || preset.nama || '';
    payload.keterangan = cfg.keterangan || cfg.namaTupoksi || preset.nama || '';
  }

  if (isDryRun()) return { ok: true, message: `[DRY RUN] Produktifitas ${isNon ? 'non-tupoksi' : 'tupoksi'} siap dikirim` };

  const res = await postPonorogo(endpoint, payload);
  const ok = isServerAccepted(res);
  const message = res?.message || res?.msg || (ok ? 'Produktifitas berhasil dimulai' : 'Produktifitas gagal - server tidak menerima');
  return { ok, message: String(message), detail: JSON.stringify(res).slice(0, 800) };
}

// Library module - no CLI auto-run. See scripts/automation-runner.ts for CLI entry.
