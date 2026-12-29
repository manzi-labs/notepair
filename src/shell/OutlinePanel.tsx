import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { CaretRightIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { findHeadings } from "@/notes/outline";
import { useNotes } from "@/notes/useNotes";

export function OutlinePanel({ position, onJump }: { position: number; onJump: () => void }) {
  const { active, actions } = useNotes();
  const doc = useDeferredValue(active?.doc ?? "");
  const noteId = active?.id;
  const headings = useMemo(() => {
    const seen = new Map<string, number>();
    return findHeadings(doc).map((heading, i, all) => {
      const name = `${noteId} ${heading.level} ${heading.text}`;
      const count = seen.get(name) ?? 0;
      seen.set(name, count + 1);
      return { ...heading, key: `${name} ${count}`, parent: all[i + 1]?.depth > heading.depth };
    });
  }, [doc, noteId]);
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());

  let hidden = Infinity;
  const visible = headings.filter(({ depth, key }) => {
    if (depth > hidden) return false;
    hidden = folded.has(key) ? depth : Infinity;
    return true;
  });
  const current = visible.filter((h) => h.from <= position).pop()?.key;

  // Keep the current section in view. Not scrollIntoView, which would also scroll a closed panel.
  const currentRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    const row = currentRef.current;
    const list = row?.closest<HTMLElement>("[data-scroll]");
    if (!row || !list) return;
    const [r, l] = [row.getBoundingClientRect(), list.getBoundingClientRect()];
    if (r.top < l.top) list.scrollTop -= l.top - r.top;
    else if (r.bottom > l.bottom) list.scrollTop += r.bottom - l.bottom;
  }, [current]);

  if (!headings.length)
    return <p className="px-3 py-2 text-xs text-muted-foreground">{active ? "No headings yet." : "No open note."}</p>;
  return (
    <ul className="py-1">
      {visible.map(({ key, text, depth, from, parent }) => (
        <li
          key={key}
          ref={key === current ? currentRef : undefined}
          style={{ paddingLeft: `${0.25 + depth * 0.75}rem` }}
          className={cn("flex items-center hover:bg-muted", key === current && "bg-muted")}
        >
          <button
            type="button"
            aria-label={`Fold ${text}`}
            aria-expanded={!folded.has(key)}
            disabled={!parent}
            onClick={() => {
              const next = new Set(folded);
              if (!next.delete(key)) next.add(key);
              setFolded(next);
            }}
            className="grid size-5 shrink-0 place-items-center text-muted-foreground disabled:invisible max-md:size-8"
          >
            <CaretRightIcon className={cn("size-3", !folded.has(key) && "rotate-90")} />
          </button>
          <button
            type="button"
            title={text}
            aria-current={key === current ? "location" : undefined}
            onClick={() => {
              actions.jump(from);
              onJump();
            }}
            className={cn(
              "min-w-0 flex-1 truncate py-1 pr-3 text-left text-xs max-md:py-2",
              key !== current && "text-muted-foreground",
            )}
          >
            {text || "Untitled"}
          </button>
        </li>
      ))}
    </ul>
  );
}
