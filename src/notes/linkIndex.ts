import { type FoundLink, findLinks, isBroken, type Link, type Moved, type NoteList } from "./links.ts";

type IndexedLink = Link & { line: string };
type IndexedNote = { modified: number; links: IndexedLink[] };
export type LinkIndex = ReadonlyMap<string, IndexedNote>;

const CONTEXT = 80;

function lineAround(text: string, { from, to }: FoundLink) {
  const start = text.lastIndexOf("\n", from - 1) + 1;
  const next = text.indexOf("\n", to);
  const end = next < 0 ? text.length : next;
  const [first, last] = [Math.max(start, from - CONTEXT), Math.min(end, to + CONTEXT)];
  return (first > start ? "…" : "") + text.slice(first, last).trim() + (last < end ? "…" : "");
}
export function indexNote(text: string): IndexedLink[] {
  return findLinks(text).map((link) => {
    const { wiki, target, heading, label } = link;
    return { wiki, target, heading, label, line: lineAround(text, link) };
  });
}

export type Backlink = { path: string; lines: string[] };
export function backlinks(index: LinkIndex, notes: NoteList, path: string): Backlink[] {
  const found: Backlink[] = [];
  for (const from of notes.paths) {
    if (from === path) continue;
    const links = index.get(from)?.links.filter((link) => notes.resolve(link, from) === path);
    if (links?.length) found.push({ path: from, lines: [...new Set(links.map((l) => l.line))] });
  }
  return found.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true, sensitivity: "base" }));
}

export function brokenLinks(index: LinkIndex, moved: Moved) {
  const broken = new Map<string, number>();
  for (const from of moved.before.paths) {
    const count = index.get(moved.move(from))?.links.filter((link) => isBroken(link, from, moved)).length;
    if (count) broken.set(from, count);
  }
  return broken;
}
