import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";
import { MagnifyingGlassIcon, XIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { filterGraph } from "@/notes/graph";
import { useGraph, useNotes } from "@/notes/useNotes";
import { SettingSelect, SettingSwitch } from "@/settings/controls";
import { setSetting, useSettings } from "@/settings/settings";
import { useIsDark } from "@/settings/useApplySettings";
import { GraphCanvas } from "./graphCanvas";

function Toggle({ checked, onChange, children }: { checked: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-3">
      <span id={id}>{children}</span>
      <SettingSwitch checked={checked} onCheckedChange={onChange} labelledBy={id} />
    </div>
  );
}

export function GraphView({ mobile }: { mobile: boolean }) {
  const { draft, vault, actions } = useNotes();
  const [name, setName] = useState("");
  const [unlinked, setUnlinked] = useState(true);
  const [missing, setMissing] = useState(true);
  const graph = useGraph();
  const shown = useMemo(() => filterGraph(graph, { name, unlinked, missing }), [graph, name, unlinked, missing]);

  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef<GraphCanvas | null>(null);
  useEffect(() => {
    drawing.current = new GraphCanvas(canvas.current!, ({ id, missing }) => {
      if (missing) actions.follow(missing.link, missing.from);
      else actions.open(id);
    });
    root.current?.focus(); // so typing doesn't go to the note underneath
    return () => drawing.current?.destroy();
  }, [vault?.id, actions]);
  useEffect(() => drawing.current?.setGraph(shown), [shown, vault?.id]);
  useEffect(() => drawing.current?.refit(), [name, unlinked, missing]);

  const dark = useIsDark();
  const { editorPalette, uiFont, uiFontCustom, graphColor } = useSettings();
  useEffect(() => drawing.current?.recolor(), [dark, editorPalette, uiFont, uiFontCustom]);
  useEffect(() => drawing.current?.setColorBy(graphColor), [graphColor, vault?.id]);
  const colorLabel = useId();

  // Capture: a dialog or menu that Escape closes is still there to be seen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || draft || document.querySelector("[role=dialog], [role=menu], [role=combobox][aria-expanded=true]")) return;
      e.preventDefault();
      if (name) setName("");
      else actions.patch({ graph: false });
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [name, draft, actions]);

  return (
    <section
      ref={root}
      tabIndex={-1}
      aria-label="Graph view"
      className="absolute inset-0 z-20 flex flex-col bg-background outline-none"
    >
      <header className={mobile ? "flex h-11 shrink-0 items-center border-b px-1" : "flex h-10 shrink-0 items-center border-b px-2"}>
        <span className={mobile ? "w-9" : "w-7"} />
        <h1 className="min-w-0 flex-1 truncate text-center text-sm font-medium">Graph view</h1>
        <Button
          variant="ghost"
          size={mobile ? "icon-lg" : "icon-sm"}
          aria-label="Close graph view"
          onClick={() => actions.patch({ graph: false })}
        >
          <XIcon />
        </Button>
      </header>
      <div className="relative min-h-0 flex-1">
        <canvas
          ref={canvas}
          role="img"
          aria-label={`${shown.nodes.length} notes, ${shown.links.length} links`}
          className="absolute inset-0 size-full touch-none"
        />
        {!shown.nodes.length && (
          <p className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-muted-foreground">
            {graph.nodes.length ? "No notes match." : "No notes yet."}
          </p>
        )}
        <div className="absolute top-3 left-3 flex w-52 flex-col gap-2 border bg-popover/90 p-2 text-xs text-popover-foreground backdrop-blur">
          <div className="relative flex h-7 items-center">
            <MagnifyingGlassIcon className="pointer-events-none absolute left-2 size-3.5 text-muted-foreground" />
            <input
              type="search"
              aria-label="Filter notes"
              placeholder="Filter notes…"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-full w-full border bg-background pr-2 pl-7 text-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50"
            />
          </div>
          <Toggle checked={unlinked} onChange={setUnlinked}>
            Notes without links
          </Toggle>
          <Toggle checked={missing} onChange={setMissing}>
            Missing notes
          </Toggle>
          <div className="flex items-center justify-between gap-3">
            <span id={colorLabel}>Colour by</span>
            <SettingSelect
              labelledBy={colorLabel}
              value={graphColor}
              onValueChange={(v) => setSetting("graphColor", v)}
              options={[
                { value: "none", label: "None" },
                { value: "backlinks", label: "Backlinks" },
                { value: "links", label: "Links" },
              ]}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
