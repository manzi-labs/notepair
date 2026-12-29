import { type CSSProperties, type KeyboardEvent, useRef, useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import { CaretDownIcon } from "@phosphor-icons/react";
import { PALETTES, type PaletteId, paletteVars } from "@/editor/palettes";
import { cn } from "@/lib/utils";
import { SettingRow } from "./controls";
import { setSetting, useSettings } from "./settings";
import { useIsDark } from "./useApplySettings";

const IDS = Object.keys(PALETTES) as PaletteId[];

export function PalettePicker() {
  const { editorPalette } = useSettings();
  const dark = useIsDark();
  const [open, setOpen] = useState(false);
  const current = useRef<HTMLButtonElement>(null);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    const cards = [...e.currentTarget.querySelectorAll("button")];
    const columns = getComputedStyle(e.currentTarget).gridTemplateColumns.split(" ").length;
    const from = cards.indexOf(document.activeElement as HTMLButtonElement);
    cards[from + (e.key === "ArrowDown" ? columns : -columns)]?.focus();
    e.preventDefault();
  };

  return (
    <SettingRow
      label="Colours"
      description="For the whole app, notes included. Each theme has a light and a dark version, picked by the mode above."
    >
      {(id) => (
        <Popover.Root open={open} onOpenChange={setOpen}>
          <Popover.Trigger
            aria-labelledby={`${id} ${id}-value`}
            className="flex h-7 items-center gap-2 border bg-background px-2 text-xs outline-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50"
          >
            <Swatches id={editorPalette} dark={dark} />
            <span id={`${id}-value`}>{PALETTES[editorPalette].label}</span>
            <CaretDownIcon className="size-3 text-muted-foreground" />
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner align="end" sideOffset={4} collisionPadding={8} className="z-50 outline-none">
              <Popover.Popup
                aria-labelledby={id}
                initialFocus={current}
                className="max-h-[min(28rem,var(--available-height))] w-[min(30rem,var(--available-width))] overflow-y-auto bg-popover p-2 text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-none"
              >
                <ToggleGroup
                  value={[editorPalette]}
                  onValueChange={(v) => {
                    if (v.length > 0) setSetting("editorPalette", v[0] as PaletteId);
                    setOpen(false);
                  }}
                  onKeyDown={onKeyDown}
                  aria-labelledby={id}
                  className="grid grid-cols-2 gap-2 sm:grid-cols-3"
                >
                  {IDS.map((palette) => (
                    <Toggle
                      key={palette}
                      ref={palette === editorPalette ? current : undefined}
                      value={palette}
                      className="group flex flex-col overflow-hidden border text-left outline-none focus-visible:ring-2 focus-visible:ring-ring data-[pressed]:border-primary data-[pressed]:ring-2 data-[pressed]:ring-primary"
                    >
                      <Sample id={palette} dark={dark} />
                      <span className="border-t bg-background px-2 py-1 text-xs text-muted-foreground group-data-[pressed]:text-foreground">
                        {PALETTES[palette].label}
                      </span>
                    </Toggle>
                  ))}
                </ToggleGroup>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      )}
    </SettingRow>
  );
}

function Swatches({ id, dark }: { id: PaletteId; dark: boolean }) {
  const { bg, heading, keyword, string } = PALETTES[id][dark ? "dark" : "light"];
  return (
    <span aria-hidden className="flex border">
      {[bg, heading, keyword, string].map((color, i) => (
        <span key={i} className="h-3.5 w-2.5" style={{ background: color }} />
      ))}
    </span>
  );
}

function Sample({ id, dark }: { id: PaletteId; dark: boolean }) {
  return (
    <pre
      aria-hidden
      className={cn("m-0 px-2 py-1.5 font-mono text-[11px] leading-snug", id === "notepair" && "notepair-colors")}
      style={
        {
          ...paletteVars(PALETTES[id][dark ? "dark" : "light"]),
          background: "var(--editor-bg)",
          color: "var(--editor-fg)",
        } as CSSProperties
      }
    >
      <span className="syn-heading"># Notes</span>
      {"\n"}
      <span className="syn-keyword">const</span> <span className="syn-variable">n</span>{" "}
      <span className="syn-operator">=</span> <span className="syn-number">42</span>
      {"\n"}
      <span className="syn-function">greet</span>(<span className="syn-string">"hi"</span>)
      {"\n"}
      <span className="syn-comment">// done</span>
    </pre>
  );
}
