'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

/** The current #hash. usePathname ignores it, and Next's client navigation does not fire hashchange, so re-read on every path change too. */
export function useHash(): string {
  const path = usePathname();
  const [hash, setHash] = useState('');
  useEffect(() => {
    const read = () => setHash(location.hash);
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, [path]);
  return hash;
}

/** Sections that render after data loads miss the browser's own jump to #id; scroll once they exist. */
export function useScrollToHash(ready: boolean) {
  const hash = useHash();
  useEffect(() => {
    if (!ready || hash.length < 2) return;
    let id = hash.slice(1);
    try { id = decodeURIComponent(id); } catch { /* malformed escape: use it as typed */ }
    const el = document.getElementById(id);
    if (!el) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }, [ready, hash]);
}
