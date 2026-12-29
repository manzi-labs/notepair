import { gutter, GutterMarker } from "@codemirror/view";

class NumberMarker extends GutterMarker {
  constructor(readonly text: string) {
    super();
  }
  eq(other: NumberMarker) {
    return other.text === this.text;
  }
  toDOM() {
    return document.createTextNode(this.text);
  }
}

// The built-in lineNumbers() only redraws when the document changes, not when the cursor moves.
export const relativeLineNumbers = gutter({
  class: "cm-lineNumbers",
  lineMarker(view, line) {
    const { doc, selection } = view.state;
    const n = doc.lineAt(line.from).number;
    const current = doc.lineAt(selection.main.head).number;
    return new NumberMarker(String(n === current ? n : Math.abs(n - current)));
  },
  lineMarkerChange: (update) => update.selectionSet || update.docChanged,
  initialSpacer: (view) => new NumberMarker(String(view.state.doc.lines)),
  updateSpacer: (spacer, update) =>
    update.docChanged ? new NumberMarker(String(update.state.doc.lines)) : spacer,
});
