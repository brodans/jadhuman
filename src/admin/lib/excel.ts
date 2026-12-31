import type { CellValue, Workbook, Worksheet } from 'exceljs';
import { nowText } from './format';

type SheetColumn = { header: string; width?: number; align?: 'left' | 'center' | 'right'; numFmt?: string };
type SheetGroup = { title: string; from: number; to: number };
export type SheetDef = {
  filename: string;
  sheetName: string;
  heading?: string[];
  columns: SheetColumn[];
  /** Judul gabungan di atas beberapa kolom (nomor kolom mulai dari 0). */
  groups?: SheetGroup[];
  rows: (string | number)[][];
  totals?: (string | number)[][];
  footer?: string[];
};

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** ExcelJS besar; hanya dimuat saat mengekspor atau mengimpor. */
export async function createWorkbook(): Promise<Workbook> {
  const { default: ExcelJS } = await import('exceljs');
  return new ExcelJS.Workbook();
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function base64ToBlob(base64: string, type = XLSX_TYPE): Blob {
  const binary = atob(base64);
  return new Blob([Uint8Array.from(binary, char => char.charCodeAt(0))], { type });
}

export const saveWorkbook = async (workbook: Workbook, filename: string) =>
  downloadBlob(new Blob([await workbook.xlsx.writeBuffer()], { type: XLSX_TYPE }), `${filename}.xlsx`);

export async function exportSheet(def: SheetDef): Promise<void> {
  const workbook = await createWorkbook();
  const sheet = workbook.addWorksheet(def.sheetName.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Data');
  const count = def.columns.length;
  def.columns.forEach((column, index) => { sheet.getColumn(index + 1).width = column.width || 18; });

  for (const text of def.heading || []) {
    const row = sheet.addRow([text]);
    if (count > 1) sheet.mergeCells(row.number, 1, row.number, count);
    row.getCell(1).alignment = { horizontal: 'center' };
    row.font = { bold: true, size: 12 };
  }
  if (def.heading?.length) sheet.addRow([]);

  const border = { style: 'thin' as const, color: { argb: 'FF94A3B8' } };
  const allBorders = { top: border, left: border, bottom: border, right: border };
  const styleHeader = (rowNumber: number) => {
    for (let column = 1; column <= count; column += 1) {
      const cell = sheet.getRow(rowNumber).getCell(column);
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F5FAA' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = allBorders;
    }
  };
  const groups = def.groups || [];
  if (groups.length) {
    const top = sheet.addRow(def.columns.map((column, index) => groups.find(group => index >= group.from && index <= group.to)?.title ?? column.header));
    const bottom = sheet.addRow(def.columns.map(column => column.header));
    styleHeader(top.number);
    styleHeader(bottom.number);
    def.columns.forEach((_, index) => {
      const group = groups.find(item => index >= item.from && index <= item.to);
      if (!group) sheet.mergeCells(top.number, index + 1, bottom.number, index + 1);
      else if (index === group.from && group.to > group.from) sheet.mergeCells(top.number, group.from + 1, top.number, group.to + 1);
    });
  } else {
    styleHeader(sheet.addRow(def.columns.map(column => column.header)).number);
  }
  sheet.views = [{ state: 'frozen', ySplit: sheet.rowCount }];

  const addBody = (values: (string | number)[], bold: boolean) => {
    const row = sheet.addRow(values);
    def.columns.forEach((column, index) => {
      const cell = row.getCell(index + 1);
      cell.border = allBorders;
      cell.alignment = { horizontal: column.align || 'left', vertical: 'top', wrapText: true };
      if (column.numFmt && typeof values[index] === 'number') cell.numFmt = column.numFmt;
      if (bold) cell.font = { bold: true };
    });
  };
  def.rows.forEach(row => addBody(row, false));
  def.totals?.forEach(row => addBody(row, true));
  sheet.addRow([]);
  for (const text of [...(def.footer || []), `Dicetak: ${nowText()}`]) sheet.addRow([text]);
  await saveWorkbook(workbook, def.filename);
}

export async function downloadTemplate(filename: string, headers: string[], sheetName = 'Data') {
  const workbook = await createWorkbook();
  const sheet = workbook.addWorksheet(sheetName);
  sheet.columns = headers.map(header => ({ header, width: header.toUpperCase() === 'NIP' ? 24 : 30, style: { numFmt: '@' } }));
  sheet.getRow(1).font = { bold: true };
  await saveWorkbook(workbook, filename);
}

function cellText(value: CellValue): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object') {
    if ('richText' in value) return value.richText.map(part => part.text).join('').trim();
    if ('text' in value) return String(value.text).trim();
    if ('result' in value) return cellText(value.result as CellValue);
    return '';
  }
  return String(value).trim();
}

/** Baca baris Excel berdasarkan judul kolom (huruf besar/kecil diabaikan) pada 20 baris pertama. */
export async function readSheet(file: File, headers: string[], required: string[], sheetName?: string): Promise<{ row: number; values: Record<string, string> }[]> {
  const workbook = await createWorkbook();
  await workbook.xlsx.load(await file.arrayBuffer());
  const sheet: Worksheet | undefined = (sheetName && workbook.getWorksheet(sheetName)) || workbook.worksheets[0];
  if (!sheet) throw new Error('Berkas tidak memuat lembar kerja.');
  const positions: Record<string, number> = {};
  let headerRow = 0;
  for (let index = 1; index <= Math.min(sheet.rowCount, 20) && !headerRow; index += 1) {
    const found: Record<string, number> = {};
    sheet.getRow(index).eachCell((cell, column) => {
      const text = cellText(cell.value).toUpperCase().replace(/\s+/g, ' ');
      const header = headers.find(item => item.toUpperCase() === text);
      if (header) found[header] = column;
    });
    if (required.every(item => found[item])) {
      headerRow = index;
      Object.assign(positions, found);
    }
  }
  if (!headerRow) throw new Error(`Judul kolom tidak ditemukan. Berkas harus memuat kolom: ${headers.join(', ')}.`);
  const result: { row: number; values: Record<string, string> }[] = [];
  for (let index = headerRow + 1; index <= sheet.rowCount; index += 1) {
    const values = Object.fromEntries(headers.map(header => [header, positions[header] ? cellText(sheet.getRow(index).getCell(positions[header]).value) : '']));
    if (Object.values(values).some(Boolean)) result.push({ row: index, values });
  }
  return result;
}
