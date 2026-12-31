import { useLayoutEffect, type RefObject } from 'react';

/** Penyusutan minimal yang dianggap keyboard, bukan bilah alamat browser. */
const KEYBOARD_MIN_PX = 120;
/** Batas tunggu keyboard muncul setelah kolom disentuh. */
const KEYBOARD_WAIT_MS = 1000;
/** Layar lebih pendek dari ini memakai susunan paling ringkas. */
const COMPACT_MAX_PX = 720;

/**
 * Menjaga elemen tepat di area yang terlihat saat keyboard layar terbuka.
 * Tanpa ini browser menggeser layar sendiri, dengan jarak berbeda untuk tiap kolom.
 *
 * Memasang data-keyboard="compact" | "roomy" serta --vv-top dan --vv-height pada elemen.
 * Susunan ditentukan dari tinggi layar penuh agar tidak berubah selama keyboard bergerak.
 */
export function useKeyboardLayout(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current;
    const vv = window.visualViewport;
    if (!el || !vv) return;

    const touch = window.matchMedia('(pointer: coarse)');
    let fullWidth = 0;
    let fullHeight = 0;
    let waitUntil = 0;
    let timer: number | undefined;

    const update = () => {
      const width = document.documentElement.clientWidth;
      const height = vv.height * vv.scale;
      if (width !== fullWidth) { fullWidth = width; fullHeight = 0; }
      fullHeight = Math.max(fullHeight, document.documentElement.clientHeight, height);

      const shrunk = fullHeight - height > KEYBOARD_MIN_PX;
      if (!touch.matches || (!shrunk && Date.now() >= waitUntil)) {
        delete el.dataset.keyboard;
        return;
      }
      if (shrunk) waitUntil = 0;
      el.style.setProperty('--vv-top', `${vv.offsetTop}px`);
      el.style.setProperty('--vv-height', `${vv.height}px`);
      el.dataset.keyboard = fullHeight < COMPACT_MAX_PX ? 'compact' : 'roomy';
    };

    // Susun ulang saat fokus, sebelum keyboard muncul, supaya browser tidak perlu menggeser layar.
    const onFocusIn = (e: FocusEvent) => {
      if (!(e.target instanceof HTMLInputElement)) return;
      waitUntil = Date.now() + KEYBOARD_WAIT_MS;
      window.clearTimeout(timer);
      timer = window.setTimeout(update, KEYBOARD_WAIT_MS + 20);
      update();
    };

    update();
    el.addEventListener('focusin', onFocusIn);
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      window.clearTimeout(timer);
      el.removeEventListener('focusin', onFocusIn);
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, [ref]);
}
