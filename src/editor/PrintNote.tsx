import { type CSSProperties, useEffect } from "react";
import { createPortal } from "react-dom";
import Markdown from "react-markdown";
import { useSettings } from "@/settings/settings";
import { PALETTES, paletteVars } from "./palettes";
import { components, plugins } from "./ReadingView";

type PrintNoteProps = { title: string; markdown: string; onDone: () => void };

export function PrintNote({ title, markdown, onDone }: PrintNoteProps) {
  const { editorPalette } = useSettings();

  useEffect(() => {
    const appTitle = document.title;
    document.title = title;
    window.addEventListener("afterprint", onDone);
    // Code blocks get their colours a moment after the text
    const timer = setTimeout(() => void document.fonts.ready.then(() => window.print()), 300);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("afterprint", onDone);
      document.title = appTitle;
    };
  }, [title, onDone]);

  return createPortal(
    <div className="print-note reading-view" style={paletteVars(PALETTES[editorPalette].light) as CSSProperties}>
      <article
        className="prose max-w-none"
        style={{
          fontFamily: "var(--editor-font, inherit)",
          fontSize: "var(--editor-font-size, 16px)",
          lineHeight: "var(--editor-line-height, 1.6)",
        }}
      >
        <Markdown remarkPlugins={plugins} components={components}>{markdown}</Markdown>
      </article>
    </div>,
    document.body,
  );
}
