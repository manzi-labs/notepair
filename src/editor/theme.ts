import { EditorView } from "@codemirror/view";

export const notepairTheme = EditorView.theme({
  "&": {
    height: "100%",
    fontSize: "var(--editor-font-size, 16px)",
    backgroundColor: "var(--editor-bg, var(--background))",
    color: "var(--editor-fg, var(--foreground))",
  },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": {
    fontFamily: "var(--editor-font, inherit)",
    lineHeight: "var(--editor-line-height, 1.6)",
  },
  ".cm-content": {
    maxWidth: "var(--editor-max-width, 800px)",
    margin: "0 auto",
    paddingBottom: "5rem",
    caretColor: "var(--editor-cursor, var(--foreground))",
  },
  ".cm-tooltip.cm-tooltip-autocomplete": {
    backgroundColor: "var(--popover)",
    color: "var(--popover-foreground)",
    border: "1px solid var(--border)",
  },
  ".cm-tooltip.cm-tooltip-autocomplete > ul": { fontFamily: "inherit", fontSize: "0.85em" },
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li": { padding: "4px 8px" },
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]": {
    backgroundColor: "var(--accent)",
    color: "var(--accent-foreground)",
  },
  ".cm-completionIcon": { display: "none" },
  ".cm-completionMatchedText": { textDecoration: "none", fontWeight: "700" },
  ".cm-completionDetail": { fontStyle: "normal", color: "var(--muted-foreground)" },
  ".cm-panels": { backgroundColor: "var(--sidebar)", color: "var(--sidebar-foreground)", zIndex: "5" },
  ".cm-panels.cm-panels-top": { borderBottom: "1px solid var(--border)" },
  ".cm-panel.cm-search": { padding: "6px 32px 6px 8px", fontFamily: "var(--ui-font)", fontSize: "12px" },
  ".cm-panel.cm-search .cm-textfield": {
    fontSize: "12px",
    maxWidth: "38vw",
    padding: "4px 8px",
    border: "1px solid var(--border)",
    borderRadius: "0",
    backgroundColor: "var(--background)",
    color: "var(--foreground)",
  },
  ".cm-panel.cm-search .cm-textfield:focus": { outline: "1px solid var(--ring)" },
  ".cm-panel.cm-search .cm-button": {
    fontSize: "12px",
    padding: "4px 8px",
    border: "1px solid var(--border)",
    borderRadius: "0",
    backgroundImage: "none",
    backgroundColor: "var(--background)",
    color: "var(--foreground)",
  },
  ".cm-panel.cm-search .cm-button:hover": { backgroundColor: "var(--accent)" },
  ".cm-panel.cm-search label": { fontSize: "12px" },
  ".cm-panel.cm-search [name=close]": { fontSize: "18px", padding: "0 8px", top: "6px" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--editor-cursor, var(--foreground))" },
  ".cm-lineNumbers": { userSelect: "none", "-webkit-user-select": "none" },
  ".cm-gutters": {
    backgroundColor: "var(--editor-gutter-bg, var(--background))",
    color: "var(--editor-muted, var(--muted-foreground))",
    borderRight: "1px solid var(--editor-border, var(--border))",
  },
  ".cm-activeLine": {
    backgroundColor: "var(--editor-active-line, color-mix(in oklch, var(--muted) 50%, transparent))",
  },
  ".cm-activeLineGutter": {
    backgroundColor: "var(--editor-active-line, var(--muted))",
    color: "var(--editor-fg, var(--foreground))",
  },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground":
    {
      backgroundColor: "var(--editor-selection, color-mix(in oklch, var(--primary) 25%, transparent))",
    },
});
