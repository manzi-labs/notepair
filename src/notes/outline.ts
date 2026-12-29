import { noteParser, parseWiki } from "./links.ts";

export type Heading = {
  depth: number;
  level: number;
  text: string;
  from: number;
};

const HIDDEN = /^(HeaderMark|EmphasisMark|CodeMark|LinkMark|StrikethroughMark|URL|LinkTitle|HTMLTag)$/;

export function findHeadings(text: string): Heading[] {
  const headings: Heading[] = [];
  const parents: number[] = [];
  noteParser.parse(text).iterate({
    enter: ({ name, from, to, node }) => {
      const level = Number(/^(?:ATX|Setext)Heading(\d)$/.exec(name)?.[1]);
      if (!level) return;
      let shown = "";
      let end = from;
      node.cursor().iterate((part) => {
        const wiki = part.name === "WikiLink" ? parseWiki(text.slice(part.from, part.to)) : undefined;
        if (!wiki && part.name !== "Escape" && !HIDDEN.test(part.name)) return;
        shown += text.slice(end, part.from);
        if (wiki) shown += wiki.label ?? (wiki.target || wiki.heading);
        if (part.name === "Escape") shown += text.slice(part.from + 1, part.to);
        end = part.to;
        return false;
      });
      shown += text.slice(end, to);
      while (parents.length && parents[parents.length - 1] >= level) parents.pop();
      headings.push({ depth: parents.length, level, text: shown.replace(/\s+/g, " ").trim(), from });
      parents.push(level);
      return false;
    },
  });
  return headings;
}
