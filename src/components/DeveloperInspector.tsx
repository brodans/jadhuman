import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Clipboard, Code2, Download, Eraser, X, Zap } from 'lucide-react';
import { ApiTrafficEntry, subscribeToApiTraffic } from '../api';

const SECRET_KEYS = /^(password.*|pin|token|accessToken|refreshToken|authorization)$/i;

const redact = (key: string, value: unknown) => {
  if (typeof value !== 'string') return value;
  if (value && SECRET_KEYS.test(key)) return '***';
  return value.length > 5000 ? `${value.slice(0, 200)}... [${value.length} karakter]` : value;
};

const formatPayload = (value: unknown) => {
  if (value === undefined || value === null) return 'null';
  try {
    return JSON.stringify(value, redact, 2);
  } catch {
    return String(value);
  }
};

export default function DeveloperInspector({ enabled }: { enabled: boolean }) {
  const [entries, setEntries] = useState<ApiTrafficEntry[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [panelWidth, setPanelWidth] = useState(420);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [fabY, setFabY] = useState(96);

  const dragRef = useRef<{ active: boolean; startY: number; originY: number; moved: boolean }>({
    active: false,
    startY: 0,
    originY: 96,
    moved: false,
  });
  const dragState = useRef<{ active: boolean }>({ active: false });

  // Subscribe to API traffic
  useEffect(() => {
    const unsubscribe = subscribeToApiTraffic((entry) => {
      setEntries((current) => [...current, entry].slice(-100));
    });
    return () => {
      unsubscribe();
    };
  }, []);

  // Handle panel visibility & mobile drawer state
  useEffect(() => {
    if (!enabled) return;
    setSelectedId(null);
    if (window.innerWidth < 1024) {
      setMobileOpen(true);
    }
  }, [enabled]);

  // Initial FAB positioning boundary check
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const maxY = Math.max(window.innerHeight - 52, 8);
    setFabY((prev) => Math.min(Math.max(prev, 8), maxY));
  }, []);

  // Mobile FAB Touch/Mouse dragging handler
  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || window.innerWidth >= 1024) return;

    const handleMove = (event: MouseEvent | TouchEvent) => {
      if (!dragRef.current.active) return;
      const point = 'touches' in event ? event.touches[0] : event;
      const dy = point.clientY - dragRef.current.startY;
      const nextY = Math.min(
        Math.max(dragRef.current.originY + dy, 8),
        Math.max(window.innerHeight - 52, 8)
      );
      if (Math.abs(dy) > 4) dragRef.current.moved = true;
      setFabY(nextY);
      if ('touches' in event && event.cancelable) event.preventDefault();
    };

    const handleStop = () => {
      dragRef.current.active = false;
    };

    window.addEventListener('mousemove', handleMove as EventListener);
    window.addEventListener('mouseup', handleStop);
    window.addEventListener('touchmove', handleMove as EventListener, { passive: false });
    window.addEventListener('touchend', handleStop);

    return () => {
      window.removeEventListener('mousemove', handleMove as EventListener);
      window.removeEventListener('mouseup', handleStop);
      window.removeEventListener('touchmove', handleMove as EventListener);
      window.removeEventListener('touchend', handleStop);
    };
  }, [enabled]);

  // Auto-sync panel width on desktop resize
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    const syncWidth = () => {
      const maxWidth = Math.max(window.innerWidth - 560, 340);
      const next = Math.min(Math.max(window.innerWidth * 0.34, 340), Math.min(680, maxWidth));
      setPanelWidth(next);
    };
    syncWidth();
    window.addEventListener('resize', syncWidth);
    return () => window.removeEventListener('resize', syncWidth);
  }, [enabled]);

  // Sync `--dev-panel-right-offset` for `.modal-layer` in CSS
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const offset = enabled && window.innerWidth >= 1024 ? panelWidth : 0;
    document.documentElement.style.setProperty('--dev-panel-right-offset', `${offset}px`);
    return () => {
      document.documentElement.style.removeProperty('--dev-panel-right-offset');
    };
  }, [enabled, panelWidth]);

  // Desktop Panel Resize Handler
  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || window.innerWidth < 1024) return;
    const handleMove = (event: MouseEvent) => {
      if (!dragState.current.active) return;
      window.dispatchEvent(new CustomEvent('jadhuman:collapse-sidebar'));
      const nextWidth = Math.min(Math.max(window.innerWidth - event.clientX, 340), 720);
      setPanelWidth(nextWidth);
    };
    const stop = () => {
      dragState.current.active = false;
    };
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', stop);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', stop);
    };
  }, [enabled]);

  // Lock body scroll on mobile drawer active state
  useEffect(() => {
    if (!enabled || !mobileOpen || typeof document === 'undefined' || window.innerWidth >= 1024) return;

    const bodyOverflow = document.body.style.overflow;
    const htmlOverflow = document.documentElement.style.overflow;

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = bodyOverflow;
      document.documentElement.style.overflow = htmlOverflow;
    };
  }, [enabled, mobileOpen]);

  const selectedEntry = entries.find((entry) => entry.id === selectedId) ?? entries[entries.length - 1];
  const successCount = entries.filter((entry) => !entry.error).length;
  const errorCount = entries.length - successCount;

  const exportLog = () => {
    const content = entries
      .map((entry) =>
        [
          `=== ${entry.endpoint} | ${entry.timestamp} | ${entry.duration}ms ===`,
          '[REQUEST]',
          formatPayload(entry.payload),
          entry.error ? '[ERROR]' : '[RESPONSE]',
          formatPayload(entry.error ? { error: entry.error, status: entry.status } : entry.response),
          '',
        ].join('\n')
      )
      .join('\n');
    const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `api-traffic-log-${new Date().toISOString().slice(0, 10)}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const copySelected = async () => {
    if (!selectedEntry) return;
    await navigator.clipboard.writeText(formatPayload(selectedEntry));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const responsePreview = useMemo(() => {
    if (!selectedEntry) return '';
    return formatPayload(
      selectedEntry.error
        ? { error: selectedEntry.error, status: selectedEntry.status }
        : selectedEntry.response
    );
  }, [selectedEntry]);

  const closeInspector = () => {
    if (window.innerWidth < 1024) {
      setMobileOpen(false);
      return;
    }
    window.dispatchEvent(new Event('close-developer-inspector'));
  };

  if (!enabled) return null;

  // ─── TAMPILAN MOBILE (< 1024px) ──────────────────────────────────────────
  if (typeof window !== 'undefined' && window.innerWidth < 1024) {
    return (
      <>
        {/* Floating Action Button (FAB) Dragable */}
        {!mobileOpen && (
          <button
            type="button"
            onClick={() => {
              if (!dragRef.current.moved) setMobileOpen(true);
              dragRef.current.moved = false;
            }}
            style={{ top: `${fabY}px` }}
            className="developer-inspector-layer fixed right-4 z-[500] flex items-center gap-2 rounded-full border border-[var(--app-border)] bg-[var(--app-card)] px-3.5 py-2 text-[10px] font-extrabold uppercase tracking-wider text-[var(--app-fg)] shadow-[0_14px_34px_-14px_rgba(3,55,102,0.5)] touch-none select-none transition-all active:scale-95"
            onMouseDown={(event) => {
              dragRef.current = {
                active: true,
                startY: event.clientY,
                originY: fabY,
                moved: false,
              };
            }}
            onTouchStart={(event) => {
              const touch = event.touches[0];
              dragRef.current = {
                active: true,
                startY: touch.clientY,
                originY: fabY,
                moved: false,
              };
            }}
          >
            <span className="grid h-6 w-6 place-items-center rounded-full bg-[var(--app-accent)] text-[var(--app-primary)]">
              <Code2 className="h-3.5 w-3.5" />
            </span>
            <span>Dev</span>
          </button>
        )}

        {/* Mobile Drawer Overlay */}
        {mobileOpen && (
          <>
            <button
              type="button"
              aria-label="Tutup panel developer"
              className="developer-inspector-layer fixed inset-0 z-[499] bg-[var(--shell-frame)]/45 backdrop-blur-sm animate-fade-in"
              onClick={() => setMobileOpen(false)}
            />

            <aside
              className="developer-inspector-layer fixed inset-x-2 z-[500] flex flex-col overflow-hidden rounded-2xl border border-[var(--app-border)] bg-[var(--app-card)] text-[var(--app-fg)] font-sans shadow-[0_24px_60px_-18px_rgba(3,55,102,0.55)] animate-pop-in"
              style={{ top: 'max(12px, env(safe-area-inset-top))', bottom: 'max(8px, env(safe-area-inset-bottom))' }}
            >
              {/* Header */}
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--app-border)] bg-[var(--app-card)] px-4 py-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-[var(--app-primary)]/15 bg-[var(--app-accent)] text-[var(--app-primary)]">
                    <Code2 className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold uppercase tracking-wider text-[var(--app-fg)]">
                      Network Inspector
                    </p>
                    <p className="text-[10px] text-[var(--app-muted-fg)] font-mono">Developer Mode</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="grid h-8 w-8 place-items-center rounded-xl text-[var(--app-muted-fg)] transition-colors hover:bg-[var(--app-accent)] hover:text-[var(--app-primary)]"
                  aria-label="Tutup inspector"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Toolbar */}
              <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[var(--app-border)] bg-[var(--app-canvas)] px-3 py-2 text-[10px] font-mono">
                <span className="flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> {successCount} OK
                </span>
                <span className="flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 font-bold text-rose-600 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-rose-500" /> {errorCount} ERR
                </span>
                <div className="ml-auto flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setEntries([])}
                    className="grid h-8 w-8 place-items-center rounded-lg text-[var(--app-muted-fg)] transition-colors hover:bg-[var(--app-accent)] hover:text-[var(--app-primary)]"
                    title="Bersihkan log"
                  >
                    <Eraser className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={exportLog}
                    disabled={!entries.length}
                    className="grid h-8 w-8 place-items-center rounded-lg text-[var(--app-muted-fg)] transition-colors hover:bg-[var(--app-accent)] hover:text-[var(--app-primary)] disabled:opacity-30"
                    title="Unduh semua log"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={copySelected}
                    disabled={!selectedEntry}
                    className="grid h-8 w-8 place-items-center rounded-lg text-[var(--app-muted-fg)] transition-colors hover:bg-[var(--app-accent)] hover:text-[var(--app-primary)] disabled:opacity-30"
                    title="Salin detail"
                  >
                    <Clipboard className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Entries List */}
              <div className="flex h-2/5 min-h-0 shrink-0 flex-col border-b border-[var(--app-border)] bg-[var(--app-card)] p-2.5">
                <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5 custom-scrollbar">
                  {entries.length === 0 ? (
                    <div className="py-8 text-center text-[11px] text-[var(--app-muted-fg)]">
                      <span className="mx-auto mb-2 grid h-10 w-10 place-items-center rounded-2xl bg-[var(--app-canvas)]">
                        <Zap className="h-5 w-5 text-slate-300 dark:text-slate-600" />
                      </span>
                      Belum ada komunikasi server.
                    </div>
                  ) : (
                    entries.map((entry) => (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => setSelectedId(entry.id)}
                        className={`w-full rounded-xl border px-3 py-2 text-left transition-all ${
                          selectedEntry?.id === entry.id
                            ? 'border-[var(--app-primary)]/35 bg-[var(--app-accent)] text-[var(--app-fg)] shadow-sm'
                            : 'border-transparent bg-[var(--app-canvas)] text-slate-600 hover:border-[var(--app-border)] hover:bg-[var(--app-accent)]/50 dark:text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              entry.error ? 'bg-rose-500' : 'bg-emerald-500'
                            }`}
                          />
                          <span className="truncate font-mono text-[10px] font-semibold tracking-tight">
                            {entry.endpoint}
                          </span>
                        </div>
                        <div className="mt-1 flex justify-between font-mono text-[9px] text-[var(--app-muted-fg)]">
                          <span>{new Date(entry.timestamp).toLocaleTimeString('id-ID')}</span>
                          <span>{entry.duration}ms</span>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>

              {/* Payload Inspector Area */}
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--app-canvas)] p-3">
                {selectedEntry ? (
                  <>
                    <div className="flex shrink-0 items-center justify-between pb-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 font-mono text-[9px] font-bold ${
                          selectedEntry.error
                            ? 'border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300'
                        }`}
                      >
                        {selectedEntry.error ? 'ERROR' : 'RESPONSE'} · {selectedEntry.status ?? '-'}
                      </span>
                      <span className="font-mono text-[9px] text-[var(--app-muted-fg)]">{selectedEntry.duration} ms</span>
                    </div>

                    <div className="mt-1 grid min-h-0 flex-1 grid-rows-2 gap-3">
                      <section className="flex min-h-0 flex-col">
                        <h3 className="mb-1.5 flex shrink-0 items-center gap-1 font-mono text-[9px] font-bold uppercase tracking-wider text-[var(--app-primary)]">
                          <ChevronDown className="h-3 w-3" /> Request Payload
                        </h3>
                        <pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-[var(--app-border)] bg-[var(--app-card)] p-3 font-mono text-[10px] leading-relaxed text-slate-700 shadow-sm custom-scrollbar dark:text-slate-300">
                          {formatPayload(selectedEntry.payload)}
                        </pre>
                      </section>

                      <section className="flex min-h-0 flex-col">
                        <h3
                          className={`mb-1.5 flex shrink-0 items-center gap-1 font-mono text-[9px] font-bold uppercase tracking-wider ${
                            selectedEntry.error
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          <ChevronUp className="h-3 w-3" /> Response Output
                        </h3>
                        <pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-[var(--app-border)] bg-[var(--app-card)] p-3 font-mono text-[10px] leading-relaxed text-slate-700 shadow-sm custom-scrollbar dark:text-slate-300">
                          {responsePreview}
                        </pre>
                      </section>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-[11px] text-[var(--app-muted-fg)]">
                    <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[var(--app-card)] shadow-sm">
                      <Code2 className="h-4 w-4 text-[var(--app-primary)]" />
                    </span>
                    Pilih request untuk melihat detail.
                  </div>
                )}
              </div>

              {/* Toast Alert */}
              {copied && (
                <div className="absolute bottom-4 right-4 flex items-center gap-1.5 rounded-full bg-[var(--app-primary)] px-3.5 py-1.5 text-[10px] font-bold text-white shadow-xl animate-pop-in">
                  <Check className="h-3.5 w-3.5" /> Tersalin ke clipboard
                </div>
              )}
            </aside>
          </>
        )}
      </>
    );
  }

  // ─── TAMPILAN DESKTOP (≥ 1024px Panel Samping) ─────────────────────────────
  return (
    <aside
      className="developer-inspector-layer relative z-30 ml-3 flex h-full shrink-0 select-none flex-col overflow-hidden rounded-2xl border border-[var(--app-border)] bg-[var(--app-card)] text-[var(--app-fg)] font-sans shadow-[0_18px_44px_-20px_rgba(3,55,102,0.28)] transition-all duration-150"
      style={{ width: `${panelWidth}px`, maxWidth: 'min(68vw, 680px)' }}
    >
      <div className="flex h-full min-h-0 flex-col overflow-hidden">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--app-border)] bg-[var(--app-card)] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-[var(--app-primary)]/15 bg-[var(--app-accent)] text-[var(--app-primary)]">
              <Code2 className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-black uppercase tracking-wider text-[var(--app-fg)]">
                Network Inspector
              </p>
              <p className="text-[10px] text-[var(--app-muted-fg)] font-mono">Developer Mode</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 font-mono text-[10px] font-bold">
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">{successCount} OK</span>
            <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-rose-600 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">{errorCount} ERR</span>
          </div>
        </div>

        {/* Toolbar Bar */}
        <div className="flex shrink-0 items-center gap-2 border-b border-[var(--app-border)] bg-[var(--app-canvas)] px-3 py-2">
          <span className="flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" /> LIVE
          </span>
          <span className="font-mono text-[10px] text-[var(--app-muted-fg)]">{entries.length} requests</span>
          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              onClick={() => setEntries([])}
              className="grid h-8 w-8 place-items-center rounded-lg text-[var(--app-muted-fg)] transition-colors hover:bg-[var(--app-accent)] hover:text-[var(--app-primary)]"
              title="Bersihkan log"
            >
              <Eraser className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={exportLog}
              disabled={!entries.length}
              className="grid h-8 w-8 place-items-center rounded-lg text-[var(--app-muted-fg)] transition-colors hover:bg-[var(--app-accent)] hover:text-[var(--app-primary)] disabled:opacity-30"
              title="Unduh semua log"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={copySelected}
              disabled={!selectedEntry}
              className="grid h-8 w-8 place-items-center rounded-lg text-[var(--app-muted-fg)] transition-colors hover:bg-[var(--app-accent)] hover:text-[var(--app-primary)] disabled:opacity-30"
              title="Salin detail"
            >
              <Clipboard className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={closeInspector}
              className="grid h-8 w-8 place-items-center rounded-lg text-[var(--app-muted-fg)] transition-colors hover:bg-[var(--app-accent)] hover:text-[var(--app-primary)]"
              title="Tutup Developer Inspector"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Main Content Pane */}
        <div className="flex min-h-0 flex-1 divide-x divide-[var(--app-border)]">
          {/* Left Side: Entries List */}
          <div className="w-[42%] min-w-0 space-y-1 overflow-y-auto bg-[var(--app-card)] p-2 custom-scrollbar">
            {entries.length === 0 ? (
              <div className="p-5 text-center text-[11px] text-[var(--app-muted-fg)]">
                <span className="mx-auto mb-2 grid h-10 w-10 place-items-center rounded-2xl bg-[var(--app-canvas)]">
                  <Zap className="h-5 w-5 text-slate-300 dark:text-slate-600" />
                </span>
                Belum ada data request server.
              </div>
            ) : (
              entries.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedId(entry.id)}
                  className={`w-full rounded-xl border px-3 py-2 text-left transition-all ${
                    selectedEntry?.id === entry.id
                      ? 'border-[var(--app-primary)]/35 bg-[var(--app-accent)] text-[var(--app-fg)] shadow-sm'
                      : 'border-transparent bg-[var(--app-canvas)] text-slate-600 hover:border-[var(--app-border)] hover:bg-[var(--app-accent)]/50 dark:text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                        entry.error ? 'bg-rose-500' : 'bg-emerald-500'
                      }`}
                    />
                    <span className="truncate font-mono text-[10px] font-bold tracking-tight">
                      {entry.endpoint}
                    </span>
                  </div>
                  <div className="mt-1 flex justify-between font-mono text-[9px] text-[var(--app-muted-fg)]">
                    <span>{new Date(entry.timestamp).toLocaleTimeString('id-ID')}</span>
                    <span>{entry.duration}ms</span>
                  </div>
                </button>
              ))
            )}
          </div>

          {/* Right Side: Request/Response Details */}
          <div className="min-w-0 flex-1 space-y-3 overflow-y-auto bg-[var(--app-canvas)] p-3 select-text custom-scrollbar">
            {selectedEntry ? (
              <>
                <div className="flex items-center justify-between pb-0.5">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 font-mono text-[9px] font-bold ${
                      selectedEntry.error
                        ? 'border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300'
                    }`}
                  >
                    {selectedEntry.error ? 'ERROR' : 'RESPONSE'} · {selectedEntry.status ?? '-'}
                  </span>
                  <span className="font-mono text-[9px] text-[var(--app-muted-fg)]">{selectedEntry.duration} ms</span>
                </div>

                <section>
                  <h3 className="mb-1.5 flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--app-primary)]">
                    <ChevronDown className="h-3 w-3" /> Request
                  </h3>
                  <pre className="max-h-52 overflow-auto rounded-xl border border-[var(--app-border)] bg-[var(--app-card)] p-3 font-mono text-[10px] leading-relaxed text-slate-700 shadow-sm custom-scrollbar dark:text-slate-300">
                    {formatPayload(selectedEntry.payload)}
                  </pre>
                </section>

                <section>
                  <h3
                    className={`mb-1.5 flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider ${
                      selectedEntry.error
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    <ChevronUp className="h-3 w-3" /> Response
                  </h3>
                  <pre className="max-h-64 overflow-auto rounded-xl border border-[var(--app-border)] bg-[var(--app-card)] p-3 font-mono text-[10px] leading-relaxed text-slate-700 shadow-sm custom-scrollbar dark:text-slate-300">
                    {responsePreview}
                  </pre>
                </section>
              </>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-[11px] text-[var(--app-muted-fg)]">
                <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[var(--app-card)] shadow-sm">
                  <Code2 className="h-4 w-4 text-[var(--app-primary)]" />
                </span>
                Pilih request untuk melihat detail.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Resizer Handle Bar */}
      <div
        className="group absolute inset-y-6 -left-1 z-20 w-2 cursor-col-resize rounded-full transition-colors"
        onMouseDown={() => {
          dragState.current.active = true;
          window.dispatchEvent(new CustomEvent('jadhuman:collapse-sidebar'));
        }}
        aria-label="Resize inspector"
        role="separator"
      >
        <div className="absolute inset-y-4 left-1/2 w-0.5 -translate-x-1/2 rounded-full bg-slate-300 transition-colors group-hover:bg-[var(--app-primary)] dark:bg-slate-700" />
      </div>

      {/* Copy Feedback Toast */}
      {copied && (
        <div className="absolute bottom-4 right-4 flex items-center gap-1.5 rounded-full bg-[var(--app-primary)] px-3.5 py-1.5 text-[10px] font-bold text-white shadow-xl animate-pop-in">
          <Check className="h-3.5 w-3.5" /> Tersalin ke clipboard
        </div>
      )}
    </aside>
  );
}
