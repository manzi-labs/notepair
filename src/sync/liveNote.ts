import * as Y from "yjs";
import { Awareness } from "y-protocols/awareness";
import { contentOf } from "./text.ts";

export class LiveNote {
  readonly id: string;
  path: string;
  readonly doc = new Y.Doc();
  readonly text = contentOf(this.doc);
  /** The file's exact content when last read or written, and the same with \n line endings. */
  raw = "";
  saved = "";
  /** States whose text may be on disk, two while writing. Outside edits are diffed against the last. */
  bases: Uint8Array[] = [];
  pins = 0;
  used = Date.now();
  /** The Yjs state has changes that aren't in the app data folder yet. */
  unstored = false;
  private ownAwareness?: Awareness;
  private ownUndo?: Y.UndoManager;
  onAwareness?: (awareness: Awareness) => void;

  constructor(id: string, path: string) {
    this.id = id;
    this.path = path;
  }
  get value() {
    return this.text.toString();
  }
  get dirty() {
    return this.value !== this.saved;
  }
  /** A peer can announce a note before sending it. Every real note has this mark, even an empty one. */
  get available() {
    return this.doc.getMap("meta").get("ready") === true;
  }
  get state() {
    return Y.encodeStateAsUpdate(this.doc);
  }
  get vector() {
    return Y.encodeStateVector(this.doc);
  }
  get awareness() {
    if (!this.ownAwareness) {
      this.ownAwareness = new Awareness(this.doc);
      this.onAwareness?.(this.ownAwareness);
    }
    return this.ownAwareness;
  }
  get hasAwareness() {
    return !!this.ownAwareness;
  }
  get undo() {
    return (this.ownUndo ??= new Y.UndoManager(this.text, { trackedOrigins: new Set() }));
  }
  seed(text: string, origin: unknown) {
    // In a session of its own, so the text isn't taken for something written here (see authors.ts)
    const doc = new Y.Doc();
    doc.getMap("meta").set("ready", true);
    if (text) contentOf(doc).insert(0, text);
    Y.applyUpdate(this.doc, Y.encodeStateAsUpdate(doc), origin);
    doc.destroy();
  }
  destroy() {
    this.ownUndo?.destroy();
    this.ownAwareness?.destroy();
    this.doc.destroy();
  }
}
