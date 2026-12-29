import { stem } from "./files.ts";
import type { LinkIndex } from "./linkIndex.ts";
import { type Link, missingPath, type NoteList } from "./links.ts";

export type GraphNode = {
  /** The note's path. For a missing note, "?" and where it would be. */
  id: string;
  title: string;
  backlinks: number;
  links: number;
  missing?: { link: Link; from: string };
};
export type Graph = { nodes: GraphNode[]; links: { source: string; target: string }[] };

export function buildGraph(index: LinkIndex, notes: NoteList): Graph {
  const nodes = new Map<string, GraphNode>();
  for (const path of notes.paths) nodes.set(path, { id: path, title: stem(path), backlinks: 0, links: 0 });
  const links = new Map<string, Graph["links"][number]>();
  for (const source of notes.paths) {
    const targets = new Set<string>();
    for (const link of index.get(source)?.links ?? []) {
      let target = notes.resolve(link, source);
      if (!target) {
        const path = missingPath(link, source, "");
        if (!path) continue;
        target = "?" + path.toLowerCase();
        if (!nodes.has(target))
          nodes.set(target, { id: target, title: stem(path), backlinks: 0, links: 0, missing: { link, from: source } });
      }
      if (target !== source) targets.add(target);
    }
    nodes.get(source)!.links = targets.size;
    for (const target of targets) {
      nodes.get(target)!.backlinks++;
      links.set([source, target].sort().join("\n"), { source, target });
    }
  }
  return { nodes: [...nodes.values()], links: [...links.values()] };
}

type GraphFilter = { name: string; unlinked: boolean; missing: boolean };

export function filterGraph({ nodes, links }: Graph, { name, unlinked, missing }: GraphFilter): Graph {
  const keep = (list: GraphNode[]) => {
    const ids = new Set(list.map((n) => n.id));
    nodes = list;
    links = links.filter((l) => ids.has(l.source) && ids.has(l.target));
  };
  if (!missing) keep(nodes.filter((n) => !n.missing));
  if (!unlinked) {
    const linked = new Set(links.flatMap((l) => [l.source, l.target]));
    keep(nodes.filter((n) => linked.has(n.id)));
  }
  const words = name.trim().toLowerCase();
  if (words) keep(nodes.filter((n) => n.title.toLowerCase().includes(words)));
  return { nodes, links };
}
