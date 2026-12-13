import { useEffect, useState } from "react";
import type { TocItem } from "../content";

function TocList({ items, activeId }: { items: TocItem[]; activeId?: string }) {
  return (
    <ul className="toc__list">
      {items.map((item) => (
        <li key={item.id} className={`toc__level-${item.level}`}>
          <a href={`#${item.id}`} className={item.id === activeId ? "is-active" : undefined}>
            {item.text}
          </a>
        </li>
      ))}
    </ul>
  );
}

export function Toc({ items }: { items: TocItem[] }) {
  const [activeId, setActiveId] = useState<string | undefined>(items[0]?.id);

  useEffect(() => {
    const headings = items
      .map((item) => document.getElementById(item.id))
      .filter((heading): heading is HTMLElement => Boolean(heading));
    if (headings.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible?.target.id) setActiveId(visible.target.id);
      },
      { rootMargin: "-72px 0px -70% 0px", threshold: 0 },
    );

    headings.forEach((heading) => observer.observe(heading));
    return () => observer.disconnect();
  }, [items]);

  if (items.length === 0) return null;

  return (
    <>
      <details className="toc-mobile">
        <summary>목차</summary>
        <TocList items={items} activeId={activeId} />
      </details>
      <aside className="toc" aria-label="목차">
        <div className="toc__title">On this page</div>
        <TocList items={items} activeId={activeId} />
      </aside>
    </>
  );
}
