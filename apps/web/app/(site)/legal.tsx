'use client';
// Shared frame for the long legal pages: a contents list that follows the section being read, and a hairline
// that fills as the page scrolls (CSS scroll timeline; absent where unsupported). Sections are plain <section id>
// elements in the page, so the anchors work before and without JavaScript.
import { useEffect, useState } from 'react';

export type TocItem = { id: string; label: string };

export function Toc({ items }: { items: TocItem[] }) {
  const [active, setActive] = useState(items[0]?.id);
  useEffect(() => {
    const seen = new Map<string, boolean>();
    const io = new IntersectionObserver(entries => {
      for (const e of entries) seen.set(e.target.id, e.isIntersecting);
      const first = items.find(i => seen.get(i.id));
      if (first) setActive(first.id);
    }, { rootMargin: '-12% 0px -62% 0px' });
    for (const i of items) { const el = document.getElementById(i.id); if (el) io.observe(el); }
    // the last short sections never reach the band above, so the bottom of the page selects the last one
    const end = () => { if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) setActive(items[items.length - 1]?.id); };
    addEventListener('scroll', end, { passive: true });
    return () => { io.disconnect(); removeEventListener('scroll', end); };
  }, [items]);
  return (
    <nav className="toc" aria-label="Mục lục">
      <p>Trên trang này</p>
      <ol>{items.map(i => <li key={i.id}><a href={`#${i.id}`} aria-current={active === i.id ? 'location' : undefined} onClick={() => setActive(i.id)}>{i.label}</a></li>)}</ol>
    </nav>
  );
}
