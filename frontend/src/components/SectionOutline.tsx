import { useEffect, useMemo, useState, type ReactNode } from "react";

export type SectionOutlineItem = {
  readonly id: string;
  readonly label: string;
};

function sectionElement(id: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-doc-section="${id}"]`);
}

function revealSection(id: string) {
  const element = sectionElement(id);
  if (!element) return;
  if (element instanceof HTMLDetailsElement) {
    element.open = true;
  }
  const reducedMotion =
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  element.scrollIntoView({
    behavior: reducedMotion ? "auto" : "smooth",
    block: "start",
  });
}

function SectionOutline({
  items,
}: {
  readonly items: readonly SectionOutlineItem[];
}) {
  const [activeId, setActiveId] = useState(items[0]?.id ?? "");
  const [visibleIds, setVisibleIds] = useState<readonly string[]>([]);
  useEffect(() => {
    function refreshVisibility() {
      setVisibleIds(
        items
          .filter(({ id }) => sectionElement(id) !== null)
          .map(({ id }) => id),
      );
    }
    refreshVisibility();
    const observer = new MutationObserver(refreshVisibility);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [items]);

  useEffect(() => {
    let scheduled = false;
    function updateActive() {
      scheduled = false;
      const visibleElements = items
        .map(({ id }) => ({ id, element: sectionElement(id) }))
        .filter(
          (
            item,
          ): item is {
            readonly id: string;
            readonly element: HTMLElement;
          } => item.element !== null,
        )
        .sort(
          (left, right) =>
            left.element.getBoundingClientRect().top -
            right.element.getBoundingClientRect().top,
        );
      if (visibleElements.length === 0) return;

      const atPageBottom =
        window.scrollY + window.innerHeight >=
        document.documentElement.scrollHeight - 2;
      if (atPageBottom) {
        setActiveId(visibleElements.at(-1)!.id);
        return;
      }

      const threshold = 112;
      const passed = visibleElements.filter(
        ({ element }) => element.getBoundingClientRect().top <= threshold,
      );
      const next =
        passed.at(-1) ??
        visibleElements.find(
          ({ element }) => element.getBoundingClientRect().bottom > 0,
        ) ??
        visibleElements[0];
      if (next) setActiveId(next.id);
    }
    function scheduleUpdate() {
      if (scheduled) return;
      scheduled = true;
      window.requestAnimationFrame(updateActive);
    }
    updateActive();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    return () => {
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, [items]);

  const visibleItems = useMemo(
    () => items.filter(({ id }) => visibleIds.includes(id)),
    [items, visibleIds],
  );
  if (visibleItems.length === 0) return null;

  return (
    <nav aria-label="On this page" className="text-sm">
      <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
        On this page
      </p>
      <ol className="space-y-1 border-l border-slate-800">
        {visibleItems.map(({ id, label }) => {
          const active = id === activeId;
          return (
            <li key={id}>
              <button
                type="button"
                aria-current={active ? "location" : undefined}
                onClick={() => revealSection(id)}
                className={`w-full border-l-2 py-1.5 pl-3 text-left transition-colors ${
                  active
                    ? "border-emerald-400 text-emerald-300"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                {label}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function PageWithOutline({
  items,
  children,
}: {
  readonly items: readonly SectionOutlineItem[];
  readonly children: ReactNode;
}) {
  return (
    <div className="min-[1280px]:grid min-[1280px]:grid-cols-[minmax(0,1fr)_13rem] min-[1280px]:items-start min-[1280px]:gap-8">
      <div className="min-w-0">{children}</div>
      <aside className="sticky top-28 hidden min-[1280px]:block">
        <SectionOutline items={items} />
      </aside>
    </div>
  );
}
