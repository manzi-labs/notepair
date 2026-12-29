import { useDeferredValue, useMemo, useSyncExternalStore } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import {
  ancestors,
  basename,
  defaults,
  destination,
  join,
  mergeTexts,
  parent,
  parseSettings,
  remap,
  stem,
  suggest,
  type Entry,
  type FileSettings,
} from "./files.ts";
import { type Backlink, backlinks, brokenLinks, indexNote, type LinkIndex } from "./linkIndex.ts";
import { buildGraph, type Graph } from "./graph.ts";
import { DAILY_TEMPLATE, formatDate, renderTemplate } from "./templates.ts";
import { type Link, missingPath, type Moved, NoteList, rewriteLinks } from "./links.ts";
import { type Hit, needsText, type Query, search, type SearchNote, vaultName } from "./search.ts";
import { VaultEngine } from "../sync/engine.ts";
import { LiveNote } from "../sync/liveNote.ts";
import { applyText, toLf } from "../sync/text.ts";
import { fromBase64, toBase64 } from "lib0/buffer";
import { announceVaults, cursorUser, ownDevice, publishStatus, sendTo, startDevices } from "../sync/devices.ts";
import { setSyncStatus } from "../sync/syncStatus.ts";

export type Vault = { id: string; path: string };
type Registry = {
  vaults: Vault[];
  last: string | null;
  directory: string;
  reopen: boolean;
  restore: boolean;
  mobile: boolean;
};
export type Note = {
  id: string;
  path: string;
  title: string;
  doc: string;
  saved: string;
  failure?: string;
  live?: LiveNote;
  pinned?: boolean;
};
type Draft = { dir: string; folder: boolean; original?: string; name: string; error?: string };
type Relink = { from: string; to: string; before: NoteList; links: number; notes: number };
export type Daily = { vault: string; name: string; template: string };
type Confirm =
  | { kind: "close"; tab: string }
  | { kind: "remove"; path: string }
  | { kind: "merge"; from: string; to: string };
type Model = {
  registry: Registry;
  vault?: Vault;
  entries: Entry[];
  settings: FileSettings;
  expanded: string[];
  tabs: Note[];
  activeId: string | null;
  links: LinkIndex;
  relink?: Relink;
  confirm?: Confirm;
  visited: { paths: string[]; at: number };
  jump?: { tab: string; heading: string | number };
  insert?: { tab: string; text: string };
  graph: boolean;
  history?: { note?: string };
  draft?: Draft;
  error?: string;
  ready: boolean;
  dialog?: "manage" | "create" | "open" | "move" | "merge" | "template";
};
const empty = {
  entries: [],
  settings: defaults,
  expanded: [],
  tabs: [],
  activeId: null,
  links: new Map(),
  relink: undefined,
  confirm: undefined,
  visited: { paths: [], at: -1 },
  jump: undefined,
  insert: undefined,
  graph: false,
  history: undefined,
  draft: undefined,
};
let state: Model = {
  ...empty,
  registry: { vaults: [], directory: "", reopen: true, restore: true, last: null, mobile: false },
  ready: false,
};
const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export const snapshot = () => state;
function patch(update: Partial<Model>) {
  state = { ...state, ...update };
  listeners.forEach((fn) => fn());
  if (update.entries) void indexInBackground();
}
export function useNotes() {
  const s = useSyncExternalStore(subscribe, snapshot);
  return { ...s, active: s.tabs.find((t) => t.id === s.activeId) ?? null, actions };
}
const native = isTauri();
export const preview = !native;
const request = <T>(request: object) => invoke<T>("vault", { request });
const file = <T>(action: object, id = state.vault?.id) => request<T>({ op: "files", id, action });
const registry = (op: string, values: object = {}) => request<Registry>({ op, ...values });

// Serialize filesystem operations. Typing can continue while a write is in flight.
let queue = Promise.resolve();
function enqueue(task: () => Promise<void>) {
  const result = queue.then(task);
  queue = result.catch((error) => patch({ error: String(error) }));
  return result;
}
function run(task: () => Promise<void>) {
  const vault = state.vault?.id;
  void enqueue(async () => {
    if (vault !== state.vault?.id) return;
    await task();
  }).catch(() => {});
}
const makeNote = (live: LiveNote): Note => ({
  id: crypto.randomUUID(),
  path: live.path,
  title: stem(live.path),
  doc: live.value,
  saved: live.saved,
  live,
});

// One engine per vault. Vaults that aren't open sync too while a device is connected.
const engines = new Map<string, VaultEngine>();
const isOpen = (vault: string) => state.vault?.id === vault;
const current = () => {
  const engine = state.vault && engines.get(state.vault.id);
  if (!engine) throw new Error("Open a vault first.");
  return engine;
};
function createEngine(vault: string) {
  const engine: VaultEngine = new VaultEngine(vault, {
    file: (action) => file(action, vault),
    loadState: async (key) => {
      const data = await request<string | null>({ op: "state", id: vault, key });
      return data ? fromBase64(data) : null;
    },
    storeState: (key, data) => request({ op: "state", id: vault, key, data: toBase64(data) }),
    run: (task) => void enqueue(task).catch(() => {}),
    changed: (note) => {
      changeBuffer(note, { doc: note.value, saved: note.saved, failure: undefined });
      schedule(note, engine);
    },
    replaced: (note, next) => {
      if (isOpen(vault)) replaceTabs(engine, note, next);
    },
    moved: (from, to) => {
      if (!isOpen(vault)) return;
      relabel(from, to);
      run(() => remapSettings(from, to));
    },
    filesChanged: () => {
      if (isOpen(vault))
        run(async () => {
          await readTree();
        });
    },
    send: sendTo,
    synced: publishStatus,
    progress: (done, total) =>
      setSyncStatus({ transfer: done < total ? { direction: "upload", done, total } : null }),
    error: (error) => patch({ error }),
  });
  engine.user = cursorUser();
  engine.device = ownDevice();
  return engine;
}
let devicesReady: Promise<void> | undefined;
/** Call from the queue. */
async function ensureEngine(vault: string) {
  await devicesReady; // the history needs to know which device this is
  let engine = engines.get(vault);
  if (!engine) {
    engine = createEngine(vault);
    await engine.start();
    engines.set(vault, engine);
  }
  return engine;
}
async function engineFor(vault: string) {
  let engine: VaultEngine | undefined;
  await enqueue(async () => {
    const known = engines.get(vault);
    engine = known ?? (await ensureEngine(vault));
    if (!known) await engine.refresh(await file<Entry[]>({ kind: "tree" }, vault));
  });
  return engine!;
}
function workspace(id: string) {
  try {
    const raw = JSON.parse(localStorage.getItem("workspace:" + id) ?? "{}");
    const strings = (a: unknown) =>
      Array.isArray(a) ? a.filter((p): p is string => typeof p === "string") : [];
    return { paths: strings(raw.paths), expanded: strings(raw.expanded), active: raw.active, pinned: Number(raw.pinned) || 0 };
  } catch {
    return { paths: [], expanded: [], active: null, pinned: 0 };
  }
}
function remember() {
  if (!state.vault) return;
  try {
    localStorage.setItem(
      "workspace:" + state.vault.id,
      JSON.stringify({
        paths: state.tabs.map((t) => t.path),
        pinned: state.tabs.filter((t) => t.pinned).length,
        active: state.tabs.find((t) => t.id === state.activeId)?.path,
        expanded: state.settings.remember ? state.expanded : [],
      }),
    );
  } catch {
    patch({ error: "Could not store the tab layout." });
  }
}
function expand(dir: string) {
  patch({ expanded: [...new Set([...state.expanded, ...ancestors(join(dir, "_"))])] });
  remember();
}
function activate(id: string) {
  const tab = state.tabs.find((t) => t.id === id);
  if (!tab) return;
  patch({ activeId: id, draft: undefined, graph: false, history: undefined });
  visit(tab.path);
  if (state.settings.reveal) expand(parent(tab.path));
  remember();
}
function visit(path: string) {
  const { paths, at } = state.visited;
  if (paths[at] === path) return;
  const next = [...paths.slice(0, at + 1), path].slice(-100);
  patch({ visited: { paths: next, at: next.length - 1 } });
}
export function visitedNote(dir: 1 | -1) {
  const { paths, at } = state.visited;
  const notes = noteList().paths;
  for (let i = at + dir; i >= 0 && i < paths.length; i += dir)
    if (paths[i] !== paths[at] && notes.includes(paths[i])) return i;
  return -1;
}
async function step(dir: 1 | -1) {
  const at = visitedNote(dir);
  if (at < 0) return;
  const { paths } = state.visited;
  patch({ visited: { paths, at } });
  if (native) await open(paths[at]);
  else activate(state.tabs.find((t) => t.path === paths[at])!.id);
}
async function open(path: string, duplicate = false) {
  let tab = state.tabs.find((t) => t.path === path);
  if (!tab) {
    if (!current().has(path)) await refresh();
    tab = makeNote(await current().open(path));
    patch({ tabs: [...state.tabs, tab] });
  } else if (duplicate) {
    if (tab.live) current().retain(tab.live);
    tab = { ...tab, id: crypto.randomUUID(), pinned: false };
    patch({ tabs: [...state.tabs, tab] });
  }
  activate(tab.id);
  patch({ dialog: undefined });
}
async function readTree() {
  const entries = state.vault ? await file<Entry[]>({ kind: "tree" }) : [];
  patch({ entries });
  return entries;
}

const lists = new WeakMap<Entry[], NoteList>();
export function noteList(): NoteList {
  if (!native) return new NoteList([...new Set(state.tabs.map((t) => t.path))]);
  const { entries } = state;
  const list = lists.get(entries) ?? new NoteList(entries.filter((e) => !e.folder).map((e) => e.path));
  lists.set(entries, list);
  return list;
}
const BATCH = 100;
const outdated = () =>
  state.entries.filter((e) => {
    const known = state.links.get(e.path);
    return !e.folder && (!known || known.modified !== e.modified);
  });
/** Call from the queue. */
async function indexBatch() {
  const batch = outdated().slice(0, BATCH);
  const texts = await file<(string | null)[]>({ kind: "contents", paths: batch.map((e) => e.path) });
  const links = new Map(state.links);
  batch.forEach((e, i) => links.set(e.path, { modified: e.modified, links: indexNote(toLf(texts[i] ?? "")) }));
  const paths = new Set(noteList().paths);
  for (const path of links.keys()) if (!paths.has(path)) links.delete(path);
  patch({ links });
}
/** Call from the queue. */
async function indexLinks() {
  while (outdated().length) await indexBatch();
}
let indexing = false;
async function indexInBackground() {
  if (indexing || !native) return;
  indexing = true;
  try {
    while (state.vault && outdated().length) {
      const { id } = state.vault;
      await enqueue(async () => {
        if (state.vault?.id === id) await indexBatch();
      });
    }
  } catch {
    // Already shown by the queue. The next change tries again.
  } finally {
    indexing = false;
  }
}
function liveLinks(index: LinkIndex, tabs: Note[]): LinkIndex {
  const unsaved = tabs.filter((t) => !native || t.doc !== t.saved);
  if (!unsaved.length) return index;
  const links = new Map(index);
  for (const t of unsaved) links.set(t.path, { modified: 0, links: indexNote(t.doc) });
  return links;
}
export function useBacklinks(path: string | undefined): Backlink[] {
  const { entries, links, tabs: current } = useNotes();
  const tabs = useDeferredValue(current);
  return useMemo(
    () => (path ? backlinks(liveLinks(links, tabs), noteList(), path) : []),
    [entries, links, tabs, path],
  );
}
export function useGraph(): Graph {
  const { entries, links, tabs } = useNotes();
  return useMemo(() => buildGraph(liveLinks(links, tabs), noteList()), [entries, links, tabs]);
}

const MAX_HITS = 50;
const searched = new Map<string, Map<string, SearchNote>>();
export function useHistory() {
  const { vault } = useNotes();
  const engine = vault && engines.get(vault.id);
  const doc = engine?.history.doc;
  const version = useSyncExternalStore(
    (notify) => {
      doc?.on("update", notify);
      return () => doc?.off("update", notify);
    },
    () => engine?.history.version,
  );
  return useMemo(
    () =>
      (engine?.history.entries() ?? [])
        .map((entry) => ({ ...entry, current: entry.note && engine?.pathOf(entry.note) }))
        .reverse(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [engine, version, state.entries],
  );
}

async function searchList(vault: string) {
  const entries = isOpen(vault) ? state.entries : await file<Entry[]>({ kind: "tree" }, vault);
  const known = searched.get(vault);
  const notes = new Map<string, SearchNote>();
  for (const { path, folder, modified } of entries) {
    if (folder || (!state.settings.hidden && /(^|\/)\./.test(path))) continue;
    const old = known?.get(path);
    notes.set(path, old?.modified === modified ? old : { vault, path, modified });
  }
  searched.set(vault, notes);
  return notes;
}
export async function searchVaults(
  query: Query,
  signal: AbortSignal,
  report: (hits: Hit[], done: boolean) => void,
) {
  const { vaults } = state.registry;
  const wanted = query.vault.includes("all")
    ? vaults
    : query.vault.length
      ? vaults.filter((v) => query.vault.map(vaultName).includes(vaultName(basename(v.path))))
      : vaults.filter((v) => isOpen(v.id));
  if (native && query.vault.length && !wanted.length) throw "No vault with that name";

  const notes: SearchNote[] = [];
  const failed: string[] = [];
  for (const { id, path } of wanted) {
    try {
      notes.push(...(await searchList(id)).values());
    } catch {
      failed.push(basename(path));
    }
    if (signal.aborted) return;
  }
  const open = new Map(state.tabs.map((t) => [t.path, t.doc]));
  const show = (done: boolean) => {
    const live = notes.map((n) =>
      isOpen(n.vault) && open.has(n.path) ? { ...n, text: open.get(n.path), lower: undefined, headings: undefined } : n,
    );
    if (!native) for (const [path, text] of open) live.push({ vault: "", path, modified: 0, text });
    const hits = search(live, query, MAX_HITS);
    if (done && !hits.length && failed.length) throw "Couldn't read " + failed.join(", ");
    report(hits, done);
  };
  const unread = needsText(query) ? notes.filter((n) => n.text === undefined) : [];
  show(!unread.length);
  let shown = performance.now();
  for (const { id } of wanted) {
    const mine = unread.filter((n) => n.vault === id);
    for (let i = 0; i < mine.length; i += BATCH) {
      const batch = mine.slice(i, i + BATCH);
      const texts = await file<(string | null)[]>({ kind: "contents", paths: batch.map((n) => n.path) }, id);
      batch.forEach((n, j) => (n.text = toLf(texts[j] ?? "")));
      if (signal.aborted) return;
      if (performance.now() - shown < 250) continue;
      show(false);
      shown = performance.now();
    }
  }
  if (unread.length) show(true);
}
async function openFound(vault: string, path: string, position?: number) {
  if (native && !isOpen(vault)) {
    await flush();
    const r = await registry("select", { id: vault });
    patch({ registry: r });
    await switchTo(r, r.last);
  }
  if (native) await open(path);
  else activate(state.tabs.find((t) => t.path === path)!.id);
  if (position !== undefined && state.activeId) patch({ jump: { tab: state.activeId, heading: position } });
}

async function follow(link: Link, from: string) {
  let path = noteList().resolve(link, from);
  if (!path) {
    path = missingPath(link, from, destination(state.settings, from));
    if (!path) throw new Error("That link points outside the vault.");
    if (native) {
      await file({ kind: "place", path, content: "" });
      await refresh();
    } else patch({ tabs: [...state.tabs, previewNote(path, "")] });
  }
  if (native) await open(path);
  else activate(state.tabs.find((t) => t.path === path)!.id);
  if (link.heading && state.activeId) patch({ jump: { tab: state.activeId, heading: link.heading } });
}

function moved({ from, to, before }: Pick<Relink, "from" | "to" | "before">): Moved {
  return { before, after: noteList(), move: (path) => remap(path, from, to) };
}
async function offerRelink(from: string, to: string, before: NoteList) {
  if (state.settings.relink === "never") return;
  await indexLinks();
  const broken = brokenLinks(liveLinks(state.links, state.tabs), moved({ from, to, before }));
  if (!broken.size) return;
  const links = [...broken.values()].reduce((sum, count) => sum + count, 0);
  const pending = { from, to, before, links, notes: broken.size };
  if (state.settings.relink === "always") await relink(pending);
  else patch({ relink: pending });
}
async function relink(pending: Relink) {
  patch({ relink: undefined });
  await indexLinks();
  const change = moved(pending);
  const engine = current();
  const errors: string[] = [];
  for (const old of brokenLinks(liveLinks(state.links, state.tabs), change).keys()) {
    const path = change.move(old);
    try {
      const live = await engine.open(path);
      try {
        // A normal edit, so it merges with other devices' and follows the autosave setting in open tabs.
        applyText(live.text, rewriteLinks(live.value, old, change), "links");
        if (!state.tabs.some((t) => t.live === live)) await save(live, engine);
      } finally {
        engine.release(live);
      }
    } catch (error) {
      errors.push(path + " — " + String(error));
    }
  }
  if (errors.length) throw new Error("Some links were not updated: " + errors.join(" · "));
}

async function refresh() {
  if (state.vault) await current().refresh(await readTree());
}
function changeBuffer(live: LiveNote, values: Partial<Note>) {
  if (state.tabs.some((t) => t.live === live))
    patch({ tabs: state.tabs.map((t) => (t.live === live ? { ...t, ...values } : t)) });
}
function replaceTabs(engine: VaultEngine, live: LiveNote, next: LiveNote | null) {
  const affected = state.tabs.filter((t) => t.live === live);
  if (!affected.length) return;
  const active = state.tabs.findIndex((t) => t.id === state.activeId);
  const tabs = state.tabs.flatMap((t) => {
    if (t.live !== live) return [t];
    engine.release(live);
    if (!next) return [];
    engine.retain(next);
    return [{ ...makeNote(next), pinned: t.pinned }]; // a new tab ID makes the editor load the other document
  });
  const lost = !next && affected.some((t) => t.id === state.activeId);
  patch({
    tabs,
    activeId: lost ? ((tabs[active] ?? tabs.at(-1))?.id ?? null) : next ? (tabs[active]?.id ?? null) : state.activeId,
    ...(next || removing.has(live.path) ? {} : { error: live.path + " was deleted outside this window." }),
  });
  remember();
}
const removing = new Set<string>();

const timers = new Map<LiveNote, ReturnType<typeof setTimeout>>();
function schedule(live: LiveNote, engine: VaultEngine) {
  clearTimeout(timers.get(live));
  timers.delete(live);
  if (!live.dirty && !live.unstored) return;
  // With autosave off, keep open notes' edits in the app data, so a crash can't lose them.
  const inTab = isOpen(engine.vault) && live.pins > 0;
  const write = !inTab || state.settings.auto;
  timers.set(
    live,
    setTimeout(
      () => {
        timers.delete(live);
        void enqueue(() => (write ? save(live, engine) : engine.store(live))).catch(() => {});
      },
      inTab ? state.settings.delay : 500,
    ),
  );
}
async function save(live: LiveNote, engine: VaultEngine) {
  clearTimeout(timers.get(live));
  timers.delete(live);
  const wrote = live.dirty;
  try {
    await engine.save(live);
  } catch (e) {
    changeBuffer(live, { failure: String(e) });
    throw new Error(live.path + " — " + String(e));
  }
  changeBuffer(live, { doc: live.value, saved: live.saved, failure: undefined });
  if (live.dirty) schedule(live, engine);
  if (wrote && isOpen(engine.vault))
    patch({
      entries: state.entries.map((e) => (e.path === live.path ? { ...e, modified: Date.now() } : e)),
    });
}
async function flush() {
  for (const engine of engines.values()) {
    try {
      for (const live of engine.loaded()) if (live.dirty || live.unstored) await save(live, engine);
      await engine.flush();
    } catch (error) {
      // A problem in another vault must not block this one.
      if (isOpen(engine.vault)) throw error;
      console.error(error);
    }
  }
  checkClean();
}
function checkClean() {
  if (state.vault && state.tabs.some((t) => t.doc !== t.saved))
    throw new Error("Edits are still pending. Retry once saved.");
}
export function flushNotes() {
  return enqueue(flush);
}

async function switchTo(r: Registry, id: string | null) {
  const vault = r.vaults.find((v) => v.id === id);
  const next: Partial<Model> = {
    ...empty,
    vault,
    registry: r,
    ready: true,
    dialog: undefined,
    error: undefined,
  };
  const opened: LiveNote[] = [];
  if (vault) {
    const engine = await ensureEngine(vault.id);
    await engine.refresh(await file<Entry[]>({ kind: "tree" }, vault.id));
    // Read again: other devices' changes may have been applied just now.
    const entries = await file<Entry[]>({ kind: "tree" }, vault.id);
    const settings = parseSettings(await file({ kind: "settings" }, vault.id));
    const layout = workspace(vault.id);
    const tabs: Note[] = [];
    if (r.restore)
      for (const [i, path] of layout.paths.entries()) {
        if (entries.some((e) => !e.folder && e.path === path)) {
          try {
            const live = await engine.open(path);
            opened.push(live);
            tabs.push({ ...makeNote(live), pinned: i < layout.pinned });
          } catch (e) {
            next.error = String(e);
          }
        }
      }
    const active = tabs.find((t) => t.path === layout.active) ?? tabs[0];
    const expanded = settings.remember ? layout.expanded : [];
    if (settings.reveal && active) expanded.push(...ancestors(active.path));
    Object.assign(next, {
      entries,
      settings,
      tabs,
      activeId: active?.id ?? null,
      visited: active ? { paths: [active.path], at: 0 } : empty.visited,
      expanded: [...new Set(expanded)],
    });
  }
  const previous = state.vault && engines.get(state.vault.id);
  try {
    checkClean();
  } catch (error) {
    for (const live of opened) if (vault) engines.get(vault.id)?.release(live);
    throw error;
  }
  for (const tab of state.tabs) if (tab.live) previous?.release(tab.live);
  patch(next);
  announceVaults();
  if (!r.mobile)
    await invoke("watch", { id: vault?.id ?? null }).catch((error) =>
      // Not fatal: files are also checked when the window gains focus.
      console.warn("Not watching for outside changes:", error),
    );
}
function previewNote(path: string, doc: string) {
  const live = new LiveNote(crypto.randomUUID(), path);
  live.seed(doc, "disk");
  live.saved = doc;
  live.doc.on("update", () => {
    live.saved = live.value;
    changeBuffer(live, { doc: live.value, saved: live.value });
  });
  return makeNote(live);
}
let started = false;
export function start(daily?: Daily) {
  if (started) return;
  started = true;
  if (!native) {
    const tab = previewNote(
      "Preview.md",
      "# Notepair\n\nBrowser preview • Open the desktop app to use local vaults.",
    );
    patch({ tabs: [tab], activeId: tab.id, ready: true });
    return;
  }
  devicesReady = startDevices({
    vaults: () => state.registry.vaults.map((v) => ({ id: v.id, name: basename(v.path) })),
    engine: engineFor,
    engines: () => [...engines.values()],
    run: (task) => void enqueue(task).catch(() => {}),
    error: (error) => patch({ error }),
  });
  run(async () => {
    try {
      const r = await registry("list");
      patch({ registry: r });
      if (daily && r.vaults.some((v) => v.id === daily.vault)) {
        await switchTo(r, daily.vault);
        await openDaily(daily);
      } else await switchTo(r, r.reopen ? r.last : null);
    } catch (e) {
      patch({ ready: true, dialog: "manage", error: String(e) });
    }
  });
}

function begin(folder = false, explicit?: string, original?: string) {
  if (!native) {
    const tab = previewNote("Untitled.md", "");
    patch({ tabs: [...state.tabs, tab], activeId: tab.id });
    return;
  }
  if (!state.vault) {
    patch({ dialog: "manage" });
    return;
  }
  const current = state.tabs.find((t) => t.id === state.activeId)?.path ?? "";
  const dir = original
    ? parent(original)
    : folder
      ? (explicit ?? "")
      : destination(state.settings, current, explicit);
  if (dir && !state.entries.some((e) => e.folder && e.path === dir)) {
    patch({ error: "The chosen folder is missing. Check Files and links." });
    return;
  }
  const name = original
    ? folder
      ? basename(original)
      : stem(original)
    : suggest(state.entries, dir, folder ? "New folder" : stem(state.settings.name) || "Untitled", folder);
  patch({ draft: { dir, folder, original, name }, dialog: undefined, error: undefined });
  expand(dir);
}
async function configure(settings: FileSettings) {
  await file({ kind: "configure", settings });
  patch({ settings });
  remember();
  for (const t of state.tabs) if (t.live) schedule(t.live, current());
}
function relabel(original: string, path: string) {
  const move = (p: string) => remap(p, original, path);
  patch({
    tabs: state.tabs.map((t) => ({ ...t, path: move(t.path), title: stem(move(t.path)) })),
    entries: state.entries.map((e) => ({ ...e, path: move(e.path) })),
    expanded: state.expanded.map(move),
    visited: { ...state.visited, paths: state.visited.paths.map(move) },
  });
  remember();
}
async function remapSettings(original: string, path: string) {
  const { folder, bookmarks, templates } = state.settings;
  const move = (p: string) => remap(p, original, path);
  if (move(folder) !== folder || move(templates) !== templates || bookmarks.some((p) => move(p) !== p))
    await configure({
      ...state.settings,
      folder: move(folder),
      templates: move(templates),
      bookmarks: bookmarks.map(move),
    });
}
async function remapPaths(original: string, path: string) {
  await current().moved(original, path);
  patch({ draft: undefined });
  relabel(original, path);
  await remapSettings(original, path);
}

async function importNotes(directory: string, files: File[]) {
  const errors: string[] = [];
  let copied = 0;
  for (const source of files) {
    try {
      if (!/^.+\.md$/i.test(source.name) || /[\\/]/.test(source.name))
        throw new Error("Only Markdown files (.md) can be imported.");
      const bytes = await source.arrayBuffer();
      const content = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
      await file({ kind: "import", path: join(directory, source.name), content });
      copied++;
    } catch (error) {
      errors.push(source.name + " — " + String(error));
    }
  }
  if (copied) {
    expand(directory);
    await refresh();
  }
  patch({ error: errors.length ? errors.join(" · ") : undefined });
}

async function moveNote(path: string, directory: string) {
  if (parent(path) === directory) return;
  const target = join(directory, basename(path));
  if (state.tabs.some((t) => t.path === target)) throw new Error("A note at that path is already open.");
  const live = state.tabs.find((t) => t.path === path)?.live;
  if (live) await save(live, current());
  const before = noteList();
  await file({ kind: "move", path, directory });
  await remapPaths(path, target);
  expand(directory);
  await refresh();
  patch({ error: undefined });
  await offerRelink(path, target, before);
}

async function openDaily({ vault, name, template }: Daily) {
  if (state.vault?.id !== vault) {
    await flush();
    const r = await registry("select", { id: vault });
    await switchTo(r, vault);
  }
  const { dateFormat, timeFormat, templates } = state.settings;
  const now = new Date();
  const path = formatDate(now, name) + ".md";
  const engine = current();
  if (!engine.has(path)) await refresh();
  if (!engine.has(path)) {
    const source = join(templates, template + ".md");
    let text = "";
    if (template && engine.has(source)) {
      const note = await engine.open(source);
      text = renderTemplate(note.value, { title: stem(path), now, dateFormat, timeFormat });
      engine.release(note);
    }
    await file({ kind: "place", path, content: text });
    await refresh();
  }
  await open(path);
}
async function createDaily() {
  await flush();
  const r = await registry("create", { name: "Daily notes", directory: state.registry.directory });
  const id = r.last!;
  patch({ registry: r });
  await file({ kind: "place", path: "Templates/Daily.md", content: DAILY_TEMPLATE }, id);
  await switchTo(r, id);
  return id;
}

async function removePath(path: string) {
  const inside = state.tabs.filter((t) => t.path === path || t.path.startsWith(path + "/"));
  for (const t of inside) {
    if (t.live) await save(t.live, current());
    removing.add(t.path);
  }
  try {
    const folder = state.entries.some((e) => e.folder && e.path === path);
    await file({ kind: "trash", path });
    if (folder) current().trashed(path);
    await refresh();
  } finally {
    for (const t of inside) removing.delete(t.path);
  }
  const bookmarks = state.settings.bookmarks.filter((p) => p !== path && !p.startsWith(path + "/"));
  if (bookmarks.length < state.settings.bookmarks.length) await configure({ ...state.settings, bookmarks });
}

async function merge(from: string, to: string) {
  const engine = current();
  const before = noteList();
  const after = new NoteList(before.paths.filter((p) => p !== from));
  const source = await engine.open(from);
  try {
    const target = await engine.open(to);
    try {
      // Its links have to work from the other note's folder
      const text = rewriteLinks(source.value, from, { before, after, move: (p) => (p === from ? to : p) });
      applyText(target.text, mergeTexts(target.value, text), "merge");
      // Written even with autosave off: the original is about to go
      await save(target, engine);
    } finally {
      engine.release(target);
    }
  } finally {
    engine.release(source);
  }
  await removePath(from);
  await open(to);
  await offerRelink(from, to, before);
}

async function insertTemplate(path: string) {
  const tab = state.tabs.find((t) => t.id === state.activeId);
  if (!tab) return;
  const engine = current();
  const template = await engine.open(path);
  const text = template.value;
  engine.release(template);
  // Closed, or another note was opened, while it was being read
  if (state.dialog !== "template" || state.activeId !== tab.id) return;
  const { dateFormat, timeFormat } = state.settings;
  patch({
    dialog: undefined,
    error: undefined,
    insert: { tab: tab.id, text: renderTemplate(text, { title: tab.title, now: new Date(), dateFormat, timeFormat }) },
  });
}

async function close(id: string, answer?: "save" | "discard") {
  const tab = state.tabs.find((t) => t.id === id);
  if (!tab || tab.pinned) return;
  const { live } = tab;
  const last = !state.tabs.some((t) => t.id !== id && t.live === live);
  if (live && native && last) {
    if (live.dirty && !state.settings.auto && !answer) {
      activate(id);
      patch({ confirm: { kind: "close", tab: id } });
      return;
    }
    if (answer === "discard") await reload(live);
    else await save(live, current());
    if (live.dirty) throw new Error("Still editing. Retry close.");
  }
  const index = state.tabs.findIndex((t) => t.id === id);
  if (index < 0) return;
  const tabs = state.tabs.filter((t) => t.id !== id);
  if (live && native) current().release(live);
  const next = tabs[index] ?? tabs[index - 1];
  const shown = id !== state.activeId;
  patch({ tabs, activeId: shown ? state.activeId : (next?.id ?? null) });
  if (!shown && next) visit(next.path);
  remember();
}
async function reload(live: LiveNote) {
  await current().reload(live);
  changeBuffer(live, { doc: live.value, saved: live.saved, failure: undefined });
}

async function commit(d: Draft, value: string) {
  const { folder, dir, original } = d;
  if (value.trim() !== value || /[. ]$/.test(value))
    throw new Error("Remove leading or trailing spaces and trailing dots.");
  const base = folder ? value : value.replace(/\.md$/i, "");
  if (!base.trim() || base === "." || base === ".." || /[\\/]/.test(base))
    throw new Error("Enter a valid name.");
  if (base.trim() !== base || base.endsWith("."))
    throw new Error("Remove spaces or dots from the end of the name.");
  const name = base + (folder ? "" : ".md"),
    path = join(dir, name);
  if (path === original) {
    patch({ draft: undefined });
    return;
  }
  if (original) {
    await flush();
    const before = noteList();
    await file({ kind: "rename", path: original, name });
    await remapPaths(original, path);
    await refresh();
    await offerRelink(original, path, before);
    return;
  }
  await file({ kind: "new", path, folder });
  patch({ draft: undefined });
  if (folder) {
    current().log("created", path, { folder });
    expand(path);
  }
  else await open(path);
  await refresh();
}
export const actions = {
  patch,
  begin,
  activate,
  renameActive: () => {
    const t = state.tabs.find((t) => t.id === state.activeId);
    if (t && state.vault) begin(false, undefined, t.path);
  },
  copyPath: async (path?: string, relative = false) => {
    const p = path ?? state.tabs.find((t) => t.id === state.activeId)?.path;
    const root = state.vault?.path;
    if (!p || !root) return;
    const absolute = root.includes("\\") ? root + "\\" + p.split("/").join("\\") : root + "/" + p;
    try {
      await navigator.clipboard.writeText(relative ? p : absolute);
    } catch (e) {
      patch({ error: String(e) });
    }
  },
  newNote: () => begin(),
  importNotes: (directory: string, files: File[]) => run(() => importNotes(directory, files)),
  moveNote: (path: string, directory: string) => run(() => moveNote(path, directory)),
  commit: (value: string) => {
    const d = state.draft;
    if (!d) return;
    run(async () => {
      if (state.draft !== d) return;
      try {
        await commit(d, value);
      } catch (e) {
        if (state.draft === d) patch({ draft: { ...d, name: value, error: String(e) } });
        else throw e;
      }
    });
  },
  remove: (path: string) => run(() => removePath(path)),
  merge: (from: string, to: string) => run(() => merge(from, to)),
  insertTemplate: (path: string) => run(() => insertTemplate(path)),
  step: (dir: 1 | -1) => run(() => step(dir)),
  togglePin: (id = state.activeId) => {
    const tab = state.tabs.find((t) => t.id === id);
    if (!tab) return;
    const tabs = state.tabs.filter((t) => t !== tab);
    tabs.splice(tabs.filter((t) => t.pinned).length, 0, { ...tab, pinned: !tab.pinned });
    patch({ tabs });
    remember();
  },
  toggleBookmark: (path: string) =>
    run(async () => {
      const { bookmarks } = state.settings;
      await configure({
        ...state.settings,
        bookmarks: bookmarks.includes(path) ? bookmarks.filter((p) => p !== path) : [...bookmarks, path],
      });
    }),
  follow: (link: Link, from: string) => run(() => follow(link, from)),
  openFound: (vault: string, path: string, position?: number) => run(() => openFound(vault, path, position)),
  jump: (from: number) => {
    if (state.activeId) patch({ jump: { tab: state.activeId, heading: from }, graph: false, history: undefined });
  },
  toggleGraph: () => patch({ graph: !state.graph, history: undefined }),
  toggleHistory: () => patch({ history: state.history ? undefined : {}, graph: false }),
  noteHistory: (path: string) => patch({ history: { note: current().idAt(path) }, graph: false }),
  openDaily: (daily: Daily) => run(() => openDaily(daily)),
  createDaily: async () => {
    let id = "";
    await enqueue(async () => {
      id = await createDaily();
    });
    return id;
  },
  relink: () => {
    const pending = state.relink;
    if (pending) run(() => relink(pending));
  },
  open: (path: string, duplicate = false) => run(() => open(path, duplicate)),
  refresh: () => run(refresh),
  save: () => {
    const tab = state.tabs.find((t) => t.id === state.activeId);
    const live = tab?.live;
    if (live && native) run(() => save(live, current()));
  },
  reload: (path: string) =>
    run(async () => {
      const live = state.tabs.find((t) => t.path === path)?.live;
      if (!live) return;
      await reload(live);
      patch({ error: undefined });
    }),
  updateDoc: (id: string, doc: string) => {
    const live = state.tabs.find((t) => t.id === id)?.live;
    if (live) applyText(live.text, toLf(doc), "edit");
  },
  close: (id: string, answer?: "save" | "discard") => run(() => close(id, answer)),
  cycle: (dir: 1 | -1) => {
    const tabs = state.tabs;
    if (tabs.length)
      activate(tabs[(tabs.findIndex((t) => t.id === state.activeId) + dir + tabs.length) % tabs.length].id);
  },
  expand: (expanded: string[]) => {
    patch({ expanded });
    remember();
  },
  configure: (values: Partial<FileSettings>) => run(() => configure({ ...state.settings, ...values })),
  preferences: (values: Partial<Registry>) =>
    run(async () => {
      const { directory, reopen, restore } = { ...state.registry, ...values };
      patch({ registry: await registry("preferences", { directory, reopen, restore }) });
    }),
  pick: () => invoke<string | null>("pick_directory"),
  renameVault: (id: string, name: string) =>
    enqueue(async () => {
      await flush();
      const r = await registry("renameVault", { id, name });
      announceVaults();
      patch({ registry: r, vault: r.vaults.find((v) => v.id === state.vault?.id), error: undefined });
    }),
  manage: (
    op: "select" | "register" | "create",
    values: { id?: string; path?: string; directory?: string; name?: string } = {},
  ) =>
    run(async () => {
      await flush();
      const r = await registry(op, values);
      patch({ registry: r });
      await switchTo(r, r.last);
    }),
  join: (id: string, name: string) =>
    enqueue(async () => {
      await flush();
      const r = await registry("join", { id, name });
      patch({ registry: r });
      await switchTo(r, r.last);
    }),
  reveal: (path = "", id = state.vault?.id) =>
    run(async () => {
      await file({ kind: "reveal", path }, id);
    }),
};
export type NoteActions = typeof actions;
