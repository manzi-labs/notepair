import { EditorState, type Extension } from "@codemirror/state";
import { EditorView, highlightActiveLine, highlightActiveLineGutter, lineNumbers } from "@codemirror/view";
import { closeBrackets } from "@codemirror/autocomplete";
import { foldGutter, indentUnit } from "@codemirror/language";
import type { Settings } from "@/settings/settings";
import { relativeLineNumbers } from "./relativeLineNumbers";

// Module level: reconfiguring with the same objects keeps CodeMirror's plugins running.
const absoluteNumbers = lineNumbers();
const foldArrows = foldGutter();
const activeLine = [highlightActiveLine(), highlightActiveLineGutter()];
const autoPair = closeBrackets();
const spellcheckOn = EditorView.contentAttributes.of({ spellcheck: "true", autocorrect: "on" });

const indents = {
  "2": indentUnit.of("  "),
  "4": indentUnit.of("    "),
  tab: [indentUnit.of("\t"), EditorState.tabSize.of(4)],
};

export type EditorSettings = Pick<
  Settings,
  "lineNumbers" | "relativeLineNumbers" | "wrapLines" | "highlightActiveLine" | "autoPair" | "spellcheck" | "indent"
>;

export function settingsExtensions(s: EditorSettings): Extension {
  return [
    s.lineNumbers ? [s.relativeLineNumbers ? relativeLineNumbers : absoluteNumbers, foldArrows] : [],
    s.wrapLines ? EditorView.lineWrapping : [],
    s.highlightActiveLine ? activeLine : [],
    s.autoPair ? autoPair : [],
    s.spellcheck ? spellcheckOn : [],
    indents[s.indent],
  ];
}
