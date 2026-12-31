import { useEffect, useState } from 'react';
import { readRow } from '../lib/api';
import { toastError } from '../lib/feedback';
import { fillPath, formatDate, isEmpty, matches, statusText } from '../lib/format';
import { photoSources, useAttachment } from '../lib/lampiran';
import type { IconName } from '../data/icons';
import type { DetailDef, DetailItem, DetailSection, Row, RowAction } from '../types';
import { AttachmentView } from './Attachment';
import Icon from './Icon';
import { Button, LoadingText, Modal } from './ui';

type Props = { detail: DetailDef; row: Row | null; suspended?: boolean; canRun: (action: RowAction, row: Row) => boolean; onAction: (action: RowAction, row: Row) => Promise<boolean>; onPreview: (value: unknown, title: string) => void; onClose: () => void };

function itemText(item: DetailItem, data: Row): string {
  const value = data[item.key];
  if (isEmpty(value)) return '-';
  if (item.format === 'date' || item.format === 'datetime') return formatDate(value, item.format === 'datetime') || '-';
  if (item.format === 'boolean' || typeof value === 'boolean') return value === true || value === 1 || value === 'true' ? 'Ya' : 'Tidak';
  return item.key === 'status' ? statusText(value) : String(value);
}

const BUTTON_COLORS = { green: 'success', red: 'danger', amber: 'warning' } as const;

/** Rincian satu baris; susunannya mengikuti jenis data (pegawai, pengajuan, bukti, atau umum). */
export default function DetailModal({ detail, row, suspended, canRun, onAction, onPreview, onClose }: Props) {
  const [data, setData] = useState<Row | null>(null);
  const [busy, setBusy] = useState('');
  useEffect(() => {
    setData(null);
    if (!row) return;
    let active = true;
    readRow(fillPath(detail.endpoint, row)).then(result => {
      if (!active) return;
      // Nilai kosong di daftar (mis. lampiran yang tidak dikirim) tidak boleh menutupi rincian.
      const listed = Object.fromEntries(Object.entries(row).filter(([, value]) => !isEmpty(value)));
      const merged: Row = detail.variant === 'approval' ? { ...row, ...result } : { ...result, ...listed };
      setData('status' in merged ? { ...merged, status: statusText(merged.status ?? 0) } : merged);
    }, error => { if (active) { toastError(error); onClose(); } });
    return () => { active = false; };
    // onClose berubah tiap render; hanya baris yang menentukan pemuatan ulang.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail, row]);

  const actions = data ? (detail.actions || []).filter(action => matches(action.visibleWhen, data) && canRun(action, data)) : [];
  const run = async (action: RowAction) => {
    if (!row) return;
    setBusy(action.key);
    try {
      if (await onAction(action, { ...row, id: row.id ?? data?.id })) onClose();
    } finally {
      setBusy('');
    }
  };
  const employee = detail.variant === 'employee';
  return (
    <Modal open={!!row && !suspended} title={detail.title} size={employee ? 'full' : detail.variant ? '2xl' : 'xl'} bodyClass={employee ? 'bg-slate-50 p-3.5 dark:bg-slate-900 sm:p-4' : 'p-6'} onClose={onClose}
      footer={<><Button variant={employee ? 'elevated' : 'outline'} color="secondary" onClick={onClose}>Tutup</Button>{actions.map(action => <Button key={action.key} color={BUTTON_COLORS[action.color as keyof typeof BUTTON_COLORS] || 'primary'} icon={action.icon} loading={busy === action.key} disabled={!!busy} onClick={() => void run(action)}>{action.label}</Button>)}</>}>
      {!data ? <LoadingText className="p-8" /> : employee ? <EmployeeDetail detail={detail} data={data} /> : (
        <div className="space-y-5">
          {detail.variant === 'approval' && <ApprovalSummary data={data} />}
          {detail.variant === 'evidence' && <EvidenceSummary data={data} />}
          {detail.sections.map(section => <SectionCard key={section.title} section={section} data={data} onPreview={onPreview} />)}
        </div>
      )}
    </Modal>
  );
}

function SectionCard({ section, data, onPreview }: { section: DetailSection; data: Row; onPreview: Props['onPreview'] }) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
      <div className="mb-3 flex items-center gap-2"><Icon name={section.icon} size="lg" className="text-primary-600 dark:text-primary-400" /><h3 className="text-sm font-bold text-primary-600 dark:text-primary-400">{section.title}</h3></div>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
        {section.items.map(item => (
          <div key={item.key} className={item.span === 2 ? 'sm:col-span-2' : ''}>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{item.label}</dt>
            {item.format === 'image'
              ? <dd className="mt-1"><AttachmentView value={data[item.key]} label={item.label} onZoom={() => onPreview(data[item.key], [data.namaPegawai ?? data.nama, item.label].filter(Boolean).join(' · '))} /></dd>
              : <dd className="mt-0.5 whitespace-pre-line break-words text-sm font-medium text-slate-800 dark:text-slate-100">{itemText(item, data)}</dd>}
          </div>
        ))}
      </dl>
    </div>
  );
}

const STATUS_STYLE: Record<string, { className: string; icon: IconName }> = {
  PENDING: { className: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900', icon: 'clock-outline' },
  DISETUJUI: { className: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900', icon: 'check-circle-outline' },
  DITOLAK: { className: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900', icon: 'close-circle-outline' },
  BATAL: { className: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-700 dark:text-slate-300 dark:ring-slate-600', icon: 'close-circle-outline' },
};

const HERO = 'overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-primary-50 via-white to-white dark:border-slate-700 dark:from-primary-500/10 dark:via-slate-800 dark:to-slate-800';

function HeroHead({ icon, kicker, data }: { icon: IconName; kicker: string; data: Row }) {
  return (
    <div className="flex min-w-0 items-start gap-4">
      <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary-100 text-primary-700 dark:bg-primary-500/20 dark:text-primary-300"><Icon name={icon} size={26} /></div>
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{kicker}</p>
        <h3 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">{String(data.namaPegawai ?? data.nama ?? '-')}</h3>
        <p className="break-words text-sm text-slate-600 dark:text-slate-300">{[data.nip || '-', data.unitKerja || data.unor || data.instansi].filter(Boolean).map(String).join(' · ')}</p>
      </div>
    </div>
  );
}

function ApprovalSummary({ data }: { data: Row }) {
  const status = statusText(data.status ?? 0) || 'PENDING';
  const style = STATUS_STYLE[status] || STATUS_STYLE.PENDING;
  const start = formatDate(data.tanggalMulai ?? data.tglMulai) || '-';
  const end = formatDate(data.tanggalSelesai ?? data.tglSelesai) || '-';
  const facts = [['Jenis', String(data.jenisIjinCuti || '-')], ['Periode Pengajuan', `${start} – ${end}`], ['Jumlah Hari', isEmpty(data.jmlHari) ? '-' : `${data.jmlHari} hari`]];
  return (
    <div className={HERO}>
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between">
        <HeroHead icon="account-outline" kicker="Pemohon" data={data} />
        <span className={`inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ring-1 ${style.className}`}><Icon name={style.icon} size="sm" />{status}</span>
      </div>
      <div className="grid gap-3 border-t border-slate-200/80 bg-white/60 px-5 py-4 dark:border-slate-700 dark:bg-slate-900/20 sm:grid-cols-3">
        {facts.map(([label, text]) => <div key={label}><p className="text-xs text-slate-500 dark:text-slate-400">{label}</p><p className="mt-1 font-semibold text-slate-900 dark:text-white">{text}</p></div>)}
      </div>
    </div>
  );
}

function EvidenceSummary({ data }: { data: Row }) {
  const activity = 'tglMulai' in data || 'tanggalMulai' in data;
  const kind = activity ? 'Aktivitas' : data.kegiatan ? 'Kegiatan' : 'Jenis Kendala';
  const when = activity
    ? [data.tglMulai ?? data.tanggalMulai, data.tglSelesai ?? data.tanggalSelesai].filter(Boolean).map(value => formatDate(value, true)).join(' – ')
    : formatDate(data.tanggal, true);
  return (
    <div className={HERO}>
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between">
        <HeroHead icon={kind === 'Jenis Kendala' ? 'alert-circle-outline' : 'calendar-check-outline'} kicker="Pegawai" data={data} />
        <div className="inline-flex w-fit items-center gap-2 rounded-xl border border-primary-200 bg-white px-3 py-2 text-sm font-semibold text-primary-700 dark:border-primary-500/30 dark:bg-slate-800 dark:text-primary-300"><Icon name="calendar-clock-outline" size="sm" />{when || '-'}</div>
      </div>
      <div className="border-t border-slate-200/80 bg-white/60 px-5 py-4 dark:border-slate-700 dark:bg-slate-900/20"><p className="text-xs text-slate-500 dark:text-slate-400">{kind}</p><p className="mt-1 font-semibold text-slate-900 dark:text-white">{String(data.kegiatan || data.dispensasi || data.tugas || data.namaTupoksi || data.nonTupoksi || '-')}</p></div>
    </div>
  );
}

const TAB_LABELS: Record<string, string> = { nip: 'Pribadi', noHp: 'Kontak', instansi: 'Unit Kerja' };

function EmployeeDetail({ detail, data }: { detail: DetailDef; data: Row }) {
  const [tab, setTab] = useState(0);
  const [photo, setPhoto] = useState<unknown>('');
  const photoPath = detail.photo && fillPath(detail.photo.endpoint, data);
  useEffect(() => {
    if (!photoPath) return;
    let active = true;
    readRow(photoPath).then(result => { if (active) setPhoto(result.foto); }, () => undefined);
    return () => { active = false; };
  }, [photoPath]);
  const { file, loading } = useAttachment(photoSources(photo));
  const name = String(data.nama || '');
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0] || '').join('').toUpperCase();
  const active = data.aktif === true;
  const sections = detail.sections
    .map(section => {
      const has = (key: string) => section.items.some(item => item.key === key);
      const wide = has('instansi') ? 'placement' : section.aside ? 'status' : undefined;
      const label = Object.entries(TAB_LABELS).find(([key]) => has(key))?.[1] || (section.aside ? 'Status' : 'Jabatan');
      return { ...section, wide, label, items: section.items.filter(item => item.key !== 'nip' && item.key !== 'nama') };
    })
    .sort((a, b) => Number(!!a.wide) - Number(!!b.wide));
  return (
    <div className="emp">
      <section className="emp-summary">
        <div className="emp-photo">{file?.kind === 'image' ? <img src={file.url} alt="Foto Profil" /> : <div>{loading ? <Icon name="loading" size={25} /> : <><b aria-hidden="true">{initials || '—'}</b><small>Belum ada foto</small></>}</div>}</div>
        <div className="emp-identity"><h3>{name || '—'}</h3><p><span>NIP</span><span>{String(data.nip || '—')}</span></p></div>
        <div className="emp-badges">
          {typeof data.aktif === 'boolean' && <span className="emp-badge" data-tone={active ? 'active' : undefined}><i aria-hidden="true" />{active ? 'Aktif' : 'Nonaktif'}</span>}
          {!isEmpty(data.statusPegawai) && <span className="emp-badge" data-tone="primary">{String(data.statusPegawai)}</span>}
        </div>
      </section>
      <div className="emp-tabs" role="tablist" aria-label="Detail Pegawai">
        {sections.map((section, index) => <button key={section.title} type="button" role="tab" title={section.title} aria-selected={index === tab} onClick={() => setTab(index)}><Icon name={section.icon} size={18} /><span>{section.label}</span></button>)}
      </div>
      <div className="emp-grid">
        {sections.map((section, index) => (
          <section key={section.title} className="emp-card" data-wide={section.wide} data-open={index === tab}>
            <header><span className="emp-icon"><Icon name={section.icon} size="lg" /></span><h3>{section.title}</h3></header>
            <dl className="emp-fields">{section.items.map(item => <div key={item.key} className="emp-field"><dt>{item.label}</dt><dd>{item.format === 'boolean' && typeof data[item.key] === 'boolean' ? <span className="emp-badge" data-tone={data[item.key] ? 'active' : undefined}><Icon name={data[item.key] ? 'check' : 'minus'} size="xs" />{data[item.key] ? 'Ya' : 'Tidak'}</span> : itemText(item, data).replace(/^-$/, '—')}</dd></div>)}</dl>
          </section>
        ))}
      </div>
    </div>
  );
}
