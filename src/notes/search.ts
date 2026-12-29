import { stem } from "./files.ts";
import { findHeadings } from "./outline.ts";

export const filters = [
  { name: "intext", hint: "Words inside the note" },
  { name: "title", hint: "Words in the note's name" },
  { name: "heading", hint: "Words in a heading" },
  { name: "path", hint: "Words in the folder or file path" },
  { name: "vault", hint: "Search another vault, or all of them" },
] as const;
type Filter = (typeof filters)[number]["name"];

export type Query = Record<Filter | "any", string[]>;

const names = filters.map((f) => f.name).join("|");
const TOKEN = new RegExp(`(?:${names}):(?=\\s|$)|(?:(${names}):)?(?:"([^"]*)"?|(\\S+))`, "gi");

export function parseQuery(input: string): Query {
  const query: Query = { any: [], intext: [], title: [], heading: [], path: [], vault: [] };
  for (const [, filter, quoted, word] of input.matchAll(TOKEN)) {
    const value = (quoted ?? word ?? "").trim().toLowerCase();
    if (value) query[(filter?.toLowerCase() as Filter) ?? "any"].push(value);
  }
  return query;
}
export const isEmpty = (query: Query) => Object.values(query).every((words) => !words.length);
export const needsText = ({ any, intext, heading }: Query) => any.length + intext.length + heading.length > 0;

export function vaultAt(input: string, cursor: number) {
  const match = /(?:^|\s)vault:("[^"]*|[^\s"]*)$/i.exec(input.slice(0, cursor));
  if (!match) return;
  return { from: cursor - match[1].length, typed: vaultName(match[1]) };
}
export const vaultName = (name: string) => name.replace(/"/g, "").trim().toLowerCase();

export type SearchNote = {
  vault: string;
  path: string;
  modified: number;
  text?: string;
  lower?: string;
  headings?: { from: number; text: string }[];
};
export type Hit = {
  note: SearchNote;
  line?: { before: string; match: string; after: string; from: number };
};

function lineAt(text: string, from: number, length: number): Hit["line"] {
  const start = text.lastIndexOf("\n", from - 1) + 1;
  const next = text.indexOf("\n", from + length);
  const before = text.slice(start, from).trimStart();
  return {
    before: before.length > 32 ? "…" + before.slice(-30) : before,
    match: text.slice(from, from + length),
    after: text.slice(from + length, next < 0 ? undefined : next).slice(0, 120),
    from,
  };
}

function findIn(note: SearchNote, query: Query): (Hit & { named: boolean }) | undefined {
  const path = note.path.replace(/\.md$/i, "").toLowerCase();
  const title = stem(note.path).toLowerCase();
  if (!query.title.every((w) => title.includes(w)) || !query.path.every((w) => path.includes(w))) return;
  const text = needsText(query) ? (note.lower ??= note.text?.toLowerCase() ?? undefined) : undefined;
  const inside = [...query.intext, ...query.any.filter((w) => !path.includes(w))];
  if (!inside.every((w) => text?.includes(w))) return;

  let line: Hit["line"];
  if (query.heading.length) {
    if (note.text === undefined) return;
    note.headings ??= findHeadings(note.text).map((h) => ({ from: h.from, text: h.text }));
    const found = query.heading.map((w) => note.headings!.find((h) => h.text.toLowerCase().includes(w)));
    if (!found.every((h) => h)) return;
    const { from, text: heading } = found[0]!;
    const at = heading.toLowerCase().indexOf(query.heading[0]);
    line = { ...lineAt(heading, at, query.heading[0].length)!, from };
  }
  if (inside.length) line = lineAt(note.text!, text!.indexOf(inside[0]), inside[0].length);
  const words = [...query.any, ...query.title];
  return { note, line, named: words.length > 0 && words.every((w) => title.includes(w)) };
}

export function search(notes: SearchNote[], query: Query, limit: number): Hit[] {
  return notes
    .flatMap((note) => findIn(note, query) ?? [])
    .sort((a, b) => Number(b.named) - Number(a.named) || b.note.modified - a.note.modified)
    .slice(0, limit)
    .map(({ note, line }) => ({ note, line }));
}
