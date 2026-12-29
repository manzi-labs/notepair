import { parseWiki } from "@/notes/links";

export type Node = { type: string; value?: string; url?: string; children?: Node[]; data?: object; position?: { start: { offset?: number }; end: { offset?: number } } };

export function wikiRemark() {
  const visit = (node: Node) => {
    const from = node.position?.start.offset;
    if (node.type === "heading") node.data = { hProperties: { "data-from": from } };
    else if (/^(paragraph|listItem|tableRow)$/.test(node.type)) node.data = { ...node.data, hProperties: { "data-block": from } };
    if (!node.children || node.type === "link") return;
    node.children = node.children.flatMap((child) => {
      visit(child);
      if (child.type !== "text" || !child.value?.includes("[[")) return [child];
      const { start, end } = child.position ?? {};
      let at = start?.offset !== undefined && end?.offset === start.offset + child.value.length ? start.offset : undefined;
      return child.value.split(/(?<!!)(\[\[[^[\]\n]+\]\])/).flatMap((value, i): Node[] => {
        const position = at === undefined ? undefined : { start: { offset: at }, end: { offset: at + value.length } };
        if (at !== undefined) at += value.length;
        const link = i % 2 ? parseWiki(value) : undefined;
        if (!link) return value ? [{ type: "text", value, position }] : [];
        const text = link.label ?? value.slice(2, -2);
        return [
          { type: "link", url: "", children: [{ type: "text", value: text, position }], data: { hProperties: { "data-wiki": value } } },
        ];
      });
    });
  };
  return visit;
}
