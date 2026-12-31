import { useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { ADMIN_TABS } from '../admin/data/menu';
import { DEFAULT_USER_PERMISSIONS, PERMISSION_GROUPS, SEARCH_PERMISSION_BY_TAB, TAB_PERMISSION_LABELS, type TabPermissions } from '../lib/userManager';

type Key = keyof TabPermissions;
type Props = { value: TabPermissions; onChange: (value: TabPermissions) => void };

const ADMIN_KEYS = new Set<string>(ADMIN_TABS);
const quick = 'h-9 rounded-lg border border-[var(--app-border)] px-3 text-[13px] font-semibold text-[var(--app-fg)] transition-colors hover:bg-[var(--app-accent)]';

function Switch({ checked, disabled, label, onChange }: { checked: boolean; disabled?: boolean; label: string; onChange: (checked: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)} className="grid h-11 w-13 shrink-0 place-items-center disabled:cursor-not-allowed disabled:opacity-50">
      <span className={`flex h-6 w-11 items-center rounded-full p-0.5 transition-colors ${checked ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-600'}`}><span className={`size-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`} /></span>
    </button>
  );
}

/** Nyalakan atau matikan menu; izin pencariannya ikut mati bila tidak ada lagi menu yang memakainya. */
function withMenus(current: TabPermissions, keys: Key[], allowed: boolean): TabPermissions {
  const next = { ...current };
  keys.forEach(key => { if (key !== 'tabLogin') next[key] = allowed; });
  if (!allowed) {
    keys.forEach(key => {
      const search = SEARCH_PERMISSION_BY_TAB[key];
      if (search && !(Object.keys(SEARCH_PERMISSION_BY_TAB) as Key[]).some(tab => SEARCH_PERMISSION_BY_TAB[tab] === search && next[tab])) next[search] = false;
    });
  }
  return next;
}

export default function PermissionEditor({ value, onChange }: Props) {
  const [keyword, setKeyword] = useState('');
  const [open, setOpen] = useState<string[]>([PERMISSION_GROUPS[0].label]);
  const words = keyword.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const groups = PERMISSION_GROUPS.map(group => ({
    ...group,
    shown: group.keys.filter(key => words.every(word => `${group.label} ${TAB_PERMISSION_LABELS[key]}`.toLowerCase().includes(word))),
  })).filter(group => group.shown.length);
  const setAll = (allowed: boolean) => {
    const next = Object.fromEntries(Object.keys(value).map(key => [key, allowed])) as unknown as TabPermissions;
    onChange({ ...next, tabLogin: true });
  };

  return (
    <section aria-labelledby="hak-akses" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="hak-akses" className="text-sm font-bold text-[var(--app-fg)]">Hak akses</h3>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={quick} onClick={() => onChange({ ...DEFAULT_USER_PERMISSIONS })}>Bawaan</button>
          <button type="button" className={quick} onClick={() => setAll(true)}>Aktifkan semua</button>
          <button type="button" className={quick} onClick={() => setAll(false)}>Matikan semua</button>
        </div>
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-500 dark:text-slate-400" aria-hidden="true" />
        <input type="search" value={keyword} onChange={event => setKeyword(event.target.value)} aria-label="Cari hak akses" placeholder="Cari menu atau fitur" className="h-11 w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-card)] pl-10 pr-3.5 text-base text-[var(--app-fg)] outline-none placeholder:text-slate-400 focus:border-[var(--app-primary)] focus:ring-4 focus:ring-[var(--app-primary)]/15 sm:text-sm" />
      </div>
      {!groups.length && <p className="py-6 text-center text-sm text-[var(--app-muted-fg)]">Tidak ada hak akses yang cocok.</p>}
      {groups.map(group => {
        const expanded = !!words.length || open.includes(group.label);
        const locked = !!group.parent && !value[group.parent];
        const active = group.keys.filter(key => value[key]).length;
        const optional = group.keys.filter(key => key !== 'tabLogin');
        return (
          <div key={group.label} className="overflow-hidden rounded-xl border border-[var(--app-border)]">
            <div className="flex items-center bg-slate-50 pr-2 dark:bg-slate-900/40">
              <button type="button" aria-expanded={expanded} onClick={() => setOpen(current => current.includes(group.label) ? current.filter(item => item !== group.label) : [...current, group.label])} className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 px-3.5 py-2 text-left">
                <ChevronDown className={`size-4 shrink-0 text-[var(--app-muted-fg)] transition-transform ${expanded ? '' : '-rotate-90'}`} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-semibold text-[var(--app-fg)]">{group.label}</span>
                  <span className="block text-xs text-[var(--app-muted-fg)]">{locked && group.parent ? `Aktifkan ${TAB_PERMISSION_LABELS[group.parent]} lebih dulu` : `${active} dari ${group.keys.length} aktif`}</span>
                </span>
              </button>
              <Switch label={`Semua di ${group.label}`} disabled={locked} checked={optional.every(key => value[key])} onChange={checked => onChange(withMenus(value, optional, checked))} />
            </div>
            {expanded && (
              <ul className="divide-y divide-[var(--app-border)] border-t border-[var(--app-border)]">
                {group.shown.map(key => {
                  const search = SEARCH_PERMISSION_BY_TAB[key];
                  return (
                    <li key={key} className="flex flex-wrap items-center gap-x-2 py-0.5 pl-3.5 pr-2">
                      <span className={`min-w-0 flex-1 text-sm leading-snug ${value[key] ? 'font-medium text-[var(--app-fg)]' : 'text-[var(--app-muted-fg)]'}`}>{TAB_PERMISSION_LABELS[key]}</span>
                      <Switch label={TAB_PERMISSION_LABELS[key]} disabled={key === 'tabLogin' || locked} checked={value[key]} onChange={checked => onChange(withMenus(value, [key], checked))} />
                      {search && value[key] && (
                        <label className="mb-2 flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg bg-slate-50 px-3 text-[13px] text-[var(--app-fg)] dark:bg-slate-900/40">
                          <input type="checkbox" checked={value[search]} onChange={event => onChange({ ...value, [search]: event.target.checked })} className="size-4.5 shrink-0 accent-emerald-600" />
                          {ADMIN_KEYS.has(key) ? 'Kelola data semua pegawai' : TAB_PERMISSION_LABELS[search]}
                        </label>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </section>
  );
}
