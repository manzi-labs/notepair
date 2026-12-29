const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif';
const SERIF = 'Charter, "Iowan Old Style", "Noto Serif", Georgia, serif';
const MONO = 'ui-monospace, "SF Mono", "Cascadia Code", "DejaVu Sans Mono", monospace';

export const FONT_PRESETS = {
  inter: { label: "Inter", stack: `"Inter Variable", ${SANS}` },
  figtree: { label: "Figtree", stack: `"Figtree Variable", ${SANS}` },
  plex: { label: "IBM Plex Sans", stack: `"IBM Plex Sans Variable", ${SANS}` },
  atkinson: { label: "Atkinson Hyperlegible Next", stack: `"Atkinson Hyperlegible Next Variable", ${SANS}` },
  literata: { label: "Literata", stack: `"Literata Variable", ${SERIF}` },
  lora: { label: "Lora", stack: `"Lora Variable", ${SERIF}` },
  jetbrains: { label: "JetBrains Mono", stack: '"JetBrains Mono Variable", ui-monospace, monospace' },
  fira: { label: "Fira Code", stack: `"Fira Code Variable", ${MONO}` },
  cascadia: { label: "Cascadia Code", stack: `"Cascadia Code Variable", ${MONO}` },
  sourcecode: { label: "Source Code Pro", stack: `"Source Code Pro Variable", ${MONO}` },
  geistmono: { label: "Geist Mono", stack: `"Geist Mono Variable", ${MONO}` },
  notosc: { label: "Noto Sans SC", sample: "简体中文", stack: `"Noto Sans SC Variable", ${SANS}` },
  nototc: { label: "Noto Sans TC", sample: "繁體中文", stack: `"Noto Sans TC Variable", ${SANS}` },
  notojp: { label: "Noto Sans JP", sample: "日本語", stack: `"Noto Sans JP Variable", ${SANS}` },
  notokr: { label: "Noto Sans KR", sample: "한국어", stack: `"Noto Sans KR Variable", ${SANS}` },
  mplus: { label: "M PLUS 1 Code", sample: "日本語", stack: `"M PLUS 1 Code Variable", ${MONO}` },
  sans: { label: "System sans-serif", stack: SANS },
  serif: { label: "System serif", stack: SERIF },
  mono: { label: "System monospace", stack: MONO },
  custom: { label: "Custom…", stack: "" },
} as const satisfies Record<string, { label: string; stack: string; sample?: string }>;

export type FontPreset = keyof typeof FONT_PRESETS;

type Group = { label: string; fonts: FontPreset[] };
const sans: Group = { label: "Sans-serif", fonts: ["inter", "figtree", "plex", "atkinson"] };
const serif: Group = { label: "Serif", fonts: ["literata", "lora"] };
const mono: Group = { label: "Monospace", fonts: ["jetbrains", "fira", "cascadia", "sourcecode", "geistmono"] };
const cjk: Group = { label: "Chinese, Japanese, Korean", fonts: ["notosc", "nototc", "notojp", "notokr", "mplus"] };
const other: Group = { label: "Other", fonts: ["sans", "serif", "mono", "custom"] };
export const FONT_GROUPS = {
  uiFont: [sans, serif, mono, cjk, other],
  editorFont: [mono, serif, sans, cjk, other],
};

export function loadFont(preset: FontPreset) {
  if (cjk.fonts.includes(preset))
    import("../fonts-cjk.css").catch((error) => console.error("Couldn't load the font", error));
}

export function fontStack(preset: FontPreset, custom: string) {
  if (preset !== "custom") return FONT_PRESETS[preset].stack;
  const name = custom.replace(/["\;{}]/g, "").trim(); // a bare family name, nothing else
  return name ? `"${name}", ${FONT_PRESETS.jetbrains.stack}` : FONT_PRESETS.jetbrains.stack;
}
