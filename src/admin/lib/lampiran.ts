import { useEffect, useState } from 'react';
import { loadLampiran, resolveFotoUrl, resolveWebnewLampiranUrl } from '../../lib/lampiran';
import { loadWebNewSession } from '../../lib/webnewApi';
import { errorMessage } from './api';

/** Alamat yang dicoba berurutan: berkas web-new dan server foto absensi. */
export function attachmentSources(value: unknown, external = false): string[] {
  const text = String(value || '').trim();
  if (!text) return [];
  const sources = [resolveWebnewLampiranUrl(text), resolveFotoUrl(text)].filter(Boolean);
  return [...new Set(external ? sources.reverse() : sources)];
}

/** Foto profil kadang hanya berupa nama berkas tanpa folder. */
export const photoSources = (value: unknown) => {
  const text = String(value || '').trim();
  const bare = !!text && !text.includes('/') && text.length < 200;
  return [...attachmentSources(bare ? `/global/foto_profil/${text}` : text, bare || /^\/?global\//.test(text)), ...(bare ? attachmentSources(text, true) : [])];
};

export type LoadedFile = { url: string; kind: string; ext: string };

export async function fetchAttachment(sources: string[], signal: AbortSignal): Promise<LoadedFile> {
  let failure: unknown = new Error('Berkas tidak tersedia atau sudah dihapus');
  for (const source of sources) {
    try {
      const { blob, kind, ext } = await loadLampiran(source, loadWebNewSession()?.token, signal);
      return { url: URL.createObjectURL(blob), kind, ext };
    } catch (error) {
      if (signal.aborted) throw error;
      failure = error;
    }
  }
  throw failure;
}

/** Muat berkas lewat proxy (perlu token), lalu sajikan sebagai alamat sementara di browser. */
export function useAttachment(sources: string[]) {
  const key = sources.join('\n');
  const [state, setState] = useState<{ file: LoadedFile | null; loading: boolean; error: string }>({ file: null, loading: !!key, error: '' });
  useEffect(() => {
    setState({ file: null, loading: !!key, error: '' });
    if (!key) return;
    const controller = new AbortController();
    let url = '';
    fetchAttachment(key.split('\n'), controller.signal).then(file => {
      url = file.url;
      if (controller.signal.aborted) URL.revokeObjectURL(url);
      else setState({ file, loading: false, error: '' });
    }, error => { if (!controller.signal.aborted) setState({ file: null, loading: false, error: errorMessage(error) }); });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [key]);
  return state;
}

export const isPdfValue = (value: unknown, type?: unknown) => /pdf/i.test(String(type || '')) || /^data:application\/pdf|\.pdf(?:[?#]|$)|^JVBERi0/i.test(String(value || ''));
