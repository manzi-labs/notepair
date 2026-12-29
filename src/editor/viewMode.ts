import type { Extension } from "@codemirror/state";
import { deviceText } from "./deviceText";
import { livePreview } from "./livePreview";
import { linkClicks } from "./wikilinks";

export type EditMode = "source" | "live";

const livePreviewMode: Extension = [livePreview, linkClicks(true)];
const sourceMode: Extension = linkClicks(false);
const marked = { live: [livePreviewMode, deviceText], source: [sourceMode, deviceText] };

export function modeExtensions(mode: EditMode, byDevice: boolean): Extension {
  if (byDevice) return marked[mode];
  return mode === "live" ? livePreviewMode : sourceMode;
}
