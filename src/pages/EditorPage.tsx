import { useCallback, useEffect, useMemo, useState } from "react";
import { openSearchPanel } from "@codemirror/search";
import type { EditorView } from "@codemirror/view";
import { NotePencilIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { shownNote } from "@/editor/collab";
import { Editor } from "@/editor/Editor";
import type { CursorInfo } from "@/editor/cursorInfo";
import { PrintNote } from "@/editor/PrintNote";
import { ReadingView } from "@/editor/ReadingView";
import { Toolbar } from "@/editor/Toolbar";
import { MobileHeader, type MobileNav, MobileViewItems, ViewHeader } from "@/editor/ViewHeader";
import type { EditMode } from "@/editor/viewMode";
import { scrollToHeading } from "@/editor/wikilinks";
import { type Note, useNotes } from "@/notes/useNotes";
import { useSettings } from "@/settings/settings";
import { MobileDock } from "@/shell/MobileDock";
import { useKeyboardClosed } from "@/shell/useKeyboardClosed";

type ViewPrefs = { editMode: EditMode; reading: boolean };

type EditorPageProps = {
  note: Note | null;
  onNewNote: () => void;
  onOpenSection: (section: "outline" | "backlinks") => void;
  onSectionChange: (from: number) => void;
  onCursorChange: (cursor: CursorInfo | null) => void;
  mobile?: MobileNav;
};

export function EditorPage({
  note,
  onNewNote,
  onOpenSection,
  onSectionChange,
  onCursorChange,
  mobile,
}: EditorPageProps) {
  const [view, setView] = useState<EditorView | null>(null);
  const [prefs, setPrefs] = useState<Record<string, ViewPrefs>>({});
  const [editorFocused, setEditorFocused] = useState(false);
  const [toolbarMenuOpen, setToolbarMenuOpen] = useState(false);
  const [cursor, setCursor] = useState<CursorInfo | null>(null);

  const noteId = note?.id ?? null;
  const { defaultEditMode, openInReading } = useSettings();
  const defaults = useMemo<ViewPrefs>(
    () => ({ editMode: defaultEditMode, reading: openInReading }),
    [defaultEditMode, openInReading],
  );
  const { editMode, reading } = (noteId && prefs[noteId]) || defaults;

  useEffect(() => {
    if (noteId) setPrefs((all) => (all[noteId] ? all : { ...all, [noteId]: defaults }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noteId]);

  const updatePrefs = useCallback(
    (patch: Partial<ViewPrefs>) => {
      if (!noteId) return;
      setPrefs((all) => ({ ...all, [noteId]: { ...(all[noteId] ?? defaults), ...patch } }));
    },
    [noteId, defaults],
  );

  const toggleReading = useCallback(() => updatePrefs({ reading: !reading }), [updatePrefs, reading]);

  const { jump, insert, graph, history, actions } = useNotes();
  const covered = graph || !!history;

  const shownCursor = note && !reading ? cursor : null;
  useEffect(() => onCursorChange(shownCursor), [shownCursor, onCursorChange]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || covered) return; // e.g. Vim uses Ctrl+E to scroll
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "e") {
        e.preventDefault();
        toggleReading();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleReading, covered]);

  const jumped = useCallback(() => actions.patch({ jump: undefined }), [actions]);
  useEffect(() => {
    if (!jump || jump.tab !== noteId || !view || reading) return;
    scrollToHeading(view, jump.heading);
    jumped();
  }, [jump, noteId, view, reading, jumped]);

  useEffect(() => {
    if (!insert || insert.tab !== noteId || !view || reading) return;
    const undo = shownNote(view.state)?.undo;
    undo?.stopCapturing(); // so undoing it leaves the typing around it
    view.dispatch(view.state.replaceSelection(insert.text), { scrollIntoView: true, userEvent: "input" });
    undo?.stopCapturing();
    actions.patch({ insert: undefined });
    setTimeout(() => view.focus(), 50);
  }, [insert, noteId, view, reading, actions]);

  const [find, setFind] = useState<"search" | "replace" | null>(null);
  useEffect(() => {
    if (!find || !view || reading) return;
    openSearchPanel(view);
    setFind(null);
    setTimeout(() => view.dom.querySelector<HTMLInputElement>(`.cm-search [name=${find}]`)?.select(), 50);
  }, [find, view, reading]);

  const [printing, setPrinting] = useState(false);
  const printed = useCallback(() => setPrinting(false), []);

  // Closing the phone's keyboard leaves the editor focused, which would keep the toolbar up.
  useKeyboardClosed(useCallback(() => view?.contentDOM.blur(), [view]));

  const viewState = {
    editMode,
    reading,
    onEditModeChange: (mode: EditMode) => updatePrefs({ editMode: mode }),
    onToggleReading: toggleReading,
    onOpenSection,
    onFind: (replace: boolean) => {
      updatePrefs({ reading: false });
      setFind(replace ? "replace" : "search");
    },
    onPrint: () => setPrinting(true),
  };
  const toolbarVisible = (!!note && !reading && editorFocused) || toolbarMenuOpen;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {mobile ? (
        <MobileHeader title={note?.title} nav={mobile}>
          {note && <MobileViewItems {...viewState} />}
        </MobileHeader>
      ) : (
        note && <ViewHeader title={note.title} {...viewState} />
      )}
      <main className="relative flex min-h-0 flex-1 flex-col">
        <Editor
          noteId={noteId}
          live={note?.live}
          editMode={editMode}
          hidden={!note || reading}
          autoFocus={!mobile}
          onReady={setView}
          onFocusChange={setEditorFocused}
          onCursorChange={setCursor}
        />
        {note && reading && (
          <ReadingView
            markdown={note.doc}
            live={note.live}
            jump={jump?.tab === noteId ? jump.heading : undefined}
            onJumped={jumped}
            onSectionChange={onSectionChange}
          />
        )}
        {!note && (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
            <p>No open notes</p>
            <Button variant="outline" onClick={onNewNote}>
              <NotePencilIcon />
              New note
            </Button>
          </div>
        )}
        <Toolbar view={view} visible={toolbarVisible} onMenuOpenChange={setToolbarMenuOpen} />
        {note && printing && <PrintNote title={note.title} markdown={note.doc} onDone={printed} />}
        {mobile && <MobileDock hidden={toolbarVisible} />}
      </main>
    </div>
  );
}
