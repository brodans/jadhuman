import { useCallback, useEffect, useState } from 'react';
import { adminApi, listRows, readRow } from '../lib/api';
import AdminPage from '../components/AdminPage';
import Icon from '../components/Icon';
import { Autocomplete, Select, TextInput, type Choice } from '../components/inputs';
import MultiSelect from '../components/MultiSelect';
import Tabs from '../components/Tabs';
import { ActionButton, Button, EmptyRow, Modal, PageButtons, SkeletonRows, useSlow } from '../components/ui';
import { confirmDelete, toast, toastError } from '../lib/feedback';
import { ICONS, type IconName } from '../data/icons';
import { refreshRoleMenus } from '../lib/session';
import type { Row } from '../types';

const TABS: { value: 'menu' | 'permission'; label: string }[] = [{ value: 'menu', label: 'Menu' }, { value: 'permission', label: 'Hak Akses' }];
const menuLabel = (row: Row) => String(row.label || row.name || '-');
const all = async (path: string) => (await listRows(path, { pageSize: 500 })).items;

export default function MenuPage() {
  const [tab, setTab] = useState<'menu' | 'permission'>('menu');
  return (
    <AdminPage section="Setting" title="Permission">
      <div className="overflow-hidden rounded-xl bg-white shadow-sm dark:bg-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-sm bg-primary-500 px-5 py-2.5"><h1 className="text-lg font-semibold text-white">Data Menu</h1></div>
        <div className="px-3"><Tabs tabs={TABS} value={tab} onChange={setTab} />{tab === 'menu' ? <MenuList /> : <Permissions />}</div>
      </div>
    </AdminPage>
  );
}

/* ── Daftar menu ────────────────────────────────────────────────────── */

const COLUMNS = [{ key: 'label', title: 'Nama', sortable: true }, { key: 'menuAction', title: 'Link', sortable: true }, { key: 'icon', title: 'Icon' }, { key: 'idParent', title: 'Parent' }, { key: 'menuOptions', title: 'Keterangan' }];
const ACTIONS: Choice[] = ['VIEW', 'CREATE', 'UPDATE', 'DELETE', 'REPORT', 'APPROVE_PROFILE'].map(value => ({ value, label: value }));
const LEVELS: Choice[] = [{ value: '1', label: '1' }, { value: '2', label: '2' }];
const NEW_MENU = { id: '', label: '', icon: 'mdi-circle-outline', menuAction: '', menuLevel: '', idParent: '', menuOrder: '', actions: [] as string[] };

function MenuList() {
  const [text, setText] = useState('');
  const [query, setQuery] = useState({ q: '', page: 1, pageSize: 10, sortBy: 'createdAt', sortType: 'desc' });
  const [data, setData] = useState<{ items: Row[]; total: number }>({ items: [], total: 0 });
  const [menus, setMenus] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  const [form, setForm] = useState<typeof NEW_MENU | null>(null);
  const [saving, setSaving] = useState(false);
  const slow = useSlow(loading);
  const reload = () => setVersion(current => current + 1);

  useEffect(() => { all('/menu/all').then(setMenus, () => setMenus([])); }, [version]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    listRows('/menu', { pageNumber: query.page, pageSize: query.pageSize, q: query.q, sortBy: query.sortBy, sortType: query.sortType })
      .then(result => { if (active) setData(result); }, error => { if (active) { setData({ items: [], total: 0 }); toastError(error); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [query, version]);

  const parentOf = (row: Row) => { const parent = String(row.idParent || row.parentId || ''); const found = menus.find(item => String(item.id) === parent); return found ? menuLabel(found) : '-'; };
  const edit = async (row: Row) => {
    const item = { ...row, ...await readRow(`/menu/${row.id}`).catch((): Row => ({})) } as Row;
    const value = (key: string) => String(item[key] ?? '');
    setForm({ id: String(row.id), label: menuLabel(item) === '-' ? '' : menuLabel(item), icon: value('icon'), menuAction: value('menuAction') || value('link'), menuLevel: value('menuLevel'), idParent: value('idParent') || value('parentId'), menuOrder: value('menuOrder'), actions: value('menuOptions').split(',').map(part => part.trim().toUpperCase()).filter(Boolean) });
  };
  const save = async () => {
    if (!form) return;
    if (!form.label || !form.menuLevel || !form.actions.length) return toast('Lengkapi seluruh data yang diperlukan.', 'warning');
    setSaving(true);
    try {
      await adminApi({ path: form.id ? `/menu/${form.id}` : '/menu', method: form.id ? 'PUT' : 'POST', payload: {
        label: form.label, menuAction: form.menuAction || '/', menuLevel: Number(form.menuLevel), menuOrder: Number(form.menuOrder) || 1,
        idParent: (form.menuLevel === '2' && form.idParent) || null, icon: form.icon || 'mdi-circle-outline', menuOptions: form.actions.join(','),
      } });
      toast(form.id ? 'Data Berhasil Diperbarui' : 'Data Berhasil Disimpan');
      setForm(null);
      reload();
    } catch (error) { toastError(error); } finally { setSaving(false); }
  };
  const remove = async (row: Row) => {
    if (!await confirmDelete(menuLabel(row), { text: `Hapus menu ${menuLabel(row)}?` })) return;
    try { await adminApi({ path: `/menu/${row.id}`, method: 'DELETE' }); toast('Data Berhasil Dihapus'); reload(); } catch (error) { toastError(error); }
  };
  const change = (patch: Partial<typeof NEW_MENU>) => setForm(current => current && { ...current, ...patch });
  const cell = 'border-r border-slate-200 px-4 py-3 dark:border-slate-700';
  const heading = 'font-semibold text-slate-800 dark:text-slate-200';

  return (
    <div className="space-y-4 pb-6">
      <form className="grid grid-cols-1 gap-x-4 gap-y-3 lg:grid-cols-12" onSubmit={event => { event.preventDefault(); setQuery({ ...query, q: text.trim(), page: 1 }); }}>
        <div className="hidden lg:col-span-8 lg:block" />
        <div className="flex items-center gap-2 lg:col-span-4"><div className="min-w-0 flex-1"><TextInput aria-label="Cari" value={text} clearable placeholder="Cari..." suffix={<Icon name="magnify" size="lg" />} onChange={value => { setText(value); if (!value) setQuery({ ...query, q: '', page: 1 }); }} /></div><button type="button" title="Tambah Menu" aria-label="Tambah Menu" onClick={() => setForm({ ...NEW_MENU })} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-primary-500 hover:bg-primary-50"><Icon name="plus-circle-outline" size="2xl" /></button></div>
      </form>
      <div className="jtl-cards overflow-x-auto border border-slate-200 dark:border-slate-700">
        <table className="w-full min-w-max text-sm" aria-busy={loading}>
          <thead><tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50">
            <th className={`w-16 text-center ${cell} ${heading}`}>No.</th>
            {COLUMNS.map(column => <th key={column.key} className={`text-left ${cell} ${heading}`}><button type="button" disabled={!column.sortable} onClick={() => setQuery({ ...query, page: 1, sortBy: column.key, sortType: query.sortBy === column.key && query.sortType === 'desc' ? 'asc' : 'desc' })} className="flex items-center gap-1">{column.title}{column.sortable && <Icon name={query.sortBy !== column.key ? 'unfold-more-horizontal' : query.sortType === 'asc' ? 'chevron-up' : 'chevron-down'} size="md" className="opacity-70" />}</button></th>)}
            <th className={`w-[10%] px-4 py-3 text-center ${heading}`}>Aksi</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-200 bg-white dark:divide-slate-700 dark:bg-slate-800">
            {slow && !data.items.length ? <SkeletonRows columns={7} /> : !data.items.length ? <EmptyRow colSpan={7}>{loading ? 'Memuat...' : 'Tidak ada data menu'}</EmptyRow> : data.items.map((row, index) => (
              <tr key={String(row.id)} className="text-slate-700 transition-colors hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700/50">
                <td data-card="hide" className={`${cell} text-center`}>{(query.page - 1) * query.pageSize + index + 1}.</td><td data-label="Menu" data-card="title" className={`${cell} font-medium`}>{menuLabel(row)}</td><td data-label="Link" className={cell}>{String(row.menuAction || row.link || '-')}</td><td data-label="Icon" className={cell}>{String(row.icon || '-')}</td><td data-label="Parent" className={cell}>{parentOf(row)}</td><td data-label="Keterangan" className={cell}>{String(row.menuOptions || row.description || '-')}</td>
                <td data-card="actions" className="px-4 py-3"><div className="flex justify-center gap-1"><ActionButton icon="pencil-outline" label="Ubah" onClick={() => void edit(row)} /><ActionButton icon="delete-outline" label="Hapus" color="red" onClick={() => void remove(row)} /></div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-sm text-slate-800 dark:text-slate-200"><span>Tampilkan</span><select aria-label="Jumlah baris" value={query.pageSize} onChange={event => setQuery({ ...query, page: 1, pageSize: Number(event.target.value) })} className="rounded-lg border border-slate-300 bg-white px-2 py-1 dark:border-slate-600 dark:bg-slate-800">{[10, 20, 40, 50, 100].map(size => <option key={size}>{size}</option>)}</select><span>Dari {data.total} data</span></div>
        <PageButtons page={query.page} last={Math.max(1, Math.ceil(data.total / query.pageSize))} onChange={page => setQuery({ ...query, page })} />
      </div>
      {form && (
        <Modal open persistent size="lg" title={form.id ? 'Ubah Menu' : 'Tambah Menu'} onClose={() => setForm(null)} footer={<><Button color="secondary" onClick={() => setForm(null)}>Batal</Button><Button loading={saving} onClick={() => void save()}>Simpan</Button></>}>
          <form onSubmit={event => { event.preventDefault(); void save(); }}>
            <h2 className={`mb-4 text-base ${heading}`}>Menu</h2>
            <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TextInput autoFocus aria-label="Nama" placeholder="Nama *" value={form.label} onChange={label => change({ label })} />
              <TextInput aria-label="Icon" placeholder="Icon" value={form.icon} onChange={icon => change({ icon })} />
              <TextInput aria-label="Link" placeholder="Link" value={form.menuAction} onChange={menuAction => change({ menuAction })} />
              <Select placeholder="Level *" options={LEVELS} value={form.menuLevel} onChange={menuLevel => change({ menuLevel })} />
              {form.menuLevel === '2' && <Autocomplete placeholder="Parent Menu" value={form.idParent} options={menus.filter(menu => Number(menu.menuLevel) === 1).map(menu => ({ value: String(menu.id), label: menuLabel(menu) }))} onChange={idParent => change({ idParent })} />}
              <TextInput aria-label="Urutan" type="number" placeholder="Urutan *" value={form.menuOrder} onChange={menuOrder => change({ menuOrder })} />
            </div>
            <h2 className={`mb-4 text-base ${heading}`}>Permission</h2>
            <MultiSelect placeholder="Aksi *" options={ACTIONS} value={form.actions} onChange={actions => change({ actions })} />
            <button type="submit" hidden />
          </form>
        </Modal>
      )}
    </div>
  );
}

/* ── Hak akses per role ─────────────────────────────────────────────── */

const RIGHTS = [['VIEW', 'View'], ['CREATE', 'Create'], ['UPDATE', 'Update'], ['DELETE', 'Delete'], ['APPROVE_PROFILE', 'Approve Profile']] as const;
type Node = { id: unknown; menuId: string; name: string; icon: string; known: string[]; granted: string[]; mainPage: boolean; children: Node[] };
const codes = (value: unknown) => (Array.isArray(value) ? value : String(value || '').split(',')).map(item => String(item).trim().toUpperCase()).filter(Boolean);
const toNode = (row: Row): Node => {
  const granted = codes(row.permissionList ?? row.permission);
  // Data lama hanya menyimpan REPORT: berarti PDF dan Excel sama-sama diizinkan.
  if (granted.includes('REPORT') && !granted.includes('REPORT_PDF') && !granted.includes('REPORT_EXCEL')) granted.push('REPORT_PDF', 'REPORT_EXCEL');
  return { id: row.id, menuId: String(row.menuId), name: String(row.name || row.label || '-'), icon: String(row.icon || '').replace(/^mdi-/, ''), known: codes(row.actionList ?? row.action), granted, mainPage: !!row.mainPage, children: (Array.isArray(row.children) ? row.children as Row[] : []).map(toNode) };
};
const flatten = (nodes: Node[]) => nodes.flatMap(node => [node, ...node.children]);
const ORDER = ['VIEW', 'CREATE', 'UPDATE', 'DELETE', 'REPORT', 'REPORT_PDF', 'REPORT_EXCEL', 'APPROVE_PROFILE'];
const swap = <T,>(items: T[], from: number, to: number) => { const next = [...items]; [next[from], next[to]] = [next[to], next[from]]; return next; };

function Permissions() {
  const [roles, setRoles] = useState<Choice[]>([]);
  const [role, setRole] = useState('');
  const [nodes, setNodes] = useState<Node[]>([]);
  const [mainPage, setMainPage] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [moving, setMoving] = useState(false);

  useEffect(() => { all('/role/all').then(rows => setRoles(rows.map(row => ({ value: String(row.id), label: String(row.name || row.nama || row.id) }))), toastError); }, []);
  const load = useCallback(async (roleId: string) => (await listRows('/menu/by-role-trx', { roleId })).items.map(toNode), []);
  useEffect(() => {
    setNodes([]);
    setMainPage('');
    if (!role) return;
    let active = true;
    setLoading(true);
    load(role).then(items => { if (active) { setNodes(items); setMainPage(flatten(items).find(node => node.mainPage)?.menuId || ''); } }, error => { if (active) toastError(error); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [role, load]);

  const update = (menuId: string, change: (granted: string[]) => string[]) => setNodes(current => current.map(node => ({ ...node, granted: node.menuId === menuId ? change(node.granted) : node.granted, children: node.children.map(child => child.menuId === menuId ? { ...child, granted: change(child.granted) } : child) })));
  const toggle = (menuId: string, code: string) => update(menuId, granted => {
    const on = !granted.includes(code);
    const next = on ? [...granted, code] : granted.filter(item => item !== code);
    if (code === 'REPORT') return on ? [...new Set([...next, 'REPORT_PDF', 'REPORT_EXCEL'])] : next.filter(item => !item.startsWith('REPORT_'));
    if (code.startsWith('REPORT_') && !next.some(item => item.startsWith('REPORT_'))) return next.filter(item => item !== 'REPORT');
    return next;
  });
  const move = async (node: Node, index: number, direction: 'up' | 'down', parent?: Node) => {
    const target = direction === 'up' ? index - 1 : index + 1;
    const apply = () => setNodes(current => parent ? current.map(item => item.menuId === parent.menuId ? { ...item, children: swap(item.children, index, target) } : item) : swap(current, index, target));
    setMoving(true);
    apply();
    try { await adminApi({ path: `/menu/${node.menuId}/move`, method: 'PUT', payload: { direction } }); }
    catch { apply(); toast('Gagal mengubah urutan menu', 'error'); } finally { setMoving(false); }
  };
  const save = async () => {
    setSaving(true);
    try {
      const data = flatten(nodes).flatMap(node => {
        const main = node.menuId === mainPage;
        const granted = new Set(main ? ['VIEW', ...node.granted] : node.granted);
        const permission = ORDER.filter(code => granted.has(code)).join(',');
        return permission || main ? [{ id: node.id, menuId: node.menuId, roleId: role, permission: permission || null, mainPage: main }] : [];
      });
      await adminApi({ path: '/menu-role/bulk', method: 'POST', payload: { data } });
      toast('Permission berhasil disimpan');
      refreshRoleMenus();
      setNodes(await load(role));
    } catch (error) { toastError(error); } finally { setSaving(false); }
  };

  const cell = 'border-b border-slate-200 px-4 py-3 text-center dark:border-slate-700';
  const heading = 'border-b border-slate-200 px-4 py-3 text-center text-sm font-semibold text-slate-700 dark:border-slate-600 dark:text-slate-200';
  const check = (node: Node, code: string, text: string, small?: boolean) => <label className="inline-flex cursor-pointer items-center gap-2"><input type="checkbox" aria-label={`${text} ${node.name}`} checked={node.granted.includes(code)} onChange={() => toggle(node.menuId, code)} className={`${small ? 'h-4 w-4' : 'h-5 w-5'} cursor-pointer rounded border-slate-300 accent-primary-600`} />{small && <span className="text-sm text-slate-700 dark:text-slate-300">{text}</span>}</label>;
  const line = (node: Node, index: number, siblings: Node[], parent?: Node) => (
    <tr key={node.menuId} className={`transition-colors hover:bg-slate-50 dark:hover:bg-slate-700/30 ${parent ? '' : 'bg-slate-100/50 dark:bg-slate-800/50'}`}>
      <td className="border-b border-slate-200 px-4 py-3 dark:border-slate-700"><div className={`flex items-center gap-3 ${parent ? 'pl-8' : ''}`}>
        <Icon name={node.icon in ICONS ? node.icon as IconName : parent ? 'circle-small' : 'folder-outline'} size="lg" className="text-slate-600 dark:text-slate-300" /><span className="text-sm text-slate-700 dark:text-slate-200">{node.name}</span>
        <span className="ml-auto flex items-center gap-1">{(['up', 'down'] as const).map(direction => <button key={direction} type="button" title={direction === 'up' ? 'Naik' : 'Turun'} aria-label={`${direction === 'up' ? 'Naikkan' : 'Turunkan'} ${node.name}`} disabled={moving || index === (direction === 'up' ? 0 : siblings.length - 1)} onClick={() => void move(node, index, direction, parent)} className="flex h-6 w-6 items-center justify-center rounded text-slate-500 transition-colors hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-slate-600"><Icon name={direction === 'up' ? 'arrow-up' : 'arrow-down'} size="md" /></button>)}</span>
      </div></td>
      <td className={cell}><input type="radio" name="mainPage" aria-label={`Halaman utama ${node.name}`} checked={mainPage === node.menuId} onChange={() => { setMainPage(node.menuId); update(node.menuId, granted => [...new Set(['VIEW', ...granted])]); }} className="h-5 w-5 cursor-pointer accent-primary-600" /></td>
      {RIGHTS.map(([code, title]) => <td key={code} className={cell}>{node.known.includes(code) && check(node, code, title)}</td>)}
      <td className={cell}>{node.known.includes('REPORT') && <div className="flex flex-col items-center gap-1.5">{check(node, 'REPORT', 'Report')}{node.granted.includes('REPORT') && <div className="flex items-center gap-3">{check(node, 'REPORT_PDF', 'PDF', true)}{check(node, 'REPORT_EXCEL', 'Excel', true)}</div>}</div>}</td>
    </tr>
  );
  const message = loading ? 'Memuat permission...' : !role ? 'Pilih role untuk melihat permission' : !nodes.length ? 'Tidak ada data menu' : '';
  return (
    <div className="px-4">
      <div className="relative z-20 mb-6 flex items-end gap-4"><div className="w-64"><Autocomplete label="Role" placeholder="Pilih Role" value={role} options={roles} onChange={setRole} /></div><Button loading={saving} disabled={!role || loading} onClick={() => void save()}>Simpan</Button></div>
      <div className="overflow-x-auto">
        <table className="mb-6 w-full min-w-[820px] border-collapse"><thead><tr className="bg-slate-50 dark:bg-slate-700/50"><th className={`${heading} w-[400px] !text-left`}>Menu</th><th className={`${heading} w-24`}>Main Page</th>{RIGHTS.map(([code, title]) => <th key={code} className={`${heading} w-24`}>{title}</th>)}<th className={`${heading} w-44`}>Report</th></tr></thead>
          <tbody>{nodes.flatMap((node, index) => [line(node, index, nodes), ...node.children.map((child, position) => line(child, position, node.children, node))])}</tbody></table>
        {message && <div className="py-8 text-center text-slate-400">{message}</div>}
      </div>
    </div>
  );
}
