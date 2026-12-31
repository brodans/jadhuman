import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, Search, X } from 'lucide-react';

type SidebarIcon = ComponentType<{ className?: string; size?: number | string }>;
type SidebarPage = { id: string; label: string; icon: SidebarIcon };
interface SidebarGroupInfo { key: string; label: string; icon: SidebarIcon; tone?: string }
interface EntryGroup extends SidebarGroupInfo { searchable?: boolean; children: SidebarEntry[] }
interface SidebarGroup extends SidebarGroupInfo { searchable?: boolean; children: SidebarNode[] }
/** Susunan menu: string adalah id halaman, objek adalah grup yang boleh bertingkat. */
export type SidebarEntry = string | EntryGroup;
type SidebarNode = SidebarPage | SidebarGroup;

/** Buang halaman tanpa izin, lalu grup yang menjadi kosong. */
function resolve(entries: SidebarEntry[], pages: SidebarPage[]): SidebarNode[] {
  return entries.flatMap((entry): SidebarNode[] => {
    if (typeof entry === 'string') return pages.filter(page => page.id === entry);
    const children = resolve(entry.children, pages);
    return children.length ? [{ ...entry, children }] : [];
  });
}
/** Kunci semua grup yang membungkus halaman aktif, dari luar ke dalam. */
function trailOf(nodes: SidebarNode[], pageId: string): string[] | null {
  for (const node of nodes) {
    if (!('children' in node)) { if (node.id === pageId) return []; continue; }
    const inner = trailOf(node.children, pageId);
    if (inner) return [node.key, ...inner];
  }
  return null;
}

/** Halaman yang cocok dengan kata kunci, beserta nama grup pembungkusnya. */
function findPages(nodes: SidebarNode[], words: string[], parent = ''): { page: SidebarPage; parent: string }[] {
  return nodes.flatMap(node => {
    if ('children' in node) return findPages(node.children, words, node.label);
    const text = `${parent} ${node.label}`.toLowerCase();
    return words.every(word => text.includes(word)) ? [{ page: node, parent }] : [];
  });
}

type Props = {
  menu: SidebarEntry[];
  pages: SidebarPage[];
  tones: Record<string, string>;
  activePage: string;
  /** Lebar penuh; bila tidak, hanya ikon dan grup dibuka sebagai panel melayang. */
  expanded: boolean;
  onOpen: (pageId: string) => void;
  onPreload: (pageId: string) => void;
  onExpand: () => void;
};

const SEARCH_FLYOUT = '__search__';

export default function SidebarMenu({ menu, pages, tones, activePage, expanded, onOpen, onPreload, onExpand }: Props) {
  const nodes = useMemo(() => resolve(menu, pages), [menu, pages]);
  const trail = useMemo(() => trailOf(nodes, activePage) || [], [nodes, activePage]);
  const trailKey = trail.join('/');
  const [openGroups, setOpenGroups] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [flyout, setFlyout] = useState<{ key: string; top: number; left: number } | null>(null);
  const sectionRef = useRef<HTMLDivElement>(null);
  const flyoutRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const flyoutSearchRef = useRef<HTMLInputElement>(null);
  const closeTimer = useRef<number | undefined>(undefined);

  // Grup di sepanjang jalur halaman aktif terbuka sendiri; subgrup lain ditutup agar menu tetap pendek.
  useEffect(() => {
    if (!trailKey) return;
    setOpenGroups(current => [...new Set([...current.filter(key => nodes.some(node => 'children' in node && node.key === key)), ...trailKey.split('/')])]);
  }, [trailKey, nodes]);
  // Menu admin panjang: pastikan halaman aktif tetap terlihat setelah grupnya terbuka.
  useEffect(() => {
    if (query.trim()) return;
    const timer = window.setTimeout(() => sectionRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' }), 340);
    return () => window.clearTimeout(timer);
  }, [activePage, trailKey, expanded, query]);
  useEffect(() => { if (expanded) setFlyout(null); }, [expanded]);
  useEffect(() => () => window.clearTimeout(closeTimer.current), []);
  useEffect(() => {
    if (!flyout) return;
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (flyoutRef.current?.contains(target) || document.querySelector(`[data-flyout-key="${CSS.escape(flyout.key)}"]`)?.contains(target)) return;
      setFlyout(null);
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setFlyout(null); };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey); };
  }, [flyout]);
  // Tinggi panel berubah saat subgrup dibuka: jaga agar tetap utuh di layar.
  useLayoutEffect(() => {
    const panel = flyoutRef.current;
    if (panel && flyout) panel.style.top = `${Math.max(16, Math.min(flyout.top, window.innerHeight - 16 - panel.offsetHeight))}px`;
  }, [flyout, openGroups, query]);

  useEffect(() => {
    if (flyout?.key === SEARCH_FLYOUT) window.setTimeout(() => flyoutSearchRef.current?.focus(), 40);
  }, [flyout?.key]);

  const isDesktop = () => window.innerWidth >= 1024;
  const cancelClose = () => window.clearTimeout(closeTimer.current);
  const scheduleClose = () => {
    cancelClose();
    closeTimer.current = window.setTimeout(() => {
      if (flyoutRef.current?.querySelector('input:focus')) return;
      setFlyout(null);
    }, 180);
  };
  const showFlyout = (key: string, element: HTMLElement) => {
    cancelClose();
    const box = element.getBoundingClientRect();
    setFlyout({ key, top: box.top, left: box.right + 10 });
  };
  /** Dalam satu grup hanya satu subgrup yang terbuka. */
  const toggle = (key: string, siblings: SidebarNode[] = []) => setOpenGroups(current => {
    if (current.includes(key)) return current.filter(item => item !== key);
    return [...current.filter(item => !siblings.some(node => 'children' in node && node.key === item)), key];
  });
  const openPage = (pageId: string) => { setQuery(''); setFlyout(null); onOpen(pageId); };
  const preload = (pageId: string) => ({ onMouseEnter: () => onPreload(pageId), onFocus: () => onPreload(pageId) });

  const words = useMemo(() => query.trim().toLowerCase().split(/\s+/).filter(Boolean), [query]);
  const globalMatches = useMemo(() => words.length ? findPages(nodes, words) : [], [nodes, words]);

  const renderPage = (page: SidebarPage, depth: number, caption = '') => (
    <button key={page.id} type="button" className={`sb-link ${depth ? 'sb-sublink' : ''}`} data-depth={depth} data-tone={depth ? undefined : tones[page.id] || 'file'} data-tip={!expanded && !depth ? page.label : undefined}
      aria-current={page.id === activePage ? 'page' : undefined} aria-label={expanded || depth ? undefined : page.label} onClick={() => openPage(page.id)} {...preload(page.id)}>
      <span className="sb-chip" aria-hidden="true"><page.icon /></span>
      <span className="sb-label">{page.label}{caption && <small className="sb-caption">{caption}</small>}</span>
    </button>
  );
  const renderChildren = (group: SidebarGroup, depth: number) => (
    <>
      {group.children.map(child => renderNode(child, depth, group.children))}
    </>
  );
  const renderGroup = (group: SidebarGroup, depth: number, siblings: SidebarNode[]) => {
    const open = openGroups.includes(group.key);
    const hovering = !expanded && !depth;
    return (
      <Fragment key={group.key}>
        <button type="button" className={`sb-link sb-parent ${depth ? 'sb-sublink' : ''}`} data-depth={depth} data-tone={depth ? undefined : group.tone} data-active={trail.includes(group.key) || undefined} data-tip={hovering ? group.label : undefined} data-flyout-key={depth ? undefined : group.key}
          aria-expanded={hovering ? flyout?.key === group.key : open} aria-label={expanded || depth ? undefined : group.label}
          onMouseEnter={event => { if (hovering && isDesktop()) showFlyout(group.key, event.currentTarget); }}
          onMouseLeave={() => { if (hovering && isDesktop()) scheduleClose(); }}
          onClick={event => {
            if (!hovering) {
              const panel = event.currentTarget.nextElementSibling;
              toggle(group.key, depth ? siblings : []);
              // Subgrup di tepi bawah: perlihatkan isinya setelah selesai terbuka.
              if (depth && !open) window.setTimeout(() => panel?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 340);
            }
            else if (isDesktop()) showFlyout(group.key, event.currentTarget);
            else { onExpand(); setOpenGroups(current => [...new Set([...current, group.key])]); }
          }}>
          <span className="sb-chip" aria-hidden="true"><group.icon /></span>
          <span className="sb-label">{group.label}</span>
          <ChevronRight className="sb-chev" aria-hidden="true" />
        </button>
        {/* Saat ciut, isi grup tingkat atas hanya tampil di panel melayang. */}
        {!hovering && <div className="sb-sub" inert={!open}><div><div className="sb-sub-inner">{renderChildren(group, depth + 1)}</div></div></div>}
      </Fragment>
    );
  };
  const renderNode = (node: SidebarNode, depth = 0, siblings: SidebarNode[] = nodes) => 'children' in node ? renderGroup(node, depth, siblings) : renderPage(node, depth);

  const flyoutGroup = !expanded && flyout && flyout.key !== SEARCH_FLYOUT
    ? nodes.find((node): node is SidebarGroup => 'children' in node && node.key === flyout.key)
    : undefined;

  const searchInput = (ref: typeof searchRef) => (
    <div className={`sb-search ${expanded ? 'sb-search-global' : ''}`}>
      <Search aria-hidden="true" />
      <input
        ref={ref}
        className="bg-transparent"
        type="text"
        inputMode="search"
        enterKeyHint="search"
        value={query}
        placeholder="Cari menu..."
        aria-label="Cari semua menu"
        autoComplete="off"
        spellCheck={false}
        onChange={event => setQuery(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && globalMatches.length) openPage(globalMatches[0].page.id);
          if (event.key === 'Escape' && query) { event.stopPropagation(); setQuery(''); setFlyout(null); }
        }}
      />
      {query && <button type="button" className="sb-search-clear" aria-label="Hapus pencarian" onClick={() => { setQuery(''); ref.current?.focus(); }}><X aria-hidden="true" /></button>}
    </div>
  );

  const searchResults = words.length
    ? (globalMatches.length ? globalMatches.map(match => renderPage(match.page, 0, match.parent)) : <p className="sb-empty" role="status">Menu tidak ditemukan. Coba kata lain.</p>)
    : null;

  return (
    <div ref={sectionRef} className="sb-section">
      {expanded ? (
        searchInput(searchRef)
      ) : (
        <button
          type="button"
          className="sb-link"
          data-tone="file"
          data-tip="Cari menu"
          data-flyout-key={SEARCH_FLYOUT}
          aria-label="Cari menu"
          aria-expanded={flyout?.key === SEARCH_FLYOUT}
          onMouseEnter={event => { if (isDesktop()) showFlyout(SEARCH_FLYOUT, event.currentTarget); }}
          onMouseLeave={() => { if (isDesktop()) scheduleClose(); }}
          onClick={event => {
            if (isDesktop()) showFlyout(SEARCH_FLYOUT, event.currentTarget);
            else { onExpand(); window.setTimeout(() => searchRef.current?.focus(), 120); }
          }}
        >
          <span className="sb-chip" aria-hidden="true"><Search /></span>
          <span className="sb-label">Cari menu</span>
        </button>
      )}

      {words.length && expanded ? searchResults : nodes.map(node => renderNode(node))}

      {flyout && flyoutGroup && createPortal(
        <div ref={flyoutRef} onMouseEnter={cancelClose} onMouseLeave={scheduleClose} className="sb-flyout" style={{ left: flyout.left }}>
          <p className="sb-flyout-title">{flyoutGroup.label}</p>
          <div className="sb-flyout-body">{renderChildren(flyoutGroup, 1)}</div>
        </div>, document.body)}

      {!expanded && flyout?.key === SEARCH_FLYOUT && createPortal(
        <div ref={flyoutRef} onMouseEnter={cancelClose} onMouseLeave={scheduleClose} className="sb-flyout" style={{ left: flyout.left }}>
          <p className="sb-flyout-title">Cari Menu</p>
          <div className="sb-flyout-body">
            {searchInput(flyoutSearchRef)}
            {searchResults}
          </div>
        </div>, document.body)}
    </div>
  );
}
