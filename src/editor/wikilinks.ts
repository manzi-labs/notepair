import type { CompletionContext, CompletionResult } from "@codemirror/autocomplete";
import { markdownLanguage } from "@codemirror/lang-markdown";
import { syntaxTree } from "@codemirror/language";
import { type EditorState, type Extension, type Range, StateEffect } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { parent, stem } from "@/notes/files";
import { type FoundLink, linkAt, writeLink } from "@/notes/links";
import { actions, noteList } from "@/notes/useNotes";
import { shownNote } from "./collab";

export const notesChanged = StateEffect.define<null>();

function linksIn(state: EditorState, from: number, to: number) {
  const links: FoundLink[] = [];
  syntaxTree(state).iterate({
    from,
    to,
    enter: ({ node }) => {
      const link = linkAt(node, (a, b) => state.sliceDoc(a, b));
      if (link) links.push(link);
    },
  });
  return links;
}

const known = Decoration.mark({ class: "note-link" });
const missing = Decoration.mark({ class: "note-link note-link-missing" });

function markLinks({ state, visibleRanges }: EditorView): DecorationSet {
  const path = shownNote(state)?.path ?? "";
  const notes = noteList();
  const marks: Range<Decoration>[] = [];
  for (const { from, to } of visibleRanges)
    for (const link of linksIn(state, from, to))
      marks.push((notes.resolve(link, path) ? known : missing).range(link.from, link.to));
  return Decoration.set(marks, true);
}

const linkMarks = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = markLinks(view);
    }
    update(u: ViewUpdate) {
      if (
        u.docChanged ||
        u.viewportChanged ||
        u.transactions.some((tr) => tr.effects.some((e) => e.is(notesChanged))) ||
        syntaxTree(u.startState) !== syntaxTree(u.state)
      )
        this.decorations = markLinks(u.view);
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

export function linkClicks(plain: boolean): Extension {
  return EditorView.domEventHandlers({
    mousedown(event, view) {
      if (event.button !== 0 || !(event.target as Element).closest?.(".note-link")) return false;
      const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
      const path = shownNote(view.state)?.path;
      if (pos === null || path === undefined) return false;
      const { doc, selection } = view.state;
      const line = doc.lineAt(pos);
      const editing = view.hasFocus && selection.ranges.some((r) => r.from <= line.to && r.to >= line.from);
      if (!(event.ctrlKey || event.metaKey || (plain && !editing))) return false;
      const link = linksIn(view.state, pos, pos)[0];
      if (!link) return false;
      event.preventDefault();
      actions.follow(link, path);
      return true;
    },
  });
}

function suggestNotes(context: CompletionContext): CompletionResult | null {
  const typed = context.matchBefore(/\[\[[^[\]|#\n]*/);
  const from = shownNote(context.state)?.path;
  if (!typed || from === undefined) return null;
  for (let node = syntaxTree(context.state).resolveInner(context.pos, -1); node.parent; node = node.parent)
    if (/Code/.test(node.name)) return null;
  const notes = noteList();
  return {
    from: typed.from + 2,
    validFor: /^[^[\]|#\n]*$/,
    options: notes.paths
      .filter((path) => path !== from)
      .map((path) => ({
        label: path.replace(/\.md$/i, ""),
        displayLabel: stem(path),
        detail: parent(path),
        apply: (view, _, start, end) => {
          const close = view.state.sliceDoc(end, end + 2) === "]]" ? 2 : 0;
          const insert = writeLink(notes, path, from);
          view.dispatch({
            changes: { from: start - 2, to: end + close, insert },
            selection: { anchor: start - 2 + insert.length },
            userEvent: "input.complete",
          });
        },
      })),
  };
}

export const wikilinks: Extension = [linkMarks, markdownLanguage.data.of({ autocomplete: suggestNotes })];

const plainText = (heading: string) => heading.replace(/[*_`~=[\]\\]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
export const sameHeading = (a: string, b: string) => plainText(a) === plainText(b);

export function scrollToHeading(view: EditorView, heading: string | number) {
  const { state } = view;
  let found = typeof heading === "number" ? Math.min(heading, state.doc.length) : -1;
  if (typeof heading === "string") syntaxTree(state).iterate({
    enter: ({ name, from, to }) => {
      if (found >= 0 || !/^(ATX|Setext)Heading/.test(name)) return;
      const text = state.sliceDoc(from, to).split("\n")[0].replace(/^#+\s*|\s+#+\s*$/g, "");
      if (sameHeading(text, heading)) found = from;
    },
  });
  if (found < 0) return;
  view.dispatch({
    selection: { anchor: found },
    effects: EditorView.scrollIntoView(found, { y: "start" }),
  });
}
