import { type KeyboardEvent, type ReactNode, type RefObject, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { basename, parent, stem } from "@/notes/files";
import { filters, type Hit, isEmpty, parseQuery, vaultAt, vaultName } from "@/notes/search";
import { searchVaults, useNotes } from "@/notes/useNotes";

type Item = { key: string; pick: () => void; content: ReactNode };

export function SearchBar({ inputRef }: { inputRef: RefObject<HTMLInputElement | null> }) {
  const { actions, vault, registry, entries } = useNotes();
  const [value, setValue] = useState("");
  const [cursor, setCursor] = useState(0);
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const [found, setFound] = useState<{ value: string; hits: Hit[]; done: boolean; error?: string }>();
  const id = useId();
  const list = useRef<HTMLDivElement>(null);

  const query = useMemo(() => parseQuery(value), [value]);
  const empty = isEmpty(query);
  useEffect(() => {
    if (!open || empty) return;
    const search = new AbortController();
    const timer = setTimeout(() => {
      searchVaults(query, search.signal, (hits, done) => setFound({ value, hits, done })).catch((error) => {
        if (!search.signal.aborted) setFound({ value, hits: [], done: true, error: String(error) });
      });
    }, 80);
    return () => {
      clearTimeout(timer);
      search.abort();
    };
  }, [open, empty, query, value, entries, vault?.id]);

  const nextCursor = useRef<number>(undefined);
  useLayoutEffect(() => {
    if (nextCursor.current === undefined) return;
    inputRef.current?.setSelectionRange(nextCursor.current, nextCursor.current);
    nextCursor.current = undefined;
  }, [value, inputRef]);
  const change = (text: string, at: number) => {
    nextCursor.current = at;
    setValue(text);
    setCursor(at);
    setHighlighted(0);
    setOpen(true);
    inputRef.current?.focus();
  };
  const addFilter = (name: string) => {
    const at = inputRef.current?.selectionStart ?? value.length;
    const [before, after] = [value.slice(0, at), value.slice(at)];
    const start = before + (/\S$/.test(before) ? " " : "") + name + ":";
    change(start + (/^\S/.test(after) ? " " : "") + after, start.length);
  };

  const typing = vaultAt(value, cursor);
  const vaults = [...registry.vaults.map((v) => ({ key: v.id, name: basename(v.path), hint: v.path })), { key: "all", name: "all", hint: "Every vault" }];
  const suggestions =
    typing && !vaults.some((v) => vaultName(v.name) === typing.typed)
      ? vaults.filter((v) => vaultName(v.name).includes(typing.typed))
      : [];

  let items: Item[];
  if (suggestions.length)
    items = suggestions.map(({ key, name, hint }) => ({
      key,
      pick: () => {
        const plain = name.replace(/"/g, "");
        const start = value.slice(0, typing!.from) + (/\s/.test(plain) ? `"${plain}"` : plain) + " ";
        change(start + value.slice(cursor).replace(/^"?\s*/, ""), start.length);
      },
      content: <Row label={name} hint={hint} />,
    }));
  else if (empty)
    items = filters.map(({ name, hint }) => ({
      key: name,
      pick: () => addFilter(name),
      content: <Row label={name + ":"} hint={hint} />,
    }));
  else
    items = (found?.hits ?? []).map(({ note, line }) => {
      const elsewhere = note.vault !== vault?.id && registry.vaults.find((v) => v.id === note.vault);
      const place = [elsewhere && basename(elsewhere.path), parent(note.path)].filter(Boolean).join(" · ");
      return {
        key: note.vault + "/" + note.path,
        pick: () => {
          setOpen(false);
          inputRef.current?.blur();
          actions.openFound(note.vault, note.path, line?.from);
        },
        content: (
          <span className="flex min-w-0 flex-col gap-0.5">
            <Row label={stem(note.path)} hint={place} />
            {line && (
              <span className="truncate text-muted-foreground">
                {line.before}
                <mark className="bg-transparent font-bold text-foreground">{line.match}</mark>
                {line.after}
              </span>
            )}
          </span>
        ),
      };
    });
  const showResults = !empty && !suggestions.length;
  const searching = showResults && (found?.value !== value || !found.done);
  const [arrowed, setArrowed] = useState(false);
  const current = (empty && !suggestions.length && !arrowed ? undefined : items[Math.min(highlighted, items.length - 1)]) as Item | undefined;
  useEffect(() => setArrowed(false), [value, open]);

  useEffect(() => {
    list.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" });
  }, [current?.key]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape") {
      if (open) setOpen(false);
      else inputRef.current?.blur();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      const step = e.key === "ArrowDown" ? 1 : -1;
      if (!open) setOpen(true);
      else if (items.length) {
        const from = current ? items.indexOf(current) : step > 0 ? -1 : 0;
        setHighlighted((from + step + items.length) % items.length);
        setArrowed(true);
      }
    } else if (e.key === "Enter") {
      if (open && current && (!showResults || found?.value === value)) current.pick();
    } else return;
    e.preventDefault();
  };

  return (
    <div
      role="search"
      className="relative flex h-7 w-full max-w-md items-center"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <MagnifyingGlassIcon className="pointer-events-none absolute left-2 size-3.5 text-muted-foreground" />
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-label="Search notes"
        aria-expanded={open}
        aria-controls={id}
        aria-autocomplete="list"
        aria-activedescendant={open && current ? id + current.key : undefined}
        autoComplete="off"
        spellCheck={false}
        placeholder="Search notes…"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setCursor(e.target.selectionStart ?? e.target.value.length);
          setHighlighted(0);
          setOpen(true);
        }}
        onSelect={(e) => setCursor(e.currentTarget.selectionStart ?? 0)}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className="h-full w-full border bg-background pr-2 pl-7 text-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50"
      />
      {open && (
        <div
          onMouseDown={(e) => e.preventDefault()}
          className="absolute inset-x-0 top-full z-50 mt-1 flex max-h-[min(28rem,70vh)] flex-col bg-popover text-xs text-popover-foreground shadow-md ring-1 ring-foreground/10"
        >
          <div ref={list} id={id} role="listbox" aria-label="Search" className="min-h-0 overflow-y-auto">
            {items.map((item) => (
              <div
                key={item.key}
                id={id + item.key}
                role="option"
                aria-selected={item === current}
                onClick={item.pick}
                className={cn("cursor-default px-2 py-2 hover:bg-accent/60", item === current && "bg-accent text-accent-foreground")}
              >
                {item.content}
              </div>
            ))}
          </div>
          {showResults && !items.length && (
            <p className={cn("p-3 text-center", found?.error && !searching ? "text-destructive" : "text-muted-foreground")}>
              {searching ? "Searching…" : (found?.error ?? "No notes found")}
            </p>
          )}
          {!empty && (
            <div className="flex shrink-0 flex-wrap gap-1 border-t p-1.5">
              {filters.map(({ name, hint }) => (
                <button
                  key={name}
                  type="button"
                  tabIndex={-1}
                  title={hint}
                  onClick={() => addFilter(name)}
                  className="border px-1.5 py-0.5 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                >
                  {name}:
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Row({ label, hint }: { label: string; hint: string }) {
  return (
    <span className="flex min-w-0 items-baseline gap-2">
      <span className="max-w-full shrink-0 truncate">{label}</span>
      <span className="min-w-0 truncate text-muted-foreground">{hint}</span>
    </span>
  );
}
