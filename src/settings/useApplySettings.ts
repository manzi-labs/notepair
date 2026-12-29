import { useEffect, useLayoutEffect } from "react";
import { useMediaQuery } from "@/shell/useMediaQuery";
import { appVars, PALETTES, paletteVars } from "@/editor/palettes";
import { useDevices } from "@/sync/devices";
import { fontStack, loadFont } from "./fonts";
import { useSettings } from "./settings";
import { colorSystemBars } from "./systemBars";

export function useIsDark() {
  const { theme } = useSettings();
  const systemDark = useMediaQuery("(prefers-color-scheme: dark)");
  return theme === "dark" || (theme === "system" && systemDark);
}

export function useApplySettings() {
  const s = useSettings();
  const dark = useIsDark();
  const uiFont = fontStack(s.uiFont, s.uiFontCustom);
  const editorFont = fontStack(s.editorFont, s.editorFontCustom);

  useEffect(() => {
    loadFont(s.uiFont);
    loadFont(s.editorFont);
  }, [s.uiFont, s.editorFont]);

  // Layout effect: runs before the browser paints, so no flash of the wrong theme.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", dark);
    root.style.colorScheme = dark ? "dark" : "light";
    root.style.fontSize = `${s.uiSize}px`;
    root.style.setProperty("--ui-font", uiFont);
    root.style.setProperty("--editor-font", editorFont);
    root.style.setProperty("--editor-font-size", `${s.fontSize}px`);
    root.style.setProperty("--editor-line-height", String(s.lineHeight));
    root.style.setProperty("--editor-max-width", s.readableWidth ? "800px" : "none");
  }, [dark, uiFont, editorFont, s.uiSize, s.fontSize, s.lineHeight, s.readableWidth]);

  const { id, devices } = useDevices();
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.deviceText = s.markStyle;
    const chosen = [id, ...devices.map((d) => d.id)].filter((device) => s.deviceColors[device]);
    for (const device of chosen) root.style.setProperty(`--device-${device}`, s.deviceColors[device]);
    return () => chosen.forEach((device) => root.style.removeProperty(`--device-${device}`));
  }, [id, devices, s.deviceColors, s.markStyle]);

  useLayoutEffect(() => {
    const { style } = document.documentElement;
    const colors = PALETTES[s.editorPalette][dark ? "dark" : "light"];
    const vars = { ...paletteVars(colors), ...appVars(s.editorPalette, dark) };
    for (const [name, value] of Object.entries(vars)) style.setProperty(name, value);
    colorSystemBars(dark);
    // The default palette sets no app colours, so don't leave the old ones behind
    return () => Object.keys(vars).forEach((name) => style.removeProperty(name));
  }, [s.editorPalette, dark]);
}
