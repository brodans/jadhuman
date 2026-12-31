import { useEffect, useRef, useState, type ClipboardEvent } from 'react';
import { promptValue, toast } from '../lib/feedback';
import { isSafeLink, normalizeUrl, sanitizeHtml } from '../data/guide';
import type { IconName } from '../data/icons';
import Icon from './Icon';

type Tool = { icon: IconName; title: string; command?: string; value?: string; divider?: boolean };
const TOOLS: Tool[] = [
  { icon: 'format-bold', title: 'Tebal', command: 'bold' },
  { icon: 'format-italic', title: 'Miring', command: 'italic' },
  { icon: 'format-underline', title: 'Garis bawah', command: 'underline' },
  { icon: 'format-header-2', title: 'Judul bagian', command: 'formatBlock', value: 'h2', divider: true },
  { icon: 'format-header-3', title: 'Sub judul', command: 'formatBlock', value: 'h3' },
  { icon: 'format-list-bulleted', title: 'Daftar butir', command: 'insertUnorderedList' },
  { icon: 'format-list-numbered', title: 'Daftar bernomor', command: 'insertOrderedList' },
  { icon: 'format-quote-close', title: 'Kutipan', command: 'formatBlock', value: 'blockquote' },
  { icon: 'link-variant', title: 'Sisipkan tautan', divider: true },
  { icon: 'format-clear', title: 'Hapus format', command: 'removeFormat' },
];
const escapeText = (text: string) => { const box = document.createElement('div'); box.textContent = text; return box.innerHTML.replace(/\n/g, '<br>'); };

/** Penyunting teks berformat. Isinya selalu disaring sebelum ditampilkan dan disimpan. */
export default function RichText({ value, onChange, placeholder = 'Tulis isi di sini...' }: { value: string; onChange: (html: string) => void; placeholder?: string }) {
  const editorRef = useRef<HTMLDivElement>(null);
  const last = useRef<string | null>(null);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (editorRef.current && value !== last.current) { last.current = value; editorRef.current.innerHTML = sanitizeHtml(value); }
  }, [value]);
  const read = () => { if (!editorRef.current) return; const html = sanitizeHtml(editorRef.current.innerHTML); last.current = html; onChange(html); };
  const insert = (html: string) => document.execCommand('insertHTML', false, html);
  const addLink = async () => {
    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
    const text = selection?.toString() || '';
    const answer = await promptValue('Alamat tautan (https://...)');
    if (answer === null) return;
    const url = normalizeUrl(answer);
    if (!isSafeLink(url)) return toast('Alamat tautan tidak valid. Gunakan alamat yang diawali http:// atau https://', 'error');
    editorRef.current?.focus();
    if (range) { selection?.removeAllRanges(); selection?.addRange(range); }
    if (text) document.execCommand('createLink', false, url);
    else insert(Object.assign(document.createElement('a'), { href: url, textContent: url }).outerHTML);
    read();
  };
  const run = (tool: Tool) => {
    editorRef.current?.focus();
    if (!tool.command) return void addLink();
    document.execCommand(tool.command, false, tool.value);
    read();
  };
  const paste = (event: ClipboardEvent) => {
    event.preventDefault();
    const html = event.clipboardData.getData('text/html');
    insert(html ? sanitizeHtml(html) : escapeText(event.clipboardData.getData('text/plain')));
    read();
  };
  const empty = !value || value === '<br>' || value === '<p></p>';
  return (
    <div className={`overflow-hidden rounded-xl border transition-colors ${focused ? 'border-primary-400 ring-2 ring-primary-100 dark:border-primary-600 dark:ring-primary-900/30' : 'border-slate-200 dark:border-slate-700'}`}>
      <div role="toolbar" aria-label="Pemformatan teks" className="flex flex-wrap items-center gap-0.5 border-b border-slate-200 bg-slate-50 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900/40">
        {TOOLS.map(tool => <span key={tool.title} className="contents">{tool.divider && <span aria-hidden="true" className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" />}<button type="button" title={tool.title} aria-label={tool.title} onMouseDown={event => { event.preventDefault(); run(tool); }} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); run(tool); } }} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition hover:bg-white hover:text-primary-600 dark:text-slate-300 dark:hover:bg-slate-800"><Icon name={tool.icon} size="lg" /></button></span>)}
      </div>
      <div className="relative bg-white dark:bg-slate-800">
        {empty && !focused && <span className="pointer-events-none absolute left-4 top-3 text-sm text-slate-400 dark:text-slate-500">{placeholder}</span>}
        <div ref={editorRef} role="textbox" tabIndex={0} aria-multiline="true" aria-label="Isi panduan" contentEditable suppressContentEditableWarning onInput={read} onPaste={paste} onFocus={() => setFocused(true)} onBlur={() => { setFocused(false); read(); }} className="panduan-isi min-h-64 max-w-none px-4 py-3 text-sm text-slate-800 focus:outline-none dark:text-slate-100" />
      </div>
    </div>
  );
}
