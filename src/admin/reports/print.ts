import type { Row } from '../types';
import { nowText } from '../lib/format';
import type { Cell, ReportDef, ReportTable } from './model';

const PAPER = { A4: [210, 297], Legal: [216, 356] } as const;
const WEB_ADMIN = 'https://presensi.ponorogo.go.id/web-new';
export const IMAGE_BASE = `${WEB_ADMIN}/images`;

const escape = (value: unknown) => String(value ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] || char);

/** QR membuka laporan yang sama di web admin resmi untuk mencocokkan cetakan. */
export async function reportQr(def: ReportDef, data: Row): Promise<string | null> {
  const params = def.qrParams?.(data);
  if (!params) return null;
  const url = new URL(`${WEB_ADMIN}${def.path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value ?? ''));
  try {
    const { default: qrcode } = await import('qrcode');
    return await qrcode.toDataURL(url.toString(), { errorCorrectionLevel: 'M', margin: 0, width: 200 });
  } catch {
    return null;
  }
}

/** Pola teks tipis di latar setiap halaman. */
function securityPattern(label: string) {
  const line = ['PEMERINTAH KABUPATEN PONOROGO', label, nowText()].filter(Boolean).join('  •  ');
  const width = Math.max(440, Math.round(line.length * 5.6 + 70));
  const half = Math.round(width / 2);
  const style = 'font-family="Arial, Helvetica, sans-serif" font-size="8" font-weight="700" letter-spacing=".6" fill="#1f2937" fill-opacity=".1"';
  return `<svg class="print-pengaman" xmlns="http://www.w3.org/2000/svg"><defs><pattern id="pola" width="${width}" height="64" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)">${[[0, 22], [-half, 54], [half, 54]].map(([x, y]) => `<text x="${x}" y="${y}" ${style}>${escape(line)}</text>`).join('')}</pattern></defs><rect width="100%" height="100%" fill="url(#pola)"/></svg>`;
}

const printCell = (tag: 'td' | 'th', cell: Cell) => {
  const span = `${cell.colSpan ? ` colspan="${cell.colSpan}"` : ''}${cell.rowSpan ? ` rowspan="${cell.rowSpan}"` : ''}`;
  const mark = cell.mark ? `<span class="tanda">${escape(cell.mark)}</span>` : '';
  return `<${tag}${span} class="${[tag === 'td' ? cell.align || 'kiri' : '', cell.mark ? 'bertanda' : '', cell.print].filter(Boolean).join(' ')}">${escape(cell.text)}${mark}</${tag}>`;
};

export function tableHtml({ widths, head, body, foot }: ReportTable) {
  const total = widths.reduce((sum, width) => sum + width, 0);
  const line = (tag: 'td' | 'th', cells: Cell[], className = '') => `<tr class="${className}">${cells.map(cell => printCell(tag, cell)).join('')}</tr>`;
  return `<table class="laporan-tabel"><colgroup>${widths.map(width => `<col style="width:${(width / total * 100).toFixed(3)}%">`).join('')}</colgroup>
    <thead>${head.map(cells => line('th', cells)).join('')}</thead>
    <tbody>${body.map(cells => line('td', cells)).join('')}${foot.map(cells => line('td', cells, 'ringkas')).join('')}</tbody></table>`;
}

const STYLES = `
  .laporan-kepala { display: flex; align-items: flex-start; gap: 12px; margin-bottom: 10px }
  .laporan-judul { flex: 1 }
  .laporan-judul h1 { margin: 0; font-size: 12px; font-weight: 700; text-align: center }
  .laporan-judul p { margin: 3px 0 0; font-size: 10px; font-weight: 700; text-align: center }
  .laporan-judul .kecil { font-size: 8px; font-weight: 400 }
  .laporan-qr { width: 68px; height: 68px; flex: none }
  .laporan-identitas { width: 100%; margin: 0 0 10px; font-size: 9px }
  .laporan-identitas td { border: 0; padding: 0; line-height: 1.5 }
  .laporan-identitas td:first-child { width: 56px; font-weight: 700 }
  .laporan-tabel { width: 100%; table-layout: fixed; border-collapse: collapse }
  .laporan-tabel th, .laporan-tabel td { border: .5px solid #333; padding: 1px 2px; word-wrap: break-word }
  .laporan-tabel th { background: #e8e8e8; font-weight: 700; text-align: center; vertical-align: middle }
  .laporan-tabel td { height: 11px }
  .laporan-tabel th.pekan { background: #f6dede }
  .laporan-tabel td.pekan { background: #fbf1f1 }
  .laporan-tabel td.libur { background: #ededed; color: #777 }
  .laporan-tabel td.izin { background: #f7efd8; font-weight: 700 }
  .laporan-tabel .kiri { text-align: left }
  .laporan-tabel .tengah { text-align: center }
  .laporan-tabel .kanan { text-align: right }
  .laporan-tabel .bertanda { position: relative; padding-right: 13px }
  .laporan-tabel .tanda { position: absolute; right: 3px; top: 50%; transform: translateY(-50%); font-size: 6px; line-height: 1 }
  .laporan-tabel .ringkas td { font-weight: 700; background: #e4e4e4 }
  .laporan-ganda { display: flex; flex-wrap: wrap; gap: 0 18px; break-inside: avoid }
  .laporan-ganda > div { flex: 1 1 45%; min-width: 0; margin-top: 12px }
  .laporan-ganda > .lebar { flex-basis: 100% }
  .laporan-ganda h2 { margin: 0 0 5px; font-size: 9px; font-weight: 700 }
  .laporan-daftar { display: grid; grid-template-columns: repeat(2, max-content 1fr); gap: 0 6px; font-size: 8px; line-height: 1.6 }
  .laporan-daftar.satu { grid-template-columns: max-content 1fr }
  .lebar .laporan-daftar { grid-template-columns: repeat(4, max-content 1fr) }
  .laporan-daftar b { white-space: nowrap }
  .laporan-daftar.satu b { font-weight: 400 }
  .laporan-daftar .penuh { grid-column: 2 / -1 }
  .laporan-catatan { margin: 12px 0 0; font-size: 8px; font-style: italic }
  .laporan-ttd-baris { display: flex; justify-content: space-between; gap: 24px; margin-top: 14px; break-inside: avoid }
  .laporan-ttd { width: 230px; font-size: 8px; text-align: center }
  .laporan-ttd:only-child { margin-left: auto }
  .laporan-ttd p { margin: 0; min-height: 10px }
  .laporan-ttd div { height: 46px }
  .laporan-dicetak { margin: 8px 0 0; font-size: 8px; text-align: right }
`;

const button = (action: string, label: string, className = '') => `<button type="button" data-aksi="${action}" class="${className}">${label}</button>`;

type PrintOptions = { title: string; filename: string; header: string; body: string; security: string; paper?: keyof typeof PAPER; portrait?: boolean; fontSize?: number; watermark?: { src: string; label: string; width: string; height: string; opacity: number } | null };

/** Buka tab pratinjau. Tab dibuka lebih dulu saat tombol diklik agar tidak diblokir browser. */
export function openPreviewTab(): Window {
  const tab = window.open('', '_blank');
  if (!tab) throw new Error('Tab baru diblokir browser. Izinkan popup untuk mencetak.');
  tab.document.write('<!doctype html><title>Menyiapkan cetakan…</title><p style="font:14px Arial;padding:24px">Menyiapkan cetakan…</p>');
  return tab;
}

export function writePreview(tab: Window, options: PrintOptions) {
  const paper = options.paper || 'A4';
  const [short, long] = PAPER[paper];
  const [width, height] = options.portrait ? [short, long] : [long, short];
  const margin = options.portrait ? { y: '12mm', x: '10mm' } : { y: '9mm', x: '7mm' };
  const { watermark } = options;
  // Margin @page nol supaya kop dan kaki bawaan browser tidak ikut tercetak; pita thead/tfoot menggantikannya di tiap halaman.
  tab.document.open();
  tab.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(options.filename)}</title><style>
    @page { size: ${paper} ${options.portrait ? 'portrait' : 'landscape'}; margin: 0 }
    * { box-sizing: border-box }
    body { margin: 0; padding: 80px 16px 40px; background: #525659; color: #111827; font-family: Arial, Helvetica, sans-serif }
    .print-toolbar { position: fixed; inset: 0 0 auto 0; z-index: 10; display: flex; align-items: center; gap: 12px; height: 56px; padding: 0 16px; background: #323639; color: #f1f5f9; box-shadow: 0 2px 8px rgba(0,0,0,.35) }
    .print-toolbar .judul { flex: 1; min-width: 0; font-size: 14px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis }
    .print-toolbar .lencana { padding: 3px 6px; border-radius: 3px; background: #dc2626; font-size: 10px; font-weight: 700 }
    .print-toolbar button { height: 36px; min-width: 32px; padding: 0 12px; border: 1px solid rgba(255,255,255,.18); border-radius: 5px; background: rgba(255,255,255,.06); color: inherit; font: 700 13px Arial, Helvetica, sans-serif; cursor: pointer }
    .print-toolbar button:hover { background: rgba(255,255,255,.16) }
    .print-toolbar .unduh { border: 0; background: #16a34a }
    .print-page { position: relative; width: ${width}mm; min-height: ${height}mm; margin: 0 auto; padding: ${margin.y} ${margin.x}; background: #fff; border-radius: 4px; box-shadow: 0 8px 24px rgba(0,0,0,.45); zoom: var(--zoom, 1) }
    .print-latar { position: absolute; inset: 0; z-index: 0; overflow: hidden; pointer-events: none }
    .print-pengaman { position: absolute; inset: 0; width: 100%; height: 100% }
    .print-watermark { position: absolute; top: 50%; left: 50%; display: flex; align-items: center; justify-content: center; transform: translate(-50%, -50%); color: rgba(185,28,28,.18); font-size: 72px; font-weight: 700; text-align: center }
    .print-watermark img { width: 100%; height: 100%; object-fit: contain }
    table { width: 100%; border-collapse: collapse }
    .print-sheet { position: relative; z-index: 1; table-layout: fixed }
    .print-sheet > * > tr > td { border: 0; padding: 0; vertical-align: top }
    .print-band { height: 0 }
    ${STYLES}
    .laporan-tabel { font-size: ${options.fontSize || 7}px }
    @media (max-width: 720px) { .print-toolbar { gap: 6px; padding: 0 8px } .print-toolbar .lencana, .print-toolbar [data-aksi^="per"] { display: none } }
    @media print {
      body { padding: 0; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact }
      .print-toolbar { display: none }
      .print-page { width: 100%; min-height: 0; padding: 0 ${margin.x}; border-radius: 0; box-shadow: none; zoom: 1 }
      .print-latar { position: fixed }
      .print-band { height: ${margin.y} }
      tr { break-inside: avoid } .print-sheet > tbody > tr { break-inside: auto }
      thead { display: table-header-group } tfoot { display: table-footer-group }
    }
  </style></head><body>
    <div class="print-toolbar"><span class="lencana">PDF</span><span class="judul">${escape(options.title)}</span>${button('perkecil', '−')}${button('perbesar', '+')}${button('cetak', 'Unduh PDF', 'unduh')}${button('cetak', 'Cetak')}${button('tutup', 'Tutup')}</div>
    <main class="print-page">
      <div class="print-latar" aria-hidden="true">${watermark ? `<div class="print-watermark" style="width:${watermark.width};height:${watermark.height}"><img src="${escape(watermark.src)}" alt="${escape(watermark.label)}" style="opacity:${watermark.opacity}"></div>` : ''}${securityPattern(options.security)}</div>
      <table class="print-sheet"><thead><tr><td><div class="print-band"></div>${options.header}</td></tr></thead><tfoot><tr><td><p class="laporan-dicetak">Dicetak: ${nowText()}</p><div class="print-band"></div></td></tr></tfoot><tbody><tr><td>${options.body}</td></tr></tbody></table>
    </main></body></html>`);
  tab.document.close();
  let zoom = 1;
  const actions: Record<string, () => void> = {
    cetak: () => tab.print(),
    tutup: () => tab.close(),
    perbesar: () => { zoom = Math.min(2, zoom + 0.1); },
    perkecil: () => { zoom = Math.max(0.4, zoom - 0.1); },
  };
  tab.document.querySelectorAll<HTMLButtonElement>('[data-aksi]').forEach(item => item.addEventListener('click', () => {
    actions[item.dataset.aksi || '']?.();
    tab.document.documentElement.style.setProperty('--zoom', String(zoom));
  }));
  const mark = tab.document.querySelector<HTMLImageElement>('.print-watermark img');
  mark?.addEventListener('error', () => { mark.replaceWith(mark.alt); });
  tab.focus();
}

export function headerHtml(lines: string[], subtitle: string[], caption = '', qr: string | null = null, qrSide: 'kiri' | 'kanan' = 'kanan', identity: [string, string][] = []) {
  const image = qr ? `<img class="laporan-qr" src="${qr}" alt="QR">` : '';
  const title = `<div class="laporan-judul">${lines.map(line => `<h1>${escape(line)}</h1>`).join('')}${subtitle.map(line => `<p>${escape(line)}</p>`).join('')}${caption ? `<p class="kecil">${escape(caption)}</p>` : ''}</div>`;
  const person = identity.length ? `<table class="laporan-identitas"><tbody>${identity.map(([label, value]) => `<tr><td>${escape(label)}</td><td>: ${escape(value)}</td></tr>`).join('')}</tbody></table>` : '';
  return `<header class="laporan-kepala">${qrSide === 'kiri' ? image : ''}${title}${qrSide === 'kanan' ? image : ''}</header>${person}`;
}

export async function printReport(def: ReportDef, data: Row) {
  const tab = openPreviewTab();
  try {
    const qr = await reportQr(def, data);
    const sections = def.sections?.(data) || [];
    const signatures = def.signatures?.(data) || [];
    const period = def.period(data);
    writePreview(tab, {
      title: `${def.printTitle} - ${period}`,
      filename: def.filename(data),
      header: headerHtml(def.heading(data), [period, ...(def.subtitle?.(data) || [])], def.caption?.(data), qr, def.qrSide, def.identity?.(data)),
      body: `${tableHtml(def.table(data))}
        ${sections.length ? `<div class="laporan-ganda">${sections.map(section => `<div class="${section.wide ? 'lebar' : ''}"><h2>${escape(section.title)}</h2><div class="laporan-daftar ${section.items.every(item => item[0].length > 5) ? 'satu' : ''}">${section.items.map(([code, value, wide]) => `<b>${escape(code)}</b><span class="${wide ? 'penuh' : ''}">: ${escape(value)}</span>`).join('')}</div></div>`).join('')}</div>` : ''}
        ${def.footnote ? `<p class="laporan-catatan">${escape(def.footnote)}</p>` : ''}
        ${signatures.length ? `<div class="laporan-ttd-baris">${signatures.map(item => `<div class="laporan-ttd">${item.titles.map(line => `<p>${escape(line)}</p>`).join('')}<div></div><p><b>${escape(item.name)}</b></p><p>${escape(item.rank)}</p><p>${escape(item.nip)}</p></div>`).join('')}</div>` : ''}`,
      security: def.identity ? def.identity(data).find(([label]) => label === 'NIP')?.join(' ') || '' : def.subtitle?.(data)[0] || period,
      paper: def.paper, portrait: def.portrait, fontSize: def.fontSize, watermark: def.watermark?.(data),
    });
  } catch (error) {
    tab.close();
    throw error;
  }
}
