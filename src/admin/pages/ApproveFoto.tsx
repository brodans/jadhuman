import { useCallback, useEffect, useRef, useState } from 'react';
import { adminApi, listRows, unwrap } from '../lib/api';
import { useInstansi } from '../components/Board';
import Icon from '../components/Icon';
import { Autocomplete, SimpleSelect } from '../components/inputs';
import { Button, HeaderButton, Modal, PageButtons, Panel } from '../components/ui';
import { confirmAction, toast, toastError } from '../lib/feedback';
import { formatDate } from '../lib/format';
import { photoSources, useAttachment } from '../lib/lampiran';
import type { Row } from '../types';

const ENDPOINT = '/pegawai-foto/approval';
const SIZES = [24, 48, 96];
type Status = 'menunggu' | 'disetujui';
const STATUS = [
  { key: 'menunggu', title: 'Menunggu persetujuan', icon: 'timer-sand', tone: 'bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-300' },
  { key: 'disetujui', title: 'Sudah disetujui', icon: 'check-decagram', tone: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300' },
] as const;
const initials = (name: unknown) => String(name || '').replace(/[^A-Za-z\s]/g, '').split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0].toUpperCase()).join('') || '?';
const idsOf = (response: unknown): string[] => { const { ids } = unwrap(response); return Array.isArray(ids) ? ids.map(String) : []; };
const nameOf = (row: Row) => String(row.nama || row.nip || '');

function Photo({ row, large }: { row: Row; large?: boolean }) {
  const { file, loading } = useAttachment(photoSources(row.foto));
  if (file) return <img src={file.url} alt={large ? nameOf(row) : ''} className={large ? 'max-h-[65vh] w-auto object-contain' : 'size-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]'} />;
  return <span className={`flex flex-col items-center justify-center gap-1 text-slate-400 ${large ? 'h-80' : 'size-full'}`}><span className={`${large ? 'text-5xl' : 'text-3xl'} font-bold`}>{initials(row.nama)}</span><span className={large ? 'text-xs' : 'text-[11px]'}>{loading ? 'Memuat foto' : 'Foto tidak dapat dimuat'}</span></span>;
}

export default function ApproveFoto({ onBack }: { onBack: () => void }) {
  const instansi = useInstansi();
  const [status, setStatus] = useState<Status>('menunggu');
  const [text, setText] = useState('');
  const [query, setQuery] = useState({ q: '', page: 1, pageSize: SIZES[0] });
  const [data, setData] = useState<{ items: Row[]; total: number }>({ items: [], total: 0 });
  const [counts, setCounts] = useState({ menunggu: 0, disetujui: 0 });
  const [loading, setLoading] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  const [opened, setOpened] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const allRef = useRef<HTMLInputElement>(null);
  const reload = useCallback(() => setVersion(current => current + 1), []);
  const waiting = status === 'menunggu';
  const kodeInstansi = instansi.value;

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(current => current.q === text.trim() ? current : { ...current, q: text.trim(), page: 1 }), 400);
    return () => window.clearTimeout(timer);
  }, [text]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    listRows(ENDPOINT, { status, kodeInstansi, q: query.q, pageNumber: query.page, pageSize: query.pageSize }).then(({ items, total, raw }) => {
      if (!active) return;
      const last = Math.max(1, Math.ceil(total / query.pageSize));
      if (!items.length && total > 0 && query.page > last) return setQuery(current => ({ ...current, page: last }));
      const summary = (raw as { ringkasan?: Row } | null)?.ringkasan;
      setData({ items, total });
      setCounts({ menunggu: Number(summary?.menunggu) || 0, disetujui: Number(summary?.disetujui) || 0 });
      setPicked(current => current.filter(id => items.some(row => String(row.id) === id)));
      setOpened(current => current === null || !items.length ? null : Math.min(current, items.length - 1));
    }, error => { if (active) { setData({ items: [], total: 0 }); toastError(error); } }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [status, kodeInstansi, query, version]);

  const { items, total } = data;
  const allPicked = items.length > 0 && items.every(row => picked.includes(String(row.id)));
  useEffect(() => { if (allRef.current) allRef.current.indeterminate = !allPicked && picked.length > 0; }, [allPicked, picked]);
  const toggle = (id: string) => setPicked(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  const approve = async (ids: string[]) => {
    if (!ids.length || busy) return;
    setBusy(true);
    try {
      const done = idsOf(await adminApi({ path: ENDPOINT, method: 'POST', payload: { ids } }));
      const skipped = ids.length - done.length;
      if (done.length) toast(`${done.length} foto profil disetujui${skipped ? `. ${skipped} foto dilewati karena sudah disetujui atau di luar instansi Anda` : ''}`);
      else toast('Tidak ada foto yang disetujui. Foto sudah disetujui atau di luar instansi Anda', 'warning');
      setPicked([]);
      reload();
    } catch (error) { toastError(error); } finally { setBusy(false); }
  };
  const cancel = async (row: Row) => {
    if (busy || !await confirmAction(`Batalkan persetujuan foto ${nameOf(row)}?`, 'Foto akan kembali ke daftar Menunggu persetujuan.')) return;
    setBusy(true);
    try {
      const done = idsOf(await adminApi({ path: `${ENDPOINT}/batal`, method: 'POST', payload: { ids: [String(row.id)] } }));
      if (done.length) toast(`Persetujuan foto ${nameOf(row)} dibatalkan`);
      else toast('Persetujuan tidak dibatalkan. Foto belum disetujui atau di luar instansi Anda', 'warning');
      reload();
    } catch (error) { toastError(error); } finally { setBusy(false); }
  };

  const person = opened === null ? null : items[opened] || null;
  const step = useCallback((delta: number) => setOpened(current => current === null || !items.length ? current : (current + delta + items.length) % items.length), [items.length]);
  useEffect(() => {
    if (opened === null) return;
    const move = (event: KeyboardEvent) => { if (event.key === 'ArrowRight') step(1); else if (event.key === 'ArrowLeft') step(-1); };
    window.addEventListener('keydown', move);
    return () => window.removeEventListener('keydown', move);
  }, [opened, step]);
  const filtered = !!query.q || (!!kodeInstansi && !instansi.locked);
  const empty = filtered ? ['Tidak ada foto yang cocok', 'Ubah instansi atau kata kunci pencarian.'] : waiting ? ['Semua foto sudah disetujui', 'Tidak ada foto profil yang menunggu persetujuan.'] : ['Belum ada foto yang disetujui', 'Foto yang disetujui akan tampil di sini.'];
  const input = 'h-11 w-full rounded-lg border border-slate-300 bg-transparent text-sm text-slate-800 outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500 dark:border-slate-600 dark:text-slate-100';
  const arrow = 'absolute top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-slate-900/55 text-white hover:bg-slate-900/80';
  const term = 'text-[10px] font-semibold uppercase tracking-wider text-slate-400';
  const cardButton = 'flex h-9 w-full items-center justify-center gap-1.5 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50';

  return (
    <Panel title="Approve Foto Profil" onBack={onBack} padding="p-4 sm:p-6" tools={<HeaderButton icon="refresh" label="Muat Ulang" onClick={reload} />}>
      <div className="space-y-5">
        <p className="flex items-start gap-2 text-sm text-slate-500 dark:text-slate-400"><Icon name="information-outline" size="md" className="mt-0.5 shrink-0" /> Foto profil yang diunggah pegawai lewat aplikasi mobile menunggu persetujuan di sini. Unggahan lewat web langsung disetujui.</p>
        <div role="tablist" aria-label="Status foto" className="grid gap-3 sm:grid-cols-2">{STATUS.map(item => {
          const current = item.key === status;
          return <button key={item.key} type="button" role="tab" aria-selected={current} onClick={() => { if (!current) { setStatus(item.key); setPicked([]); setQuery({ ...query, page: 1 }); } }} className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-colors ${current ? 'border-primary-500 bg-primary-50 ring-1 ring-primary-500 dark:bg-primary-950/30' : 'border-slate-200 hover:border-primary-300 dark:border-slate-700'}`}><span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${item.tone}`}><Icon name={item.icon} size="lg" /></span><span className="min-w-0"><span className="block text-xl font-bold leading-none tabular-nums text-slate-900 dark:text-white">{counts[item.key].toLocaleString('id-ID')}</span><span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{item.title}</span></span></button>;
        })}</div>
        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-5"><Autocomplete variant="outline" value={kodeInstansi} options={instansi.choices} disabled={instansi.locked} clearable={!instansi.locked} placeholder="Semua instansi" onChange={value => { instansi.setValue(value); setQuery({ ...query, page: 1 }); }} /></div>
          <label className="relative md:col-span-5"><span className="sr-only">Cari nama atau NIP</span><Icon name="magnify" size="lg" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input type="search" value={text} placeholder="Cari nama atau NIP" onChange={event => setText(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') setQuery({ ...query, q: text.trim(), page: 1 }); }} className={`${input} pl-10 pr-3`} /></label>
          <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 md:col-span-2"><span className="whitespace-nowrap">Tampilkan</span><div className="min-w-[84px] flex-1"><SimpleSelect ariaLabel="Tampilkan" value={query.pageSize} options={SIZES.map(size => ({ value: size, label: String(size) }))} onChange={value => setQuery({ ...query, page: 1, pageSize: Number(value) })} /></div></div>
        </div>
        {waiting && items.length > 0 && (
          <div className="sticky top-20 z-10 -mx-1 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white/95 px-4 py-2.5 shadow-sm backdrop-blur dark:border-slate-700 dark:bg-slate-800/95">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-200"><input ref={allRef} type="checkbox" checked={allPicked} onChange={() => setPicked(allPicked ? [] : items.map(row => String(row.id)))} className="h-4 w-4 accent-primary-600" /> Pilih semua di halaman ini <span className="text-xs font-normal text-slate-500">({items.length})</span></label>
            <div className="flex items-center gap-2">
              {picked.length > 0 && <><span className="text-sm text-slate-600 dark:text-slate-300"><strong className="tabular-nums">{picked.length}</strong> dipilih</span><Button variant="ghost" size="sm" onClick={() => setPicked([])}>Batal pilih</Button></>}
              <Button color="success" size="sm" icon="check-all" loading={busy} disabled={!picked.length} onClick={() => void approve(picked)}>Setujui{picked.length ? ` (${picked.length})` : ''}</Button>
            </div>
          </div>
        )}
        {loading && !items.length ? <div role="status" aria-label="Memuat foto" className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">{Array.from({ length: 12 }, (_, index) => <div key={index} className="animate-pulse overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700"><div className="aspect-[3/4] bg-slate-100 dark:bg-slate-700" /><div className="space-y-2 p-3"><div className="h-3.5 w-3/4 rounded bg-slate-100 dark:bg-slate-700" /><div className="h-3 w-1/2 rounded bg-slate-100 dark:bg-slate-700" /></div></div>)}</div>
          : !items.length ? <div className="flex min-h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 px-6 py-12 text-center dark:border-slate-600"><span className={`flex h-16 w-16 items-center justify-center rounded-2xl ${waiting && !filtered ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40' : 'bg-slate-100 text-slate-400 dark:bg-slate-700'}`}><Icon name={waiting && !filtered ? 'check-all' : 'image-search-outline'} size={36} /></span><h3 className="mt-4 text-sm font-bold text-slate-800 dark:text-slate-100">{empty[0]}</h3><p className="mt-1 max-w-md text-xs text-slate-500">{empty[1]}</p></div>
          : <ul className={`grid grid-cols-2 gap-4 transition-opacity sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 ${loading ? 'opacity-60' : ''}`}>{items.map((row, index) => {
            const id = String(row.id);
            const chosen = picked.includes(id);
            return (
              <li key={id}><article className={`group relative flex h-full flex-col overflow-hidden rounded-xl border bg-white transition dark:bg-slate-800 ${chosen ? 'border-primary-500 ring-2 ring-primary-500' : 'border-slate-200 hover:border-primary-300 hover:shadow-md dark:border-slate-700'}`}>
                <button type="button" role={waiting ? 'checkbox' : undefined} aria-checked={waiting ? chosen : undefined} aria-label={`${waiting ? 'Pilih' : 'Lihat'} foto ${nameOf(row)}`} onClick={() => waiting ? toggle(id) : setOpened(index)} className="flex flex-1 flex-col text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500">
                  <span className="relative block aspect-[3/4] w-full overflow-hidden bg-slate-100 dark:bg-slate-900/40"><Photo row={row} />{waiting ? <span aria-hidden="true" className={`absolute left-2 top-2 flex h-6 w-6 items-center justify-center rounded-md border-2 shadow-sm transition-colors ${chosen ? 'border-primary-600 bg-primary-600 text-white' : 'border-white bg-white/80 text-transparent'}`}><Icon name="check-bold" size="sm" /></span> : <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-emerald-600/90 px-2 py-0.5 text-[10px] font-semibold text-white"><Icon name="check-decagram" size="xs" /> Disetujui</span>}</span>
                  <span className="block space-y-0.5 p-3"><span title={String(row.nama || '')} className="line-clamp-1 block text-sm font-semibold text-slate-800 dark:text-slate-100">{String(row.nama || '-')}</span><span className="block font-mono text-[11px] text-slate-500">{String(row.nip || '')}</span><span title={[row.unor, row.instansi].filter(Boolean).join(' · ')} className="line-clamp-2 block text-[11px] leading-snug text-slate-500 dark:text-slate-400">{String(row.unor || row.instansi || '-')}</span>{!waiting && !!row.approveAt && <span className="block pt-1 text-[11px] text-emerald-700 dark:text-emerald-300">{formatDate(row.approveAt, true)}</span>}</span>
                </button>
                <button type="button" title="Perbesar" aria-label={`Perbesar foto ${nameOf(row)}`} onClick={() => setOpened(index)} className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900/55 text-white opacity-100 transition hover:bg-slate-900/80 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"><Icon name="magnify-plus-outline" size="md" /></button>
                <div className="border-t border-slate-100 p-2 dark:border-slate-700">{waiting ? <button type="button" disabled={busy} onClick={() => void approve([id])} className={`${cardButton} text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40`}><Icon name="check" size="sm" />Setujui</button> : <button type="button" disabled={busy} onClick={() => void cancel(row)} className={`${cardButton} text-red-600 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/40`}><Icon name="undo-variant" size="sm" />Batalkan</button>}</div>
              </article></li>
            );
          })}</ul>}
        {total > query.pageSize && <PageButtons page={query.page} last={Math.ceil(total / query.pageSize)} onChange={page => { setQuery({ ...query, page }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />}
      </div>
      <Modal open={!!person} title="Foto Profil" size="lg" onClose={() => setOpened(null)} footer={person && (person.approve
        ? <><Button color="danger" variant="outline" icon="undo-variant" loading={busy} onClick={() => void cancel(person)}>Batalkan persetujuan</Button><Button variant="outline" onClick={() => setOpened(null)}>Tutup</Button></>
        : <><Button variant="outline" icon={picked.includes(String(person.id)) ? 'checkbox-marked' : 'checkbox-blank-outline'} disabled={busy} onClick={() => toggle(String(person.id))}>{picked.includes(String(person.id)) ? 'Dipilih' : 'Pilih'}</Button><Button color="success" icon="check" loading={busy} onClick={() => void approve([String(person.id)])}>Setujui & lanjut</Button></>)}>
        {person && opened !== null && (
          <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_240px]">
            <div className="relative flex items-center justify-center overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-900/50"><Photo key={String(person.id)} row={person} large />{items.length > 1 && <><button type="button" title="Sebelumnya" aria-label="Sebelumnya" onClick={() => step(-1)} className={`${arrow} left-2`}><Icon name="chevron-left" size="xl" /></button><button type="button" title="Berikutnya" aria-label="Berikutnya" onClick={() => step(1)} className={`${arrow} right-2`}><Icon name="chevron-right" size="xl" /></button></>}</div>
            <dl className="space-y-3 text-sm">
              {([['Nama', person.nama, 'font-semibold'], ['NIP', person.nip, 'font-mono'], ['Instansi', person.instansi, ''], ['Unit Kerja', person.unor, '']] as const).map(([label, value, className]) => <div key={label}><dt className={term}>{label}</dt><dd className={`mt-0.5 text-slate-700 dark:text-slate-200 ${className}`}>{String(value || '-')}</dd></div>)}
              <div><dt className={term}>Status</dt><dd className="mt-1">{person.approve ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"><Icon name="check-decagram" size="xs" /> Disetujui {person.approveAt ? formatDate(person.approveAt, true) : ''}</span> : <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"><Icon name="timer-sand" size="xs" /> Menunggu persetujuan</span>}</dd></div>
              <p className="pt-1 text-[11px] text-slate-400">{opened + 1} / {items.length} · gunakan ← → untuk berpindah</p>
            </dl>
          </div>
        )}
      </Modal>
    </Panel>
  );
}
