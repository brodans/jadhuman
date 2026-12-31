import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useBackButton } from '../../hooks/useBackButton';
import Icon from '../components/Icon';
import { PageButtons } from '../components/ui';
import { errorMessage } from '../lib/api';
import { Distribution } from './charts';
import { STATUS, clock, num, readDetail, type DashboardFilter, type Detail, type DetailStart, type DetailStatus, type Group, type Person } from './model';

const ROWS = 10;
const GROUPS = 6;
const RETRIES = 4;
const STATUSES: DetailStatus[] = ['tepat', 'terlambat', 'belum', 'izin', 'menunggu', 'tanpa-jadwal'];
const GROUP_COLORS = ['var(--viz-seri-1)', 'var(--viz-tepat)', 'var(--viz-seri-2)', 'var(--viz-terlambat)', 'var(--viz-izin)'];
const labelOf = (status: DetailStatus) => status === 'tanpa-jadwal' ? 'Tanpa jadwal masuk' : STATUS[status].label;
const colorOf = (status: DetailStatus) => status === 'tanpa-jadwal' ? 'var(--viz-izin)' : STATUS[status].color;
const BUTTON = 'min-h-11 rounded-lg border border-slate-300 px-3 text-sm font-semibold hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-primary-500 dark:border-slate-600 dark:hover:bg-slate-700';
const SEARCH = 'min-h-11 w-full rounded-lg border border-slate-300 bg-transparent px-3 text-base focus-visible:outline-2 focus-visible:outline-primary-500 sm:text-sm dark:border-slate-600';
const NOTE = 'rounded-xl bg-slate-50 p-6 text-sm dark:bg-slate-800';
const TH = 'px-3 py-2 text-left text-xs font-semibold text-slate-600 dark:text-slate-300';

type Sort = { by: 'nama' | 'telat'; order: 'asc' | 'desc' };

/** Rincian bertahap: kelompok (OPD atau unit), daftar pegawai, lalu satu pegawai. */
export default function DetailDialog({ filter, start, onClose }: { filter: DashboardFilter; start: DetailStart; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [group, setGroup] = useState<{ kode: string; nama: string } | null>(start.kelompok || null);
  const [person, setPerson] = useState<Person | null>(null);
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [groupSearch, setGroupSearch] = useState('');
  const [groupPage, setGroupPage] = useState(1);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [status, setStatus] = useState<string>(start.status || '');
  const [text, setText] = useState('');
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<Sort>({ by: 'nama', order: 'asc' });
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState('');
  const [attempt, setAttempt] = useState(0);
  const scrollTop = useRef(0);
  const unit = filter.kodeInstansi ? 'unit kerja' : 'OPD';

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    titleRef.current?.focus();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    if (text.trim() === keyword) return;
    const timer = window.setTimeout(() => { setKeyword(text.trim()); setPage(1); }, 300);
    return () => window.clearTimeout(timer);
  }, [text, keyword]);

  const code = group?.kode || '';
  const needGroups = !group && !groups;
  useEffect(() => {
    if (!code && !needGroups) { setLoading(false); setFailure(''); return; }
    let active = true;
    let timer: number | undefined;
    const run = async (tries: number) => {
      try {
        const result = await readDetail(filter, { metrik: start.metrik, rentang: start.rentang, kelompok: code, status: code ? status : start.status, cari: code ? keyword : '', halaman: code ? page : 1, batas: ROWS, urut: sort.by, arah: sort.order });
        if (!active) return;
        if (!result) {
          if (tries >= RETRIES) throw new Error('Rincian masih dihitung. Coba lagi beberapa saat lagi.');
          timer = window.setTimeout(() => void run(tries + 1), 5000);
          return;
        }
        if (code) setDetail(result); else setGroups(result.kelompok || []);
        setLoading(false);
      } catch (error) {
        if (!active) return;
        setFailure(errorMessage(error, 'Rincian presensi gagal dimuat.'));
        setLoading(false);
      }
    };
    setLoading(true);
    setFailure('');
    void run(0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [filter, start, code, needGroups, status, keyword, page, sort, attempt]);

  const toTop = () => { bodyRef.current?.scrollTo(0, 0); titleRef.current?.focus(); };
  const openGroup = (key: string) => {
    const found = groups?.find(item => item.kode === key);
    if (!found) return;
    setGroup(found); setDetail(null); setStatus(start.status || ''); setText(''); setKeyword(''); setPage(1); setSort({ by: 'nama', order: 'asc' });
    toTop();
  };
  const openPerson = (row: Person) => { scrollTop.current = bodyRef.current?.scrollTop || 0; setPerson(row); toTop(); };
  const canBack = !!person || (!!group && !start.kelompok);
  const back = () => {
    if (person) { setPerson(null); requestAnimationFrame(() => bodyRef.current?.scrollTo(0, scrollTop.current)); return; }
    setGroup(null); setDetail(null); toTop();
  };
  useBackButton(() => { if (canBack) back(); else onClose(); return true; }, true);

  const pickStatus = (key: string) => { setStatus(current => current === key ? '' : key); setPage(1); };
  const sortBy = (by: Sort['by']) => { setSort(current => ({ by, order: current.by === by ? current.order === 'asc' ? 'desc' : 'asc' : by === 'nama' ? 'asc' : 'desc' })); setPage(1); };
  const arrow = (by: Sort['by']) => sort.by === by ? sort.order === 'asc' ? '↑' : '↓' : '↕';
  const ariaSort = (by: Sort['by']) => sort.by === by ? sort.order === 'asc' ? 'ascending' as const : 'descending' as const : undefined;

  const found = (groups || []).filter(item => item.nama.toLocaleLowerCase('id').includes(groupSearch.trim().toLocaleLowerCase('id')));
  const members = (groups || []).reduce((sum, item) => sum + item.jumlah, 0);
  const parts = STATUSES.flatMap(key => detail?.status?.[key] ? [{ key, label: labelOf(key), nilai: detail.status[key], color: colorOf(key) }] : []);
  const people = detail?.items || [];
  const total = detail?.total || 0;
  const date = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' }).format(new Date(`${filter.tanggal}T00:00:00+07:00`));

  return createPortal(
    <div className="jtl">
      <dialog ref={dialogRef} aria-labelledby="detail-presensi-judul" onClose={event => { if (!event.currentTarget.open) onClose(); }} onClick={event => { if (event.target === event.currentTarget) onClose(); }}
        className="viz-dialog m-auto w-[calc(100%_-_3rem)] max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl max-sm:mb-0 max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
        <div className="flex max-h-[92dvh] min-w-0 flex-col max-sm:min-h-[60dvh]">
          <header className="flex shrink-0 items-start justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-6 dark:border-slate-700 dark:bg-slate-900">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-primary-700 dark:text-primary-300">{date} <span aria-hidden="true">·</span> {start.label}</p>
              <h2 ref={titleRef} id="detail-presensi-judul" tabIndex={-1} className="mt-1 break-words text-lg font-semibold focus:outline-none sm:text-2xl">{person?.nama || group?.nama || `Rincian per ${unit}`}</h2>
            </div>
            <button type="button" aria-label="Tutup rincian presensi" onClick={onClose} className={`${BUTTON} grid size-11 shrink-0 place-items-center !px-0`}><Icon name="close" size="xl" /></button>
          </header>
          <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6">
            {canBack && <nav aria-label="Tahapan rincian presensi" className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600 dark:text-slate-300"><button type="button" onClick={back} className={`${BUTTON} inline-flex items-center gap-1`}><Icon name="arrow-left" /> {person ? 'Daftar pegawai' : `Daftar ${unit}`}</button><span aria-current="step">{person ? 'Rincian pegawai' : 'Status dan daftar pegawai'}</span></nav>}
            {failure && !person && <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200"><p>{failure}</p><button type="button" onClick={() => setAttempt(current => current + 1)} className={BUTTON}>Coba lagi</button></div>}
            {person ? <PersonDetail person={person} /> : !group ? (
              loading && !groups ? <p role="status" className={NOTE}>Memuat distribusi presensi…</p>
                : groups?.length ? <>
                  <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                    <p className="text-sm font-medium">{num(members)} pegawai di {num(groups.length)} {unit}</p>
                    {groups.length > 5 && <label className="grid w-full gap-1 text-sm sm:w-64">Cari {unit}<input type="search" value={groupSearch} onChange={event => { setGroupSearch(event.target.value); setGroupPage(1); }} className={SEARCH} /></label>}
                  </div>
                  {found.length ? <Distribution title={`Distribusi per ${unit}`} total={members} onSelect={openGroup} items={found.slice((groupPage - 1) * GROUPS, groupPage * GROUPS).map((item, index) => ({ key: item.kode, label: item.nama, nilai: item.jumlah, color: groups.length <= 5 ? GROUP_COLORS[index] : GROUP_COLORS[0] }))} />
                    : <p className={NOTE}>Tidak ada {unit} yang cocok dengan pencarian.</p>}
                  {found.length > GROUPS && <div className="mt-4 flex justify-center"><PageButtons page={groupPage} last={Math.ceil(found.length / GROUPS)} onChange={setGroupPage} /></div>}
                </> : !failure && <p className={NOTE}>Belum ada pegawai untuk pilihan presensi ini.</p>
            ) : <>
              {parts.length > 0 && (
                <section className="mb-5 rounded-xl border border-slate-200 p-3 sm:p-4 dark:border-slate-700">
                  <div className="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Status presensi</h3>{status && <button type="button" onClick={() => pickStatus(status)} className={BUTTON}>Semua status</button>}</div>
                  <Distribution title="Saring pegawai menurut status presensi" items={parts} total={parts.reduce((sum, part) => sum + part.nilai, 0)} active={status} onSelect={pickStatus} />
                </section>
              )}
              <section aria-busy={loading}>
                <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                  <div><h3 className="font-semibold">Daftar pegawai</h3>{status && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{labelOf(status as DetailStatus)}</p>}</div>
                  <label className="grid w-full gap-1 text-sm sm:w-64">Cari nama atau NIP<input type="search" value={text} onChange={event => setText(event.target.value)} className={SEARCH} /></label>
                </div>
                {loading ? <p role="status" className={NOTE}>Memuat daftar pegawai…</p> : failure ? null : !people.length ? <p className={NOTE}>Tidak ada pegawai yang cocok dengan pilihan ini.</p> : <>
                  <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
                    <table className="w-full table-fixed text-sm">
                      <caption className="sr-only">Rincian presensi pegawai {group.nama}</caption>
                      <thead className="bg-slate-50 dark:bg-slate-800"><tr>
                        <th scope="col" aria-sort={ariaSort('nama')} className={TH}><button type="button" onClick={() => sortBy('nama')} className="min-h-11 text-left hover:text-primary-700 dark:hover:text-primary-300">Pegawai <span aria-hidden="true">{arrow('nama')}</span></button></th>
                        <th scope="col" className={`${TH} w-[37%] sm:w-[26%]`}>Status</th>
                        <th scope="col" className={`${TH} hidden w-[16%] sm:table-cell`}>Masuk</th>
                        <th scope="col" aria-sort={ariaSort('telat')} className={`${TH} hidden w-[16%] sm:table-cell`}><button type="button" onClick={() => sortBy('telat')} className="min-h-11 text-left hover:text-primary-700 dark:hover:text-primary-300">Telat <span aria-hidden="true">{arrow('telat')}</span></button></th>
                      </tr></thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                        {people.map((row, index) => (
                          <tr key={row.nip || index} className="hover:bg-slate-50 dark:hover:bg-slate-800/70">
                            <td className="px-3 py-1"><button type="button" onClick={() => openPerson(row)} className="flex min-h-11 w-full items-center justify-between gap-1 py-1 text-left text-primary-700 focus-visible:outline-2 focus-visible:outline-primary-500 dark:text-primary-300"><span className="min-w-0 break-words"><span className="block font-semibold">{row.nama}</span>{row.nip && <span className="block text-xs tabular-nums text-slate-600 dark:text-slate-300">{row.nip}</span>}</span><Icon name="chevron-right" /></button></td>
                            <td className="break-words px-3 py-2 text-xs"><span className="inline-flex items-start gap-1.5"><span aria-hidden="true" className="mt-1 size-2 shrink-0 rounded-full" style={{ background: colorOf(row.status) }} />{labelOf(row.status)}</span>{row.masuk && <span className="mt-1 block text-slate-600 sm:hidden dark:text-slate-300">{clock(row.masuk)} WIB{row.telatMenit ? ` · +${num(row.telatMenit)} mnt` : ''}</span>}</td>
                            <td className="hidden px-3 py-2 tabular-nums sm:table-cell">{row.masuk ? clock(row.masuk) : '—'}</td>
                            <td className="hidden px-3 py-2 tabular-nums sm:table-cell">{row.masuk && row.telatMenit ? `${num(row.telatMenit)} mnt` : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 max-sm:justify-center">
                    <span aria-live="polite" className="text-sm text-slate-600 dark:text-slate-300">{num((page - 1) * ROWS + 1)}–{num(Math.min(page * ROWS, total))} dari {num(total)} pegawai</span>
                    {total > ROWS && <PageButtons page={page} last={Math.ceil(total / ROWS)} onChange={setPage} />}
                  </div>
                </>}
              </section>
            </>}
          </div>
        </div>
      </dialog>
    </div>, document.body);
}

function PersonDetail({ person }: { person: Person }) {
  const facts = [['NIP', person.nip], ['Instansi', person.instansi], ['Unit kerja', person.unor], ['Jadwal kerja', person.jadwal]];
  const times = [
    { title: 'Presensi masuk', due: person.jadwalMasuk, done: person.masuk, missed: person.belumMasuk, late: person.masuk ? person.telatMenit || 0 : 0 },
    { title: 'Presensi pulang', due: person.jadwalPulang, done: person.pulang, missed: person.belumPulang, late: 0 },
  ];
  const line = 'flex flex-wrap justify-between gap-2';
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
        <span className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5 text-sm font-semibold dark:bg-slate-800"><span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: colorOf(person.status) }} />{labelOf(person.status)}</span>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">{facts.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-slate-600 dark:text-slate-300">{label}</dt><dd className="mt-1 break-words font-semibold">{value || '—'}</dd></div>)}</dl>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {times.map(item => (
          <section key={item.title} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
            <h3 className="font-semibold">{item.title}</h3>
            <dl className="mt-3 space-y-2 text-sm"><div className={line}><dt>Terjadwal</dt><dd className="font-semibold tabular-nums">{item.due ? `${clock(item.due)} WIB` : '—'}</dd></div><div className={line}><dt>Tercatat</dt><dd className="font-semibold tabular-nums">{item.done ? `${clock(item.done)} WIB` : 'Belum tercatat'}</dd></div></dl>
            {item.missed && <p className="mt-3 text-sm font-medium text-red-700 dark:text-red-300">Batas jadwal presensi sudah lewat.</p>}
            {item.late > 0 && <p className="mt-3 text-sm font-medium text-amber-800 dark:text-amber-300">Terlambat {num(item.late)} menit</p>}
          </section>
        ))}
      </div>
    </div>
  );
}
