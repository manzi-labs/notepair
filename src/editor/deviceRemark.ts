import type { Written } from "@/sync/authors";
import { deviceStyle } from "./deviceText";
import type { Node } from "./wikiRemark";

export function deviceRemark(written: Written[]) {
  const split = (node: Node): Node[] => {
    const value = node.value ?? "";
    const from = node.position?.start.offset;
    const to = node.position?.end.offset;
    if (from === undefined || to === undefined) return [node];
    const parts = written.filter((w) => w.from < to && w.to > from);
    if (!parts.length) return [node];
    const colored = (text: string, device: string): Node => ({
      type: "emphasis",
      data: { hName: "span", hProperties: { className: "device-text", style: deviceStyle(device) } },
      children: [{ type: "text", value: text }],
    });
    // Escapes and link labels don't line up with the Markdown, so they're one piece
    if (value.length !== to - from) {
      const size = (w: Written) => Math.min(w.to, to) - Math.max(w.from, from);
      return [colored(value, parts.reduce((most, w) => (size(w) > size(most) ? w : most)).device)];
    }
    const nodes: Node[] = [];
    let at = from;
    for (const w of parts) {
      const [start, end] = [Math.max(w.from, from), Math.min(w.to, to)];
      if (start > at) nodes.push({ type: "text", value: value.slice(at - from, start - from) });
      nodes.push(colored(value.slice(start - from, end - from), w.device));
      at = end;
    }
    if (at < to) nodes.push({ type: "text", value: value.slice(at - from) });
    return nodes;
  };
  const visit = (node: Node) => {
    node.children = node.children?.flatMap((child) => {
      if (child.type === "text") return split(child);
      visit(child);
      return [child];
    });
  };
  return () => visit;
}
