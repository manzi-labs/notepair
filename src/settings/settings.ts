import { useSyncExternalStore } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { load, type Store } from "@tauri-apps/plugin-store";
import type { EditMode } from "@/editor/viewMode";
import { PALETTES, type PaletteId } from "@/editor/palettes";
import type { GraphColor } from "@/graph/graphCanvas";
import { FONT_PRESETS, type FontPreset } from "./fonts";
import {
  defaultFloats,
  defaultLayout,
  defaultSegments,
  readFloats,
  readLayout,
  readSegments,
  type Segment,
  type StatusBarLayout,
  type WidgetFloats,
} from "./statusLayout";

export type Theme = "system" | "light" | "dark";

export type Settings = {
  widgetFloats: WidgetFloats;
  matchSidePanels: boolean;
  statusBarLayout: StatusBarLayout;
  vimStatusLineSegments: Segment[];
  defaultEditMode: EditMode;
  openInReading: boolean;
  lineNumbers: boolean;
  relativeLineNumbers: boolean;
  wrapLines: boolean;
  highlightActiveLine: boolean;
  autoPair: boolean;
  readableWidth: boolean;
  spellcheck: boolean;
  indent: "2" | "4" | "tab";
  vim: boolean;
  graphColor: GraphColor;
  dailyVault: string; // its ID, or "" for none
  dailyOnStart: boolean;
  dailyName: string;
  dailyTemplate: string;
  deviceColors: Record<string, string>;
  markSource: boolean;
  markLive: boolean;
  markReading: boolean;
  markStyle: "tint" | "underline";
  theme: Theme;
  editorPalette: PaletteId; // colours the whole app; named before it did
  uiFont: FontPreset;
  uiFontCustom: string;
  uiSize: number;
  editorFont: FontPreset;
  editorFontCustom: string;
  fontSize: number;
  lineHeight: number;
};

const DEFAULTS: Settings = {
  widgetFloats: defaultFloats,
  matchSidePanels: false,
  statusBarLayout: defaultLayout,
  vimStatusLineSegments: defaultSegments,
  defaultEditMode: "live",
  openInReading: false,
  lineNumbers: true,
  relativeLineNumbers: false,
  wrapLines: true,
  highlightActiveLine: true,
  autoPair: true,
  readableWidth: true,
  spellcheck: false,
  indent: "2",
  vim: false,
  graphColor: "none",
  dailyVault: "",
  dailyOnStart: false,
  dailyName: "YYYY-MM-DD",
  dailyTemplate: "Daily",
  deviceColors: {},
  markSource: false,
  markLive: false,
  markReading: false,
  markStyle: "tint",
  theme: "system",
  editorPalette: "notepair",
  uiFont: "jetbrains",
  uiFontCustom: "",
  uiSize: 16,
  editorFont: "jetbrains",
  editorFontCustom: "",
  fontSize: 16,
  lineHeight: 1.6,
};

/** Settings that only allow certain values. typeof alone would accept any string. */
const ALLOWED: Partial<Record<keyof Settings, readonly unknown[]>> = {
  defaultEditMode: ["live", "source"],
  graphColor: ["none", "backlinks", "links"],
  indent: ["2", "4", "tab"],
  markStyle: ["tint", "underline"],
  theme: ["system", "light", "dark"],
  editorPalette: Object.keys(PALETTES),
  uiFont: Object.keys(FONT_PRESETS),
  editorFont: Object.keys(FONT_PRESETS),
};

const FILE = "settings.json";
const BROWSER_KEY = "notepair:settings";

let settings: Settings = DEFAULTS;
let store: Store | null = null;
const listeners = new Set<() => void>();

function update(next: Settings) {
  settings = next;
  listeners.forEach((notify) => notify());
}

function sanitize(saved: Record<string, unknown>): Partial<Settings> {
  const clean: Record<string, unknown> = {};
  for (const key of Object.keys(DEFAULTS) as (keyof Settings)[]) {
    if (typeof saved[key] !== typeof DEFAULTS[key]) continue;
    if (ALLOWED[key] && !ALLOWED[key].includes(saved[key])) continue;
    if (key === "statusBarLayout") clean[key] = readLayout(saved[key]);
    else if (key === "widgetFloats") clean[key] = readFloats(saved[key]);
    else if (key === "vimStatusLineSegments") clean[key] = readSegments(saved[key]);
    else if (key === "deviceColors")
      clean[key] = Object.fromEntries(
        Object.entries(saved[key] ?? {}).filter(([, color]) => /^#[0-9a-f]{6}$/i.test(String(color))),
      );
    else clean[key] = saved[key];
  }
  return clean as Partial<Settings>;
}

export async function loadSettings() {
  try {
    if (isTauri()) {
      store = await load(FILE, { autoSave: 200 });
      update({ ...DEFAULTS, ...sanitize(Object.fromEntries(await store.entries())) });
      await store.onChange((key, value) => {
        const patch = sanitize({ [key]: value });
        if (Object.keys(patch).length) update({ ...settings, ...patch });
      });
    } else {
      const saved = JSON.parse(localStorage.getItem(BROWSER_KEY) ?? "{}");
      update({ ...DEFAULTS, ...sanitize(saved) });
    }
  } catch (err) {
    console.error("Couldn't load settings, using defaults", err);
  }
}

export function setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  if (settings[key] === value) return;
  update({ ...settings, [key]: value });
  if (store) store.set(key, value).catch((err) => console.error("Couldn't save setting", err));
  else localStorage.setItem(BROWSER_KEY, JSON.stringify(settings));
}

export function resetSettings(keys: readonly (keyof Settings)[]) {
  for (const key of keys) setSetting(key, DEFAULTS[key]);
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

export function useSettings() {
  return useSyncExternalStore(subscribe, () => settings);
}
