import type { ComponentType } from 'react';
import type { IconName } from '../data/icons';

export type Row = Record<string, unknown>;
type Primitive = string | number | boolean | null;
export type Option = { value: Primitive; label: string };

export type Lookup = {
  endpoint: string;
  /** Kunci nilai dan label pada baris hasil lookup. */
  value: string;
  label: string;
  dependsOn?: string;
  /** Nama parameter untuk dependsOn bila berbeda dari kuncinya. */
  paramKey?: string;
  params?: Row;
  /** Dipilih lewat jendela pencarian bertabel, untuk data besar seperti pegawai dan lokasi. */
  modal?: {
    title: string;
    searchPlaceholder?: string;
    labelKey: string;
    /** Kunci formulir yang diisi dari baris terpilih: { kunciForm: kunciBaris }. */
    fills?: Record<string, string>;
    columns: Column[];
  };
};

/** Nilai "!X" berarti "selain X"; daftar berarti salah satunya. */
export type Condition = { key: string; value: Primitive | Primitive[] };

export type Column = {
  key: string;
  title: string;
  date?: boolean;
  time?: boolean;
  currency?: boolean;
  numeric?: boolean;
  chips?: boolean;
  image?: boolean;
  /** Foto log presensi berasal dari server absensi, bukan dari web-new. */
  externalImage?: boolean;
  /** Kolom boolean yang menandai lampiran ada tanpa mengirim isinya di daftar. */
  presenceKey?: string;
  options?: Option[];
  emptyText?: string;
  compose?: (row: Row) => string;
  requiresAllInstansi?: boolean;
  hiddenWhenAllInstansi?: boolean;
};

type FieldType = 'text' | 'email' | 'password' | 'number' | 'date' | 'time' | 'textarea' | 'select' | 'toggle' | 'checkbox' | 'radio';

export type Field = {
  key: string;
  label: string;
  type: FieldType;
  lookup?: Lookup;
  options?: Option[];
  required?: boolean;
  requiredOnCreate?: boolean;
  placeholder?: string;
  hint?: string;
  pattern?: string;
  patternMessage?: string;
  span?: 2;
  rows?: number;
  group?: string;
  groupIcon?: IconName;
  groupHint?: string;
  default?: Primitive;
  visibleWhen?: Condition;
  hiddenWhen?: Condition;
  /** Tampil menurut label opsi yang dipilih pada field lain. */
  visibleWhenOptionLabel?: { key: string; in: string[] };
  lockedWithoutAllInstansi?: boolean;
  requiresAllInstansi?: boolean;
  lockedWhenFilled?: string;
  /** Dikunci dan dikosongkan bila nilainya sama dengan data induk. */
  lockedWhenSame?: { key: string; parentKey: string; placeholder: string; hint: string };
  /** Nilai diturunkan dari baris lookup field lain. */
  derivedFrom?: { key: string; optionKey: string }[];
  /** Hanya untuk membantu pengisian; tidak dikirim ke server. */
  transient?: boolean;
};

export type Filter = {
  key: string;
  label: string;
  type: 'select' | 'number';
  lookup?: Lookup;
  options?: Option[];
  colSpan?: number;
  maxWidth?: string;
  advanced?: boolean;
  default?: string;
  requiresAllInstansi?: boolean;
};

export type ActionColor = 'blue' | 'red' | 'green' | 'amber' | 'violet' | 'cyan' | 'slate';
type Permission = 'CREATE' | 'UPDATE' | 'DELETE' | 'APPROVE_PROFILE';

export type RowAction = {
  key: string;
  label: string;
  icon: IconName;
  color?: ActionColor;
  /** Diletakkan setelah tombol Ubah. */
  trailing?: boolean;
  permission: Permission;
  endpoint: string;
  method: 'PUT' | 'POST' | 'DELETE';
  /** "$kunci" diganti nilai baris, "$input" diganti isian prompt. */
  payload?: Row;
  prompt?: { label: string; required?: boolean; inputType?: 'text' | 'password'; pattern?: string; patternMessage?: string };
  confirm: string;
  success: string;
  visibleWhen?: Condition;
  requiresAllInstansi?: boolean;
  /** Hanya pejabat bereselon (bila akunnya akun pegawai). */
  requiresEselon?: boolean;
};

export type ToolbarAction = Omit<RowAction, 'payload' | 'prompt' | 'color' | 'trailing'> & { visibleWhenEmpty?: boolean; requiresFilterKeys?: string[] };
type ToolbarLink = { key: string; label: string; icon: IconName; permission: Permission; badge?: { endpoint: string; key: string; title: string }; View: ComponentType<{ onBack: () => void }> };

export type DetailItem = { key: string; label: string; span?: 2; format?: 'date' | 'datetime' | 'boolean' | 'image' };
export type DetailSection = { title: string; icon: IconName; aside?: boolean; items: DetailItem[] };
export type DetailDef = {
  endpoint: string;
  title: string;
  variant?: 'employee' | 'approval' | 'evidence';
  photo?: { endpoint: string };
  sections: DetailSection[];
  actions?: RowAction[];
};

export type ChildDef = {
  endpoint: string;
  parentKey: string;
  title?: string;
  hint?: string;
  emptyText?: string;
  defaultsFromParent?: string[];
  reloadAfterSave?: boolean;
  writeRequiresAllInstansi?: boolean;
  /** Tombol tambah hanya muncul bila data induk memenuhi syarat ini. */
  addWhen?: Condition;
  columns: Column[];
  fields: Field[];
};

export type PhotoDef = { getEndpoint: string; uploadEndpoint: string; deleteEndpoint: string; parentKey: string; fileField: string; accept: string; maxSizeMB: number };
type ChildSection = { id: string; label: string; icon: IconName; visibleWhen?: Condition; child: ChildDef };
export type FormTab = { id: string; label: string; icon: IconName; requiresSaved?: boolean; fields?: Field[]; photo?: PhotoDef; child?: ChildDef; childSections?: ChildSection[] };
export type HistoryWrite = { endpoint: string; parentKey: string; tmtKey: string; keys: string[]; prefillKeys?: string[]; required: string[]; label: string };

/** Impor lewat endpoint server; pilihan, keterangan, dan lampiran berlaku untuk seluruh baris. */
export type ImportConfig = {
  excelColumns: string[];
  lookup: { key: string; label: string; placeholder: string; endpoint?: string; options?: Option[] };
  noSurat?: boolean;
  templateFilename: string;
  formTitle: string;
  existLabel: string;
  note: string;
  doneNote?: string;
  previewColumns: { key: string; label: string; align?: 'center'; format?: 'date'; mono?: boolean; strong?: boolean }[];
};

export type SheetError = { row: number; message: string } & Row;
export type SheetPreview = { data: Row[]; errors: SheetError[]; totalRows: number };
export type SheetResult = { successCount: number; errors: SheetError[] };
/** Impor yang dibaca dan divalidasi di browser lalu disimpan baris demi baris. */
export type SheetImport = {
  columns: { key: string; title: string }[];
  template: () => Promise<void>;
  preview: (file: File) => Promise<SheetPreview>;
  save: (rows: Row[]) => Promise<SheetResult>;
};

export type RowMap = {
  endpoint: string;
  title: string;
  timeLabel?: string;
  rowParams?: Record<string, string>;
  filterParams?: string[];
  emptyText?: string;
  requiresAllInstansi?: boolean;
};

export type FormProps = { id: string | null; onBack: () => void };

export type PageDef = {
  /** Alamat halaman pada web-new; dipakai mencocokkan hak akses menu. */
  path: string;
  title: string;
  baseTitle?: string;
  section: string;
  kind?: 'data' | 'report';
  endpoint: string;
  listEndpoint?: string;
  idKey?: string;
  searchKey?: string;
  defaultSort?: string;
  dateFilters?: boolean;
  dateFilterKeys?: { start: string; end: string };
  hideRowNumber?: boolean;
  columns: Column[];
  exportColumns?: Column[];
  serverExcelExport?: string;
  exportable?: boolean;
  filters?: Filter[];
  filterVariant?: 'outline';
  filtersInModal?: boolean;
  requireFilterKeys?: string[];
  requireFilterKeysExceptPegawai?: string[];
  lockFilterToPegawaiUnor?: string;
  create?: boolean;
  update?: boolean;
  remove?: boolean;
  /** Tindakan yang hanya boleh untuk role dengan kewenangan semua instansi. */
  allInstansiActions?: Permission[];
  /** Baris milik instansi lain hanya bisa dilihat oleh role instansi sendiri. */
  rowWriteRequiresOwnInstansi?: boolean;
  formColumns?: 1 | 2;
  formSize?: 'lg' | '2xl';
  formNote?: string;
  fields?: Field[];
  tabs?: FormTab[];
  backAfterUpdate?: boolean;
  historyWrites?: HistoryWrite[];
  rowActions?: RowAction[];
  toolbarActions?: ToolbarAction[];
  toolbarLinks?: ToolbarLink[];
  rowDetail?: DetailDef;
  rowMap?: RowMap;
  importConfig?: ImportConfig;
  sheetImport?: SheetImport;
  /** Halaman form khusus; tanpa ini form tampil sebagai jendela atau halaman bertab. */
  FormView?: ComponentType<FormProps>;
};
