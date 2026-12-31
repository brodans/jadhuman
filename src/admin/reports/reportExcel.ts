import type { Worksheet } from 'exceljs';
import { createWorkbook, saveWorkbook } from '../lib/excel';
import { nowText } from '../lib/format';
import type { Row } from '../types';
import type { Align, Cell, ReportDef } from './model';
import { reportQr } from './print';

const LINE = { style: 'thin' as const, color: { argb: 'FF94A3B8' } };
const BORDER = { top: LINE, left: LINE, bottom: LINE, right: LINE };
const HORIZONTAL: Record<Align, 'left' | 'center' | 'right'> = { kiri: 'left', tengah: 'center', kanan: 'right' };

/** Tulis baris sel dengan gabungan kolom/baris, melewati sel yang sudah terisi gabungan dari atas. */
function writeCells(sheet: Worksheet, start: number, lines: Cell[][], kind: 'head' | 'body' | 'foot') {
  const taken = new Set<string>();
  lines.forEach((cells, offset) => {
    const rowNumber = start + offset;
    let column = 1;
    for (const cell of cells) {
      while (taken.has(`${rowNumber}:${column}`)) column += 1;
      const width = cell.colSpan || 1;
      const height = cell.rowSpan || 1;
      for (let row = rowNumber; row < rowNumber + height; row += 1) {
        for (let position = column; position < column + width; position += 1) {
          taken.add(`${row}:${position}`);
          sheet.getRow(row).getCell(position).border = BORDER;
        }
      }
      const target = sheet.getRow(rowNumber).getCell(column);
      target.value = cell.mark ? `${cell.text} ${cell.mark}` : cell.text;
      target.font = { bold: kind !== 'body' || cell.print?.includes('izin'), size: 9 };
      target.alignment = { horizontal: kind === 'head' ? 'center' : HORIZONTAL[cell.align || 'kiri'], vertical: kind === 'head' ? 'middle' : 'top', wrapText: true };
      const fill = cell.fill || (kind === 'head' ? 'FFE8E8E8' : kind === 'foot' ? 'FFEEEEEE' : '');
      if (fill) target.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill } };
      if (width > 1 || height > 1) sheet.mergeCells(rowNumber, column, rowNumber + height - 1, column + width - 1);
      column += width;
    }
  });
  return start + lines.length;
}

export async function exportReport(def: ReportDef, data: Row) {
  const { widths, head, body, foot } = def.table(data);
  const last = widths.length;
  const [workbook, qr] = await Promise.all([createWorkbook(), reportQr(def, data)]);
  workbook.creator = 'Presensi Ponorogo';
  const sheet = workbook.addWorksheet(def.sheetName);
  widths.forEach((width, index) => { sheet.getColumn(index + 1).width = Math.max(6, Math.round(width / 5.5)); });
  let row = 1;
  const line = (value: string, bold: boolean, size: number, from = 1, to = last, horizontal: 'left' | 'center' | 'right' = 'center') => {
    if (to > from) sheet.mergeCells(row, from, row, to);
    const cell = sheet.getRow(row).getCell(from);
    cell.value = value;
    cell.font = { bold, size };
    cell.alignment = { horizontal };
    row += 1;
  };
  def.heading(data).forEach((title, index) => line(title, true, index ? 12 : 13));
  for (const title of [def.period(data), ...(def.subtitle?.(data) || [])]) line(title, true, 10);
  const caption = def.caption?.(data);
  if (caption) line(caption, false, 9);
  const badge = def.badge?.(data);
  if (badge?.tone === 'warning' && badge.label === 'BELUM POSTING') line(badge.label, true, 11);
  for (const [label, value] of def.identity?.(data) || []) line(`${label} : ${value}`, false, 10, 1, last, 'left');
  row += 1;

  row = writeCells(sheet, row, head, 'head');
  sheet.views = [{ state: 'frozen', xSplit: def.legend ? 3 : 0, ySplit: row - 1 }];
  row = writeCells(sheet, row, body, 'body');
  row = writeCells(sheet, row, foot, 'foot') + 1;

  for (const section of def.sections?.(data) || []) {
    line(section.title, true, 10, 1, last, 'left');
    for (const [code, value] of section.items) line(`${code} : ${value}`, false, 9, 1, last, 'left');
    row += 1;
  }
  if (def.footnote) line(def.footnote, false, 9, 1, last, 'left');
  const signatures = def.signatures?.(data) || [];
  const top = row;
  for (const { side, titles, name, rank, nip } of signatures) {
    row = top;
    const [from, to] = side === 'kiri' ? [1, Math.min(3, last)] : [Math.max(1, last - 3), last];
    for (const value of [...titles, '', '', name, rank, nip]) line(value, value === name && !!name, 9, from, to);
  }
  line(`Dicetak: ${nowText()}`, false, 9, 1, last, 'right');
  if (qr) sheet.addImage(workbook.addImage({ base64: qr, extension: 'png' }), { tl: { col: def.qrSide === 'kiri' ? 0 : Math.max(0, last - 2), row: 0 }, ext: { width: 84, height: 84 } });
  await saveWorkbook(workbook, def.filename(data));
}
