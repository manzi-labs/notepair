import type { EditorState, Extension, Range } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
} from "@codemirror/view";
import {
  HighlightStyle,
  syntaxHighlighting,
  syntaxTree,
} from "@codemirror/language";
import { tags } from "@lezer/highlight";

class CheckboxWidget extends WidgetType {
  constructor(readonly checked: boolean) {
    super();
  }
  eq(other: CheckboxWidget) {
    return other.checked === this.checked;
  }
  toDOM(view: EditorView) {
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = this.checked;
    box.className = "cm-lp-task";
    box.addEventListener("mousedown", (e) => {
      e.preventDefault();
      const pos = view.posAtDOM(box);
      view.dispatch({
        changes: {
          from: pos + 1,
          to: pos + 2,
          insert: this.checked ? " " : "x",
        },
      });
    });
    return box;
  }
}

class BulletWidget extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const dot = document.createElement("span");
    dot.className = "cm-lp-bullet";
    dot.textContent = "•";
    return dot;
  }
}

const hide = Decoration.replace({});
const quoteLine = Decoration.line({ class: "cm-lp-quote" });

function activeLines(state: EditorState): Set<number> {
  const lines = new Set<number>();
  for (const r of state.selection.ranges) {
    const first = state.doc.lineAt(r.from).number;
    const last = state.doc.lineAt(r.to).number;
    for (let n = first; n <= last; n++) lines.add(n);
  }
  return lines;
}

function buildDecorations(view: EditorView): DecorationSet {
  const { state } = view;
  const active = view.hasFocus ? activeLines(state) : new Set<number>();
  const onActiveLine = (pos: number) =>
    active.has(state.doc.lineAt(pos).number);
  const withSpace = (to: number) =>
    state.sliceDoc(to, to + 1) === " " ? to + 1 : to;

  const decos: Range<Decoration>[] = [];

  for (const { from, to } of view.visibleRanges) {
    syntaxTree(state).iterate({
      from,
      to,
      enter: (node) => {
        if (node.name === "Blockquote") {
          for (let pos = node.from; pos <= node.to;) {
            const line = state.doc.lineAt(pos);
            decos.push(quoteLine.range(line.from));
            pos = line.to + 1;
          }
          return;
        }

        if (onActiveLine(node.from)) return;

        const parent = node.node.parent?.name;
        switch (node.name) {
          case "HeaderMark":
          case "QuoteMark":
            decos.push(hide.range(node.from, withSpace(node.to)));
            break;
          case "EmphasisMark":
          case "StrikethroughMark":
            decos.push(hide.range(node.from, node.to));
            break;
          case "CodeMark":
            if (parent === "InlineCode")
              decos.push(hide.range(node.from, node.to));
            break;
          case "WikiLink": {
            const text = state.sliceDoc(node.from, node.to);
            const bar = text.indexOf("|");
            const start = bar < 0 || bar === text.length - 3 ? 2 : bar + 1;
            decos.push(hide.range(node.from, node.from + start), hide.range(node.to - 2, node.to));
            break;
          }
          case "LinkMark":
          case "URL":
          case "LinkTitle":
            if (parent === "Link") decos.push(hide.range(node.from, node.to));
            break;
          case "TaskMarker": {
            const checked =
              state.sliceDoc(node.from + 1, node.from + 2).toLowerCase() ===
              "x";
            decos.push(
              Decoration.replace({ widget: new CheckboxWidget(checked) }).range(
                node.from,
                node.to,
              ),
            );
            break;
          }
          case "ListMark": {
            const item = node.node.parent;
            if (item?.getChild("Task")) {
              decos.push(hide.range(node.from, withSpace(node.to)));
            } else if (item?.parent?.name === "BulletList") {
              decos.push(
                Decoration.replace({ widget: new BulletWidget() }).range(
                  node.from,
                  node.to,
                ),
              );
            }
            break;
          }
        }
      },
    });
  }

  return Decoration.set(decos, true);
}

const livePreviewPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = buildDecorations(view);
    }
    update(u: ViewUpdate) {
      if (
        u.docChanged ||
        u.viewportChanged ||
        u.selectionSet ||
        u.focusChanged ||
        syntaxTree(u.startState) !== syntaxTree(u.state)
      ) {
        this.decorations = buildDecorations(u.view);
      }
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

const ownSpecs = [
  { tag: tags.heading1, fontSize: "1.8em", fontWeight: "700" },
  { tag: tags.heading2, fontSize: "1.5em", fontWeight: "700" },
  { tag: tags.heading3, fontSize: "1.3em", fontWeight: "700" },
  { tag: tags.heading4, fontSize: "1.15em", fontWeight: "700" },
  { tag: tags.heading5, fontSize: "1.05em", fontWeight: "700" },
  { tag: tags.heading6, fontWeight: "700" },
  {
    tag: tags.monospace,
    backgroundColor: "var(--editor-code-bg, var(--muted))",
    borderRadius: "3px",
  },
];

const livePreviewStyle = syntaxHighlighting(HighlightStyle.define(ownSpecs));

const livePreviewTheme = EditorView.baseTheme({
  ".cm-lp-quote": {
    borderLeft: "3px solid var(--editor-border, var(--border))",
    paddingLeft: "0.75em !important",
  },
  ".cm-lp-task": { margin: "0 0.4em 0 0", verticalAlign: "middle" },
  ".cm-lp-bullet": { color: "var(--editor-muted, var(--muted-foreground))" },
});

export const livePreview: Extension = [
  livePreviewPlugin,
  livePreviewStyle,
  livePreviewTheme,
];
