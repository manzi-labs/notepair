import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { tags } from "@lezer/highlight";
import { basename, join, parent, stem } from "./files.ts";

export type Link = {
  wiki: boolean;
  target: string;
  heading: string;
  label?: string;
};
export type FoundLink = Link & {
  from: number;
  to: number;
  targetFrom: number;
  targetTo: number;
};

const WIKI = /^\[\[([^[\]|#\n]*?)(#[^[\]|\n]*?)?(?:\\?\|([^[\]\n]*))?\]\]/;

type Syntax = NonNullable<NonNullable<Parameters<typeof markdown>[0]>["extensions"]>;
export const wikiSyntax: Syntax = {
  defineNodes: [{ name: "WikiLink", style: tags.link }],
  parseInline: [
    {
      name: "WikiLink",
      before: "Link",
      parse(cx, next, pos) {
        if (next !== 91 || cx.char(pos + 1) !== 91) return -1;
        const match = WIKI.exec(cx.slice(pos, cx.end));
        if (!match || !(match[1].trim() || match[2])) return -1;
        return cx.addElement(cx.elt("WikiLink", pos, pos + match[0].length));
      },
    },
  ],
};
export const { parser: noteParser } = markdown({ base: markdownLanguage, extensions: wikiSyntax }).language;

export function parseWiki(text: string): Link | undefined {
  const match = WIKI.exec(text);
  if (!match) return;
  return {
    wiki: true,
    target: match[1].trim(),
    heading: match[2]?.slice(1).trim() ?? "",
    label: match[3]?.trim() || undefined,
  };
}
const decode = (text: string) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};
export function parseUrl(url: string): Link | undefined {
  const [target, ...heading] = url.replace(/^<|>$/g, "").split("#");
  if (/^([a-z][a-z\d+.-]*:|\/\/)/i.test(target) || !/\.md$/i.test(target)) return;
  return { wiki: false, target: decode(target), heading: decode(heading.join("#")) };
}

type Node = { name: string; from: number; to: number; getChild(name: string): Node | null };
export function linkAt(node: Node, read: (from: number, to: number) => string): FoundLink | undefined {
  const { from, to } = node;
  if (node.name === "WikiLink") {
    const text = read(from, to);
    const link = parseWiki(text);
    if (!link) return;
    const targetFrom = from + 2;
    return { ...link, from, to, targetFrom, targetTo: targetFrom + WIKI.exec(text)![1].length };
  }
  const url = node.name === "Link" ? node.getChild("URL") : null;
  if (!url) return;
  const address = read(url.from, url.to);
  const link = parseUrl(address);
  if (!link) return;
  const targetFrom = url.from + (address.startsWith("<") ? 1 : 0);
  const length = address.replace(/^<|>$/g, "").split("#")[0].length;
  return { ...link, from, to, targetFrom, targetTo: targetFrom + length };
}

export function findLinks(text: string): FoundLink[] {
  const links: FoundLink[] = [];
  if (!text.includes("[[") && !text.includes("](")) return links;
  noteParser.parse(text).iterate({
    enter: ({ node }) => {
      const link = linkAt(node, (from, to) => text.slice(from, to));
      if (link) links.push(link);
    },
  });
  return links;
}

const fold = (path: string) => path.normalize("NFC").toLowerCase();
const bare = (path: string) => path.replace(/\.md$/i, "");
const depth = (path: string) => path.split("/").length;

function walk(dir: string, target: string) {
  const parts = dir && !target.startsWith("/") ? dir.split("/") : [];
  for (const part of target.split("/")) {
    if (!part || part === ".") continue;
    if (part !== "..") parts.push(part);
    else if (parts.pop() === undefined) return;
  }
  return parts.join("/");
}

export class NoteList {
  readonly paths: readonly string[];
  private readonly byPath = new Map<string, string>();
  private readonly byName = new Map<string, string[]>();

  constructor(paths: readonly string[]) {
    this.paths = paths;
    for (const path of paths) {
      this.byPath.set(fold(path), path);
      const name = fold(stem(path));
      this.byName.set(name, [...(this.byName.get(name) ?? []), path]);
    }
    for (const same of this.byName.values())
      if (same.length > 1) same.sort((a, b) => depth(a) - depth(b) || a.localeCompare(b));
  }

  resolve(link: Link, from: string): string | undefined {
    if (!link.target) return from;
    if (!link.wiki) {
      const relative = walk(parent(from), link.target);
      if (relative === undefined) return;
      return this.byPath.get(fold(relative)) ?? this.byPath.get(fold(link.target));
    }
    const target = bare(link.target);
    if (target.startsWith("/")) return this.byPath.get(fold(target.slice(1) + ".md"));
    const same = this.byName.get(fold(basename(target))) ?? [];
    if (!target.includes("/")) return same.find((p) => parent(p) === parent(from)) ?? same[0];
    const exact = this.byPath.get(fold(target + ".md"));
    return exact ?? same.find((p) => fold(p).endsWith("/" + fold(target + ".md")));
  }

  nameFor(path: string, from: string): string | undefined {
    if (/[[\]#|]/.test(path)) return;
    const full = bare(path);
    const unique = this.byName.get(fold(stem(path)))?.length === 1;
    return [...(unique ? [stem(path)] : []), full, "/" + full].find(
      (target) => this.resolve({ wiki: true, target, heading: "" }, from) === path,
    );
  }
}

function urlFor(path: string, from: string) {
  const dir = parent(from) ? parent(from).split("/") : [];
  const parts = path.split("/");
  while (dir.length && parts.length > 1 && dir[0] === parts[0]) {
    dir.shift();
    parts.shift();
  }
  const url = [...dir.map(() => ".."), ...parts].join("/");
  return url.replace(/[%\s()<>#?\\]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0"));
}

export function writeLink(notes: NoteList, path: string, from: string, heading = "", label?: string) {
  const name = notes.nameFor(path, from);
  const hash = heading && "#" + heading;
  if (name) return `[[${name}${hash}${label ? "|" + label : ""}]]`;
  return `[${(label ?? stem(path)).replace(/[[\]\\]/g, "\\$&")}](${urlFor(path, from)}${hash.replace(/\s/g, "%20")})`;
}

export type Moved = { before: NoteList; after: NoteList; move: (path: string) => string };

/** Whether a rename made a link point somewhere else. `from` is its note's old path. */
export function isBroken(link: Link, from: string, { before, after, move }: Moved) {
  if (!link.target) return false;
  const old = before.resolve(link, from);
  return old !== undefined && after.resolve(link, move(from)) !== move(old);
}

export function rewriteLinks(text: string, from: string, moved: Moved) {
  let result = "";
  let end = 0;
  for (const link of findLinks(text)) {
    if (!isBroken(link, from, moved)) continue;
    const path = moved.move(moved.before.resolve(link, from)!);
    const here = moved.move(from);
    const name = link.wiki ? moved.after.nameFor(path, here) : urlFor(path, here);
    const [start, stop] = name ? [link.targetFrom, link.targetTo] : [link.from, link.to];
    result += text.slice(end, start) + (name ?? writeLink(moved.after, path, here, link.heading, link.label));
    end = stop;
  }
  return result + text.slice(end);
}

export function missingPath(link: Link, from: string, dir: string) {
  if (!link.wiki) return walk(parent(from), link.target);
  const target = bare(link.target) + ".md";
  return target.includes("/") ? walk("", target) : join(dir, target);
}
