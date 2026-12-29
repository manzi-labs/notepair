import * as Y from "yjs";
import { contentOf } from "./text.ts";

/** Each session's Yjs client ID, which stays with the text it wrote, and its device. */
const authorsOf = (doc: Y.Doc) => doc.getMap<string>("authors");

export function claim(doc: Y.Doc, device: string) {
  const authors = authorsOf(doc);
  const client = String(doc.clientID);
  if (device && !authors.has(client)) authors.set(client, device);
}

export type Written = { from: number; to: number; device: string };

export function writtenBy(doc: Y.Doc): Written[] {
  const authors = authorsOf(doc);
  const parts: Written[] = [];
  if (!authors.size) return parts;
  let at = 0;
  for (let item = contentOf(doc)._start; item; item = item.right) {
    if (item.deleted || !item.countable) continue;
    const from = at;
    at += item.length;
    const device = authors.get(String(item.id.client));
    // Other devices send this, and it ends up in CSS
    if (typeof device !== "string" || !/^\w+$/.test(device)) continue;
    const last = parts.at(-1);
    if (last?.to === from && last.device === device) last.to = at;
    else parts.push({ from, to: at, device });
  }
  return parts;
}

/** Text can arrive before the entry that says who wrote it. */
export function onAuthors(doc: Y.Doc, notify: () => void) {
  const authors = authorsOf(doc);
  authors.observe(notify);
  return () => authors.unobserve(notify);
}
export const authorCount = (doc: Y.Doc) => authorsOf(doc).size;
