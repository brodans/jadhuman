import { useEffect, useState } from 'react';
import Icon from '../components/Icon';
import { STATUS, num, percent, type Bucket, type Slice, type StatusKey } from './model';
import { COUNT, Card, Go, HINT, PULSE, TITLE } from './parts';

/* ── Donat status presensi ──────────────────────────────────────────── */

const ORDER: StatusKey[] = ['tepat', 'terlambat', 'belum', 'izin'];
const RADIUS = 80;
const ROUND = 2 * Math.PI * RADIUS;
const GAP = 2;

type CompositionProps = { title: string; subtitle: string; items: Slice[]; waiting?: number; waitingHref?: string; loading: boolean; onSelect?: (status: StatusKey) => void };

export function Composition({ title, subtitle, items, waiting = 0, waitingHref, loading, onSelect }: CompositionProps) {
  const [focus, setFocus] = useState<StatusKey | null>(null);
  const [drawn, setDrawn] = useState(false);
  const slices = ORDER.map(key => ({ key, label: STATUS[key].label, nilai: items.find(item => item.key === key)?.nilai ?? 0, href: items.find(item => item.key === key)?.href }));
  const total = slices.reduce((sum, slice) => sum + slice.nilai, 0);
  const scheduled = slices.filter(slice => slice.key !== 'izin').reduce((sum, slice) => sum + slice.nilai, 0);
  const present = slices[0].nilai + slices[1].nilai;
  const several = slices.filter(slice => slice.nilai > 0).length > 1;
  const focused = slices.find(slice => slice.key === focus);
  useEffect(() => {
    if (loading || !total) return;
    const frame = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(frame);
  }, [loading, total]);
  let offset = 0;
  const arcs = slices.map(slice => {
    const size = total ? slice.nilai / total * ROUND : 0;
    const arc = { ...slice, offset, length: Math.max(0, size - (several && size > GAP * 2 ? GAP : 0)) };
    offset += size;
    return arc;
  });
  return (
    <Card className="flex h-full flex-col">
      <div className="flex items-start justify-between gap-3">
        <div><h2 className={TITLE}>{title}</h2><p className={`mt-1 ${HINT}`}>{subtitle}</p></div>
        {!loading && total > 0 && <span className={COUNT}>{num(total)} jadwal</span>}
      </div>
      {loading ? (
        <div aria-label="Memuat komposisi" className="mt-5 flex flex-1 flex-col items-center gap-5">
          <div className="size-44 animate-pulse rounded-full border-[22px] border-slate-100 dark:border-slate-700" />
          <div className="w-full space-y-3">{ORDER.map(key => <div key={key} className={`h-5 ${PULSE}`} />)}</div>
        </div>
      ) : <>
        <div className="mt-4 flex flex-1 flex-col justify-center gap-5 sm:max-xl:flex-row sm:max-xl:items-center">
          <div className="relative mx-auto w-full max-w-44 shrink-0 sm:max-w-52">
            <svg viewBox="0 0 200 200" className="block w-full -rotate-90" role="img" aria-label={`${title}: ${slices.map(slice => `${slice.label} ${slice.nilai}`).join(', ')}.`}>
              <circle cx="100" cy="100" r={RADIUS} fill="none" strokeWidth="22" stroke="var(--viz-kosong)" />
              {arcs.map(arc => arc.length > 0 && (
                <circle key={arc.key} cx="100" cy="100" r={RADIUS} fill="none" className="viz-arc" stroke={STATUS[arc.key].color} strokeWidth={focus === arc.key ? 26 : 22} strokeDasharray={`${drawn ? arc.length : 0} ${ROUND}`} strokeDashoffset={-arc.offset}
                  opacity={focus && focus !== arc.key ? 0.3 : 1} onMouseEnter={() => setFocus(arc.key)} onMouseLeave={() => setFocus(null)} onClick={() => onSelect?.(arc.key)} />
              ))}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              {focused ? <><span className="text-4xl font-semibold leading-none text-slate-800 dark:text-slate-100">{percent(focused.nilai, total)}%</span><span className="mt-1.5 max-w-28 text-[11px] leading-tight text-slate-500 dark:text-slate-400">{focused.label.toLowerCase()} · {num(focused.nilai)}</span></>
                : total ? <><span className="text-4xl font-semibold leading-none tracking-tight text-slate-800 sm:text-5xl dark:text-slate-100">{percent(present, scheduled)}<span className="text-2xl">%</span></span><span className="mt-1.5 max-w-28 text-[11px] leading-tight text-slate-500 dark:text-slate-400">sudah presensi masuk</span></>
                : <><span className="text-4xl font-semibold leading-none text-slate-300 dark:text-slate-600">—</span><span className="mt-1.5 max-w-32 text-[11px] leading-tight text-slate-500 dark:text-slate-400">Belum ada jadwal yang jatuh tempo</span></>}
            </div>
          </div>
          <ul className="min-w-0 flex-1 max-sm:-mx-2 xl:flex-none">
            {slices.map(slice => (
              <li key={slice.key}>
                <Go href={slice.href} onClick={onSelect && (() => onSelect(slice.key))} onHover={inside => setFocus(inside ? slice.key : null)} className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition ${focus === slice.key ? 'bg-slate-50 dark:bg-slate-700/40' : ''}`} active="hover:bg-slate-50 dark:hover:bg-slate-700/40">
                  <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${slice.nilai ? '' : 'opacity-40'}`} style={{ background: STATUS[slice.key].color }} />
                  <Icon name={STATUS[slice.key].icon} size="sm" className="text-slate-400 dark:text-slate-500" />
                  <span className="min-w-0 flex-1 text-sm leading-tight text-slate-600 dark:text-slate-300">{slice.label}</span>
                  <span className="shrink-0 text-right text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-100">{num(slice.nilai)}</span>
                  <span className="w-9 shrink-0 text-right text-xs tabular-nums text-slate-500 dark:text-slate-400">{percent(slice.nilai, total)}%</span>
                  {onSelect && <Icon name="chevron-right" className="text-slate-500" />}
                </Go>
              </li>
            ))}
          </ul>
        </div>
        {waiting > 0 && (
          <div className="mt-3 flex items-center gap-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
            <Icon name="timer-sand" />
            <Go href={waitingHref} onClick={onSelect && (() => onSelect('menunggu'))} className="flex min-h-11 items-center text-left" active="font-semibold text-primary-700 underline underline-offset-4 dark:text-primary-300">{num(waiting)} jadwal belum jatuh tempo</Go>
          </div>
        )}
      </>}
    </Card>
  );
}

/* ── Sebaran jam masuk ──────────────────────────────────────────────── */

function niceMax(value: number) {
  if (value <= 4) return 4;
  const scale = 10 ** Math.floor(Math.log10(value));
  return ([1, 2, 2.5, 5, 10].find(step => step * scale >= value) ?? 10) * scale;
}

const LEGEND = ['tepat', 'terlambat'] as const;

export function ArrivalChart({ items, loading, subtitle, onSelect }: { items: Bucket[]; loading: boolean; subtitle: string; onSelect?: (range: string, label: string) => void }) {
  const [hover, setHover] = useState(-1);
  const totals = items.map(item => item.tepat + item.terlambat);
  const highest = Math.max(0, ...totals);
  const max = niceMax(highest);
  const peak = highest > 0 ? totals.indexOf(highest) : -1;
  const last = items.length - 1;
  const heightOf = (value: number) => value / max * 100;
  const rangeOf = (index: number) => index === 0 ? `sebelum ${items[1]?.jam ?? items[0].jam}` : index === last ? `${items[index].jam} ke atas` : `${items[index].jam}–${items[index + 1].jam}`;
  const tick = (index: number) => {
    const dot = (value: string) => value.replace(':', '.');
    const { jam } = items[index];
    return index === 0 ? `<${dot(items[1]?.jam ?? jam)}` : index === last ? `${dot(jam)}+` : jam.endsWith(':00') ? dot(jam) : '';
  };
  const open = (index: number) => onSelect?.(items[index].jam, `Jam masuk ${rangeOf(index)} WIB`);
  return (
    <Card className="flex h-full flex-col">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className={TITLE}>Sebaran jam presensi masuk</h2>
          <p className={`mt-1 ${HINT}`}>{subtitle}{peak >= 0 && <> Puncak <b className="font-semibold text-slate-700 dark:text-slate-200">{rangeOf(peak)}</b> · {num(highest)} orang.</>}</p>
        </div>
        <ul className="flex shrink-0 items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
          {LEGEND.map(key => <li key={key} className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-sm" style={{ background: STATUS[key].color }} /><Icon name={STATUS[key].icon} size="sm" className="text-slate-400" />{STATUS[key].label}</li>)}
        </ul>
      </div>
      {loading ? <div aria-label="Memuat sebaran" className="mt-5 flex h-56 flex-1 items-end gap-1 sm:gap-2">{Array.from({ length: 17 }, (_, index) => <div key={index} className="flex-1 animate-pulse rounded-t bg-slate-100 dark:bg-slate-700" style={{ height: `${20 + index * 37 % 60}%` }} />)}</div> : <>
        <div className="relative mt-7 flex min-h-56 flex-1 flex-col sm:min-h-64 lg:mt-8">
          <div className="relative flex-1 pl-9">
            {[max, Math.round(max / 2), 0].map(value => (
              <div key={value} className="absolute inset-x-0 flex translate-y-1/2 items-center" style={{ bottom: `${heightOf(value)}%` }}>
                <span className="w-9 pr-1.5 text-right text-[10px] leading-none tabular-nums text-slate-400 dark:text-slate-500">{num(value)}</span>
                <span className={`h-px flex-1 ${value === 0 ? 'bg-slate-300 dark:bg-slate-600' : 'bg-slate-100 dark:bg-slate-700/60'}`} />
              </div>
            ))}
            <div className="absolute inset-y-0 left-9 right-0 flex items-end">
              {items.map((item, index) => {
                const total = totals[index];
                return (
                  <Go key={item.jam} onClick={onSelect && total ? () => open(index) : undefined} onHover={inside => setHover(inside ? index : -1)} label={onSelect && total ? `Jam ${rangeOf(index)}, ${num(item.tepat)} tepat waktu dan ${num(item.terlambat)} terlambat` : undefined} className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end focus-visible:z-10">
                    {index === peak && <span className="mb-1 text-[10px] font-semibold tabular-nums text-slate-600 dark:text-slate-300">{num(total)}</span>}
                    <span className={`viz-bar flex w-[70%] max-w-6 flex-col justify-end overflow-hidden rounded-t sm:w-[62%] ${hover >= 0 && hover !== index ? 'opacity-35' : ''}`} style={{ height: `${heightOf(total)}%` }}>
                      {item.terlambat > 0 && <span className="block shrink-0" style={{ height: `${item.terlambat / total * 100}%`, background: STATUS.terlambat.color }} />}
                      {item.terlambat > 0 && item.tepat > 0 && <span className="block h-0.5 shrink-0 bg-[var(--viz-surface)]" />}
                      {item.tepat > 0 && <span className="block flex-1" style={{ background: STATUS.tepat.color }} />}
                    </span>
                    {hover === index && total > 0 && (
                      <span role="tooltip" className={`pointer-events-none absolute z-10 w-max rounded-lg bg-slate-900 px-3 py-2 text-left text-xs text-white shadow-lg dark:bg-slate-700 ${index < items.length / 3 ? 'left-0' : index > items.length * 2 / 3 ? 'right-0' : ''}`} style={{ bottom: `min(calc(${heightOf(total)}% + ${index === peak ? 1.5 : 0.5}rem), calc(100% - 1.5rem))` }}>
                        <span className="block font-semibold">{rangeOf(index)}</span><span className="mt-1 block tabular-nums">{num(item.tepat)} tepat waktu · {num(item.terlambat)} terlambat</span>
                      </span>
                    )}
                  </Go>
                );
              })}
            </div>
            {!highest && <p className="absolute inset-0 flex items-center justify-center pl-9 text-center text-sm text-slate-500 dark:text-slate-400">Belum ada presensi masuk pada tanggal ini.</p>}
          </div>
          <div aria-hidden="true" className="mt-2 flex pl-9 text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
            {items.map((item, index) => <span key={item.jam} className={`flex min-w-0 flex-1 justify-center whitespace-nowrap ${index === 0 || index === last ? 'invisible sm:visible' : index === 1 || index === last - 1 ? 'sm:invisible' : ''}`}><span>{tick(index)}</span></span>)}
          </div>
        </div>
        {onSelect && highest > 0 && (
          <label className="mt-4 grid w-full gap-1 text-sm font-medium text-slate-700 sm:max-w-xs dark:text-slate-200">
            Pilih jam untuk melihat pegawai
            <select aria-haspopup="dialog" value="" onChange={event => open(Number(event.target.value))} className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-primary-500 sm:text-sm dark:border-slate-600 dark:bg-slate-800">
              <option value="" disabled>Pilih rentang waktu</option>
              {items.map((item, index) => totals[index] > 0 && <option key={item.jam} value={index}>{rangeOf(index)} · {num(totals[index])} pegawai</option>)}
            </select>
          </label>
        )}
      </>}
    </Card>
  );
}

/* ── Pembagian dalam dialog rincian ─────────────────────────────────── */

export type Part = { key: string; label: string; nilai: number; color: string };
const SMALL = 2 * Math.PI * 42;

/** Donat kecil bila bagiannya sedikit dan lengkap, selain itu daftar berbatang. */
export function Distribution({ items, total, title, active, onSelect }: { items: Part[]; total: number; title: string; active?: string; onSelect: (key: string) => void }) {
  const donut = items.length > 0 && items.length <= 5 && total > 0 && items.reduce((sum, item) => sum + item.nilai, 0) === total;
  const most = Math.max(1, ...items.map(item => item.nilai));
  let offset = 0;
  return (
    <div className={`grid min-w-0 items-center gap-4 ${donut ? 'sm:grid-cols-[9.5rem_minmax(0,1fr)]' : ''}`}>
      {donut && (
        <div className="relative mx-auto size-36 sm:size-[9.5rem]">
          <svg viewBox="0 0 112 112" className="size-full -rotate-90" aria-hidden="true">
            <circle cx="56" cy="56" r="42" fill="none" stroke="var(--viz-kosong)" strokeWidth="18" />
            {items.map(item => {
              const size = item.nilai / total * SMALL;
              const start = offset;
              offset += size;
              const length = items.length === 1 ? size : Math.max(0, size - Math.min(2, size / 3));
              return <circle key={item.key} cx="56" cy="56" r="42" fill="none" className="cursor-pointer transition-opacity hover:opacity-70" stroke={item.color} strokeWidth={active === item.key ? 21 : 18} strokeDasharray={`${length} ${SMALL}`} strokeDashoffset={-start} opacity={active && active !== item.key ? 0.45 : 1} onClick={() => onSelect(item.key)}><title>{`${item.label} · ${num(item.nilai)} pegawai`}</title></circle>;
            })}
          </svg>
          <div className="pointer-events-none absolute inset-0 grid place-content-center text-center"><strong className="text-2xl font-semibold tabular-nums">{num(total)}</strong><span className="text-xs text-slate-600 dark:text-slate-300">pegawai</span></div>
        </div>
      )}
      <ul aria-label={title} className="grid min-w-0 gap-1.5">
        {items.map(item => (
          <li key={item.key} className="min-w-0">
            <button type="button" aria-pressed={active === item.key} onClick={() => onSelect(item.key)} className={`grid min-h-11 w-full grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-primary-500 ${active === item.key ? 'border-primary-400 bg-primary-50 dark:border-primary-400 dark:bg-primary-950/40' : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-700/50'}`}>
              <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: item.color }} />
              <span className="break-words font-medium">{item.label}</span>
              <span className="font-semibold tabular-nums">{num(item.nilai)}</span>
              <span className="w-9 text-right text-xs tabular-nums text-slate-600 dark:text-slate-300">{percent(item.nilai, total)}%</span>
              {!donut && <span aria-hidden="true" className="col-start-2 col-end-5 mt-1 block h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700"><span className="block h-full rounded-full" style={{ background: item.color, width: `${item.nilai / most * 100}%` }} /></span>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
