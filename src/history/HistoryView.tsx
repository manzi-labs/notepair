import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { MagnifyingGlassIcon, XIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { stem } from "@/notes/files";
import { formatDate } from "@/notes/templates";
import { useHistory, useNotes } from "@/notes/useNotes";
import { SettingSelect } from "@/settings/controls";
import { deviceColor, useDevices } from "@/sync/devices";
import type { HistoryKind } from "@/sync/history";

const KINDS: Record<HistoryKind, string> = {
  created: "Created",
  edited: "Edited",
  renamed: "Renamed",
  moved: "Moved",
  deleted: "Deleted",
};
const PAGE = 200;

export function HistoryView({ mobile }: { mobile: boolean }) {
  const { history, settings, actions } = useNotes();
  const { id: own, name: ownName, devices } = useDevices();
  const entries = useHistory();
  const [name, setName] = useState("");
  const [device, setDevice] = useState("");
  const [kind, setKind] = useState<HistoryKind | "">("");
  const [limit, setLimit] = useState(PAGE);
  const root = useRef<HTMLElement>(null);
  useEffect(() => root.current?.focus(), []);

  const names = useMemo(() => {
    const known = new Map(entries.map((e) => [e.device, e.name || "Unknown device"]));
    for (const d of devices) if (known.has(d.id)) known.set(d.id, d.name);
    if (known.has(own)) known.set(own, ownName);
    return known;
  }, [entries, devices, own, ownName]);

  const note = history?.note;
  const words = name.trim().toLowerCase();
  const shown = entries.filter(
    (e) =>
      (!note || e.note === note) &&
      (!device || e.device === device) &&
      (!kind || e.kind === kind) &&
      (e.path + "\n" + (e.to ?? "")).toLowerCase().includes(words),
  );
  const days = new Map<string, typeof shown>();
  for (const entry of shown.slice(0, limit)) {
    const day = new Date(entry.time).toDateString();
    days.set(day, [...(days.get(day) ?? []), entry]);
  }
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const heading = (day: string) =>
    day === today.toDateString()
      ? "Today"
      : day === yesterday.toDateString()
        ? "Yesterday"
        : formatDate(new Date(day), settings.dateFormat);

  const close = () => actions.patch({ history: undefined });
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    e.preventDefault();
    if (name) setName("");
    else close();
  };
  const current = note && entries.find((e) => e.note === note);

  return (
    <section
      ref={root}
      tabIndex={-1}
      aria-label="History"
      onKeyDown={onKeyDown}
      className="absolute inset-0 z-20 flex flex-col bg-background outline-none"
    >
      <header className={mobile ? "flex h-11 shrink-0 items-center border-b px-1" : "flex h-10 shrink-0 items-center border-b px-2"}>
        <span className={mobile ? "w-9" : "w-7"} />
        <h1 className="min-w-0 flex-1 truncate text-center text-sm font-medium">
          {current ? `History of ${stem(current.current ?? current.to ?? current.path)}` : "History"}
        </h1>
        <Button variant="ghost" size={mobile ? "icon-lg" : "icon-sm"} aria-label="Close history" onClick={close}>
          <XIcon />
        </Button>
      </header>
      <div className="flex flex-wrap items-center gap-2 border-b p-2 text-xs">
        <div className="relative flex h-7 min-w-40 flex-1 items-center">
          <MagnifyingGlassIcon className="pointer-events-none absolute left-2 size-3.5 text-muted-foreground" />
          <input
            type="search"
            aria-label="Filter by name"
            placeholder="Filter by name…"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-full w-full border bg-background pr-2 pl-7 text-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50"
          />
        </div>
        <span id="history-device" className="sr-only">Device</span>
        <SettingSelect
          labelledBy="history-device"
          value={device}
          onValueChange={setDevice}
          options={[{ value: "", label: "All devices" }, ...[...names].map(([value, label]) => ({ value, label }))]}
        />
        <span id="history-kind" className="sr-only">Type</span>
        <SettingSelect
          labelledBy="history-kind"
          value={kind}
          onValueChange={setKind}
          options={[
            { value: "", label: "All changes" },
            ...(Object.keys(KINDS) as HistoryKind[]).map((value) => ({ value, label: KINDS[value] })),
          ]}
        />
        {note && (
          <Button variant="outline" size="sm" onClick={() => actions.patch({ history: {} })}>
            Show all notes
          </Button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!shown.length && (
          <p className="p-6 text-center text-sm text-muted-foreground">
            {entries.length ? "No matching changes." : "Nothing yet. Changes from now on are listed here."}
          </p>
        )}
        {[...days].map(([day, list]) => (
          <section key={day} className="mx-auto max-w-3xl py-2">
            <h2 className="px-3 py-1 text-xs font-medium text-muted-foreground">{heading(day)}</h2>
            <ul>
              {list.map((e, i) => (
                <li key={e.time + e.path + i}>
                  <button
                    type="button"
                    disabled={!e.current}
                    title={e.current && "Open " + e.current}
                    onClick={() => e.current && actions.open(e.current)}
                    className="flex w-full items-baseline gap-3 px-3 py-1.5 text-left text-sm enabled:hover:bg-muted"
                  >
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      {formatDate(new Date(e.time), settings.timeFormat)}
                    </span>
                    <span className="w-16 shrink-0 text-xs">{KINDS[e.kind]}</span>
                    <span className="min-w-0 flex-1 break-words">
                      {e.path.replace(/\.md$/i, "")}
                      {e.folder && "/"}
                      {e.to && ` → ${e.to.replace(/\.md$/i, "")}${e.folder ? "/" : ""}`}
                    </span>
                    <span className="flex max-w-[30%] shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: /^\w+$/.test(e.device) ? deviceColor(e.device) : "var(--muted-foreground)" }}
                      />
                      <span className="truncate">{names.get(e.device)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {shown.length > limit && (
          <div className="p-3 text-center">
            <Button variant="outline" size="sm" onClick={() => setLimit(limit + PAGE)}>
              Show more
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
