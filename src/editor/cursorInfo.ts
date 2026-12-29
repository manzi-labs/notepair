import type { EditorState } from "@codemirror/state";

export type CursorInfo = {
  totalLines: number;
  pos: number;
  line: number;
  col: number;
  selections: number;
  selectedChars: number;
  selectedLines: number;
};

export function cursorInfo(state: EditorState): CursorInfo {
  const { doc, selection } = state;
  const head = selection.main.head;
  const line = doc.lineAt(head);

  let selectedChars = 0;
  let selectedLines = 0;
  for (const range of selection.ranges) {
    if (range.empty) continue;
    selectedChars += range.to - range.from;
    selectedLines += doc.lineAt(range.to).number - doc.lineAt(range.from).number + 1;
  }

  return {
    totalLines: doc.lines,
    pos: head,
    line: line.number,
    col: head - line.from + 1,
    selections: selection.ranges.length,
    selectedChars,
    selectedLines,
  };
}
