import type { CSSProperties } from 'react';
import Icon from '../components/Icon';
import { today } from '../lib/format';
import { useAdminLink } from '../lib/links';
import { STATUS, clock, longDay, num, type DayPoint, type StatusKey, type Summary } from './model';
import { Card, Go, HINT, PULSE, TITLE } from './parts';

const TILE = 'rounded-xl p-4';
const QUIET = 'bg-slate-50 dark:bg-slate-900/40';

/** Jadwal dan presensi hari ini milik pegawai yang masuk. */
export function TodayCard({ data, loading }: { data: Summary | null; loading: boolean }) {
  const info = data?.hariIni;
  const status = data?.tren?.find(point => point.tanggal === data.filter.tanggal)?.status;
  if (loading) return <Card padding=""><div aria-label="Memuat presensi hari ini" className={`m-5 h-44 ${PULSE}`} /></Card>;
  if (!info) return <Card padding=""><p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">Belum ada data presensi atau jadwal untuk hari ini. Hubungi admin OPD jika jadwal Anda belum diatur.</p></Card>;
  const quietHover = 'hover:bg-slate-100 dark:hover:bg-slate-900/70';
  return (
    <Card padding="p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-xs font-semibold uppercase tracking-widest text-primary-600 dark:text-primary-300">Hari ini</p><h2 className="mt-1 text-xl font-semibold text-slate-800 dark:text-slate-100">{longDay(info.tanggal)}</h2></div>
        {status ? <span style={{ '--tone': STATUS[status].color } as CSSProperties} className="viz-chip flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200"><Icon name={STATUS[status].icon} size="sm" /> {STATUS[status].label}</span>
          : <span className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-200">{info.jadwal || 'Tidak ada jadwal masuk'}</span>}
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Go href={info.href} className={`${TILE} ${QUIET} max-sm:col-span-2`} active={quietHover}><p className="text-xs text-slate-500 dark:text-slate-400">Jadwal kerja</p><p className="mt-2 text-lg font-semibold text-slate-800 dark:text-slate-100">{info.jadwalMasuk ? `${clock(info.jadwalMasuk)}–${clock(info.jadwalPulang)}` : 'Tidak dijadwalkan'}</p><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{info.jadwal}</p></Go>
        <Go href={info.href} className={`${TILE} bg-primary-50 dark:bg-primary-500/10`} active="hover:bg-primary-100 dark:hover:bg-primary-500/20"><p className="text-xs text-slate-500 dark:text-slate-400">Presensi masuk</p><p className={`mt-2 font-semibold text-slate-800 dark:text-slate-100 ${info.masuk ? 'text-2xl' : 'text-base sm:text-2xl'}`}>{clock(info.masuk)}</p>{info.masuk && info.wajib && <p className="mt-1 text-xs text-primary-700 dark:text-primary-300">{info.telatMenit ? `Terlambat ${num(info.telatMenit)} menit` : 'Tepat waktu'}</p>}</Go>
        <Go href={info.href} className={`${TILE} ${QUIET}`} active={quietHover}><p className="text-xs text-slate-500 dark:text-slate-400">Presensi pulang</p><p className={`mt-2 font-semibold text-slate-800 dark:text-slate-100 ${info.pulang ? 'text-2xl' : 'text-base sm:text-2xl'}`}>{clock(info.pulang)}</p></Go>
      </div>
    </Card>
  );
}

const WEEK = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const LEGEND: StatusKey[] = ['tepat', 'terlambat', 'belum', 'izin', 'menunggu', 'libur'];

export function PresenceCalendar({ items, month = today().slice(0, 7), loading }: { items: DayPoint[]; month?: string; loading: boolean }) {
  const linkOf = useAdminLink();
  const [year, number] = month.split('-').map(Number);
  const points = new Map(items.map(point => [point.tanggal, point]));
  const days = Array.from({ length: new Date(year, number, 0).getDate() }, (_, index) => {
    const date = `${month}-${String(index + 1).padStart(2, '0')}`;
    const point = points.get(date);
    const key: StatusKey = point?.status || 'libur';
    return { date, day: index + 1, point, key, ...STATUS[key] };
  });
  return (
    <Card className="h-full">
      <h2 className={TITLE}>Kalender presensi {month}</h2>
      <p className={`mb-4 mt-1 ${HINT}`}>Satu kotak satu hari. Klik tanggal untuk membuka laporan hari tersebut.</p>
      {loading ? <div aria-label="Memuat kalender" className={`h-64 ${PULSE}`} /> : <>
        <div aria-hidden="true" className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-400 dark:text-slate-500">{WEEK.map(day => <span key={day}>{day}</span>)}</div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {Array.from({ length: (new Date(year, number - 1, 1).getDay() + 6) % 7 }, (_, index) => <span key={index} />)}
          {days.map(day => {
            const text = `${longDay(day.date)}: ${day.label}${day.point?.telatMenit ? ` ${num(day.point.telatMenit)} menit` : ''}`;
            return <Go key={day.date} href={day.point?.href} title={text} label={text} style={{ '--tone': day.color } as CSSProperties} className={`viz-day flex aspect-square min-h-10 flex-col items-center justify-center gap-0.5 rounded-lg text-slate-700 transition sm:max-h-20 sm:w-full dark:text-slate-200 ${day.key === 'libur' ? 'viz-day-off' : ''}`}><span className="text-sm font-medium leading-none tabular-nums">{day.day}</span><span aria-hidden="true" className="h-3 text-[11px] leading-none text-slate-500 dark:text-slate-400">{day.glyph}</span></Go>;
          })}
        </div>
        <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">{LEGEND.filter(key => days.some(day => day.key === key)).map(key => <li key={key} className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-sm" style={{ background: STATUS[key].color }} /><Icon name={STATUS[key].icon} size="sm" className="text-slate-400" />{STATUS[key].label}</li>)}</ul>
        <details className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          <summary className="cursor-pointer py-2 font-medium text-primary-600 dark:text-primary-300">Rincian per tanggal</summary>
          <div className="max-h-64 overflow-auto"><table className="w-full text-left"><thead><tr><th className="p-2">Tanggal</th><th className="p-2">Status</th><th className="p-2 text-right">Terlambat</th></tr></thead>
            <tbody>{days.filter(day => day.key !== 'libur').map(day => { const link = linkOf(day.point?.href); return <tr key={day.date} className="border-t border-slate-100 dark:border-slate-700"><td className="p-2">{link ? <a {...link} className="underline decoration-dotted underline-offset-4">{day.date}</a> : day.date}</td><td className="p-2">{day.label}</td><td className="p-2 text-right tabular-nums">{day.point?.telatMenit ? `${num(day.point.telatMenit)} menit` : '—'}</td></tr>; })}</tbody></table></div>
        </details>
      </>}
    </Card>
  );
}
