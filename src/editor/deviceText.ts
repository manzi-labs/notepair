import { type Extension, Prec, RangeSetBuilder, StateEffect } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { onAuthors, type Written, writtenBy } from "@/sync/authors";
import { deviceColor } from "@/sync/devices";
import { shownNote } from "./collab";

export const deviceStyle = (device: string) => `--device: ${deviceColor(device)}`;

const authorsChanged = StateEffect.define<null>();

const marks = new Map<string, Decoration>();
function markFor(device: string) {
  let mark = marks.get(device);
  if (!mark) {
    mark = Decoration.mark({ class: "device-text", attributes: { style: deviceStyle(device) } });
    marks.set(device, mark);
  }
  return mark;
}

export const deviceText: Extension = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    private written: Written[];
    private readonly stop?: () => void;
    private destroyed = false;

    constructor(view: EditorView) {
      this.written = this.read(view);
      this.decorations = this.draw(view);
      const note = shownNote(view.state);
      this.stop =
        note &&
        onAuthors(note.doc, () =>
          // Not now: this can happen in the middle of an update
          queueMicrotask(() => {
            if (!this.destroyed) view.dispatch({ effects: authorsChanged.of(null) });
          }),
        );
    }
    update(update: ViewUpdate) {
      const changed =
        update.docChanged || update.transactions.some((tr) => tr.effects.some((e) => e.is(authorsChanged)));
      if (changed) this.written = this.read(update.view);
      if (changed || update.viewportChanged) this.decorations = this.draw(update.view);
    }
    destroy() {
      this.destroyed = true;
      this.stop?.();
    }
    private read(view: EditorView) {
      const note = shownNote(view.state);
      return note ? writtenBy(note.doc) : [];
    }
    private draw(view: EditorView) {
      const builder = new RangeSetBuilder<Decoration>();
      const { length } = view.state.doc;
      for (const visible of view.visibleRanges)
        for (const { from, to, device } of this.written) {
          const [start, end] = [Math.max(from, visible.from), Math.min(to, visible.to, length)];
          if (start < end) builder.add(start, end, markFor(device));
        }
      return builder.finish();
    }
  },
  {
    // Drawn over the background of code. The plugin itself has to run after yCollab,
    // which passes typing on to the note, so only the drawing has this priority.
    provide: (plugin) =>
      Prec.highest(EditorView.decorations.of((view) => view.plugin(plugin)?.decorations ?? Decoration.none)),
  },
);
