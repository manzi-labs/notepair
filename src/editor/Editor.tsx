import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  Compartment,
  EditorState,
  Prec,
  type StateEffect,
} from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { languages } from "@codemirror/language-data";
import { cn } from "@/lib/utils";
import { useSettings } from "@/settings/settings";
import { formatKeymap } from "./commands";
import { type EditorSettings, settingsExtensions } from "./editorSettings";
import { notepairSetup } from "./setup";
import { vimExtension } from "./vimMode";
import type { LiveNote } from "@/sync/liveNote";
import { anchorSelection, collab } from "./collab";
import { type CursorInfo, cursorInfo } from "./cursorInfo";
import { notepairTheme } from "./theme";
import { type EditMode, modeExtensions } from "./viewMode";
import { notesChanged, wikilinks } from "./wikilinks";
import { wikiSyntax } from "@/notes/links";
import { actions, noteList, preview } from "@/notes/useNotes";

const modeCompartment = new Compartment();
const settingsCompartment = new Compartment();
const vimCompartment = new Compartment();

const templateKey = {
  key: "Alt-t",
  run: () => {
    if (!preview) actions.patch({ dialog: "template" });
    return true;
  },
};

type Parked = {
  state: EditorState;
  scroll: StateEffect<unknown>;
  live?: LiveNote;
  selection?: ReturnType<typeof anchorSelection>;
};

type EditorProps = {
  noteId: string | null;
  live?: LiveNote;
  editMode: EditMode;
  hidden: boolean;
  autoFocus: boolean;
  onReady: (view: EditorView | null) => void;
  onFocusChange: (focused: boolean) => void;
  onCursorChange: (cursor: CursorInfo) => void;
};

export function Editor({
  noteId,
  live,
  editMode,
  hidden,
  autoFocus,
  onReady,
  onFocusChange,
  onCursorChange,
}: EditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const parked = useRef(new Map<string, Parked>());
  const s = useSettings();
  const editorSettings = useMemo<EditorSettings>(
    () => ({
      lineNumbers: s.lineNumbers,
      relativeLineNumbers: s.relativeLineNumbers,
      wrapLines: s.wrapLines,
      highlightActiveLine: s.highlightActiveLine,
      autoPair: s.autoPair,
      spellcheck: s.spellcheck,
      indent: s.indent,
    }),
    [s.lineNumbers, s.relativeLineNumbers, s.wrapLines, s.highlightActiveLine, s.autoPair, s.spellcheck, s.indent],
  );
  const vimOn = s.vim;
  const byDevice = editMode === "live" ? s.markLive : s.markSource;
  const shownId = useRef<string | null>(null);
  const shownLive = useRef<LiveNote | undefined>(undefined);

  const callbacks = useRef({ onFocusChange, onCursorChange });
  useLayoutEffect(() => {
    callbacks.current = { onFocusChange, onCursorChange };
  });

  const createNodeState = (live?: LiveNote, selection?: { anchor: number; head: number }) =>
    EditorState.create({
      doc: live?.value ?? "",
      selection,
      extensions: [
        // First, so Vim sees keys before every other keymap
        vimCompartment.of(vimOn ? vimExtension : []),
        Prec.high(keymap.of([...formatKeymap, templateKey])),
        live ? collab(live) : [],
        notepairSetup,
        notepairTheme,
        markdown({ base: markdownLanguage, codeLanguages: languages, extensions: wikiSyntax }),
        wikilinks,
        modeCompartment.of(modeExtensions(editMode, byDevice)),
        settingsCompartment.of(settingsExtensions(editorSettings)),
        EditorView.updateListener.of((update) => {
          if (update.focusChanged)
            callbacks.current.onFocusChange(update.view.hasFocus);
          if (update.selectionSet || update.docChanged) {
            callbacks.current.onCursorChange(cursorInfo(update.state));
          }
        }),
      ],
    });

  useEffect(() => {
    const view = new EditorView({
      parent: hostRef.current!,
      state: createNodeState(live),
    });
    shownId.current = noteId;
    shownLive.current = live;
    viewRef.current = view;
    callbacks.current.onCursorChange(cursorInfo(view.state));
    onReady(view);
    return () => {
      viewRef.current = null;
      onReady(null);
      view.destroy();
    };
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || noteId === null || noteId === shownId.current) return;

    if (shownId.current !== null) {
      parked.current.set(shownId.current, {
        state: view.state,
        scroll: view.scrollSnapshot(),
        live: shownLive.current,
        selection:
          shownLive.current && anchorSelection(shownLive.current, view.state.selection.main),
      });
    }

    const cached = parked.current.get(noteId);
    // The binding expects the editor and the document to start out identical.
    const same = cached?.live === live;
    const saved = same && cached?.state.doc.toString() === live?.value ? cached : undefined;
    parked.current.delete(noteId);
    shownId.current = noteId;
    shownLive.current = live;
    view.setState(saved?.state ?? createNodeState(live, same ? cached?.selection?.() : undefined));
    if (saved) view.dispatch({ effects: saved.scroll });
    if (!hidden && autoFocus) view.focus();
    callbacks.current.onCursorChange(cursorInfo(view.state));
  }, [noteId]);

  // Also on note switch: a parked state has the settings from when it was parked.
  useEffect(() => {
    viewRef.current?.dispatch({
      effects: settingsCompartment.reconfigure(settingsExtensions(editorSettings)),
    });
  }, [editorSettings, noteId]);

  // On its own, because reconfiguring this compartment resets Vim's state.
  useEffect(() => {
    viewRef.current?.dispatch({
      effects: vimCompartment.reconfigure(vimOn ? vimExtension : []),
    });
  }, [vimOn, noteId]);

  const notes = noteList().paths.join("\n");
  useEffect(() => {
    viewRef.current?.dispatch({ effects: notesChanged.of(null) });
  }, [notes, noteId]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: modeCompartment.reconfigure(modeExtensions(editMode, byDevice)),
    });
  }, [editMode, byDevice, noteId]);

  const wasHidden = useRef(hidden);
  useEffect(() => {
    const view = viewRef.current;
    if (view && wasHidden.current && !hidden) {
      view.requestMeasure();
      if (autoFocus) view.focus();
    }
    wasHidden.current = hidden;
  }, [hidden]);

  return (
    <div ref={hostRef} className={cn("min-h-0 flex-1", hidden && "hidden")} />
  );
}
