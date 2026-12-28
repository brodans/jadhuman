type WebNewListResult<T = any> = {
  items: T[];
  total: number | null;
  page: number | null;
  pageSize: number | null;
  raw: any;
};

const toNum = (v: any): number | null => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

export function normalizeWebNewList(raw: any): WebNewListResult {
  const d = raw?.data ?? raw;
  const candidates = [
    d,
    d?.data,
    d?.items,
    d?.rows,
    d?.content,
    d?.result,
    raw?.items,
    raw?.rows,
    raw?.content,
  ];

  let items: any[] = [];
  for (const c of candidates) {
    if (Array.isArray(c)) { items = c; break; }
  }
  // sometimes nested {data:{data:[] , total:...}}
  if (!Array.isArray(items) || items.length === 0) {
    const nested = d?.data;
    if (Array.isArray(nested)) items = nested;
  }

  const meta = (d && typeof d === 'object' && !Array.isArray(d)) ? d : {};
  const meta2 = (d?.data && typeof d.data === 'object' && !Array.isArray(d.data)) ? d.data : {};
  const total =
    toNum(meta.total) ?? toNum(meta.totalData) ?? toNum(meta.totalItems) ?? toNum(meta.count) ??
    toNum(meta2.total) ?? toNum(meta2.totalData) ?? toNum(meta2.totalItems) ?? toNum(meta2.count) ??
    toNum(raw?.total) ?? toNum(raw?.totalData) ?? null;
  const page = toNum(meta.page) ?? toNum(meta.pageNumber) ?? toNum(meta.currentPage) ?? toNum(meta2.page) ?? toNum(meta2.pageNumber) ?? null;
  const pageSize = toNum(meta.pageSize) ?? toNum(meta.limit) ?? toNum(meta.perPage) ?? toNum(meta2.pageSize) ?? toNum(meta2.limit) ?? null;

  return { items: Array.isArray(items) ? items : [], total, page, pageSize, raw };
}

export function buildWebNewListParams(opts: {
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortType?: 'asc' | 'desc' | string;
  search?: string;
  tanggal1?: string;
  tanggal2?: string;
  kodeInstansi?: string;
  extra?: Record<string, any>;
}) {
  const page = Math.max(1, Number(opts.page || 1));
  const pageSize = Math.max(1, Number(opts.pageSize || 20));
  const params: Record<string, any> = {
    page,
    pageNumber: page,
    pageSize,
    limit: pageSize,
    perPage: pageSize,
  };
  if (opts.sortBy) params.sortBy = opts.sortBy;
  if (opts.sortType) params.sortType = opts.sortType;
  if (opts.search !== undefined) params.search = opts.search;
  if (opts.tanggal1) params.tanggal1 = opts.tanggal1;
  if (opts.tanggal2) params.tanggal2 = opts.tanggal2;
  if (opts.kodeInstansi) params.kodeInstansi = opts.kodeInstansi;
  if (opts.extra) {
    for (const [k, v] of Object.entries(opts.extra)) {
      if (v !== undefined && v !== null && v !== '') params[k] = v;
    }
  }
  return params;
}
