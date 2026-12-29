import * as Y from "yjs";

export type HistoryKind = "created" | "edited" | "renamed" | "moved" | "deleted";
type HistoryEntry = {
  time: number;
  kind: HistoryKind;
  path: string;
  to?: string;
  folder?: boolean;
  note?: string;
  device: string;
  name: string;
};

const LIMIT = 2000;
const SESSION_MS = 30 * 60_000;
const KINDS: readonly unknown[] = ["created", "edited", "renamed", "moved", "deleted"];

export class History {
  readonly doc = new Y.Doc();
  private readonly list = this.doc.getArray<HistoryEntry>("entries");
  private readonly sessions = new Map<string, number>();
  unstored = false;
  version = 0;

  constructor() {
    this.doc.on("update", () => this.version++);
  }

  /** Oldest first. Entries come from other devices too, so skip any that make no sense. */
  entries() {
    return this.list
      .toArray()
      .filter(
        (e) =>
          typeof e?.time === "number" &&
          KINDS.includes(e.kind) &&
          typeof e.path === "string" &&
          typeof e.device === "string" &&
          typeof e.name === "string" &&
          (e.to === undefined || typeof e.to === "string"),
      )
      .sort((a, b) => a.time - b.time);
  }

  add(entry: Omit<HistoryEntry, "time">) {
    const time = Date.now();
    const { note, kind, device } = entry;
    if (note && (kind === "edited" || kind === "created")) {
      const last =
        this.sessions.get(note) ??
        this.entries()
          .filter((e) => e.note === note && e.device === device && /^(edited|created)$/.test(e.kind))
          .at(-1)?.time;
      const recent = last !== undefined && time - last < SESSION_MS;
      this.sessions.set(note, recent ? last : time);
      if (recent && kind === "edited") return;
    }
    this.doc.transact(() => {
      this.list.push([{ time, ...entry }]);
      const extra = this.list.length - LIMIT;
      if (extra <= 0) return;
      const all = this.list.toArray();
      const cutoff = all.map((e) => Number(e?.time) || 0).sort((a, b) => a - b)[extra - 1];
      for (let i = all.length - 1; i >= 0; i--) if ((Number(all[i]?.time) || 0) <= cutoff) this.list.delete(i);
    });
  }
}
