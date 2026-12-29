import { useState, type ReactNode } from "react";
import { CaretRightIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { minPanelWidth, type Side } from "./panelWidths";

type SidePanelProps = {
  side: Side;
  title: string;
  width: number;
  max: number;
  onResize: (pixels: number) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  docked: boolean;
  children: ReactNode;
};

export function SidePanel({
  side,
  title,
  open,
  onOpenChange,
  docked,
  children,
  width,
  max,
  onResize,
}: SidePanelProps) {
  const [drag, setDrag] = useState<{ x: number; width: number } | null>(null);
  const direction = side === "left" ? 1 : -1;
  if (!docked) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side={side} showCloseButton={false} className="gap-0 bg-sidebar text-sidebar-foreground">
          <div className="flex h-9 shrink-0 items-center border-b px-3">
            <SheetTitle>{title}</SheetTitle>
          </div>
          {children}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <aside
      style={{ width: open ? width : 0 }}
      aria-label={title}
      inert={!open}
      className={cn(
        "relative flex shrink-0 overflow-hidden bg-sidebar text-sidebar-foreground",
        !drag && "transition-[width] duration-200 ease-out motion-reduce:transition-none",
        side === "left" ? "border-r" : "justify-end border-l",
        !open && "border-0",
      )}
    >
      <div style={{ width: width - 1 }} className="flex shrink-0 flex-col">
        <div className="flex h-9 shrink-0 items-center border-b px-3">
          <h2 className="text-sm font-medium">{title}</h2>
        </div>
        {children}
      </div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={title + " width"}
        aria-valuenow={width}
        aria-valuemin={minPanelWidth}
        aria-valuemax={max}
        aria-valuetext={width + " px"}
        tabIndex={0}
        className={cn(
          "absolute inset-y-0 w-2 cursor-col-resize touch-none select-none hover:bg-primary/20 focus-visible:bg-primary/30",
          side === "left" ? "right-0" : "left-0",
        )}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          setDrag({ x: e.clientX, width });
        }}
        onPointerMove={(e) => {
          if (drag && e.currentTarget.hasPointerCapture(e.pointerId))
            onResize(drag.width + direction * (e.clientX - drag.x));
        }}
        onLostPointerCapture={() => setDrag(null)}
        onKeyDown={(e) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          e.preventDefault();
          onResize(width + direction * (e.key === "ArrowLeft" ? -8 : 8));
        }}
      />
    </aside>
  );
}

export function PanelSection({
  title,
  open,
  onOpenChange,
  children,
}: {
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <section className={cn("flex flex-col border-b", open ? "min-h-24" : "shrink-0")}>
      <h3 className="shrink-0">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => onOpenChange(!open)}
          className="flex h-8 w-full items-center gap-1.5 px-2 text-xs font-medium hover:bg-muted max-md:h-10"
        >
          <CaretRightIcon className={cn("size-3 text-muted-foreground", open && "rotate-90")} />
          {title}
        </button>
      </h3>
      {open && (
        <div data-scroll className="min-h-0 overflow-y-auto">
          {children}
        </div>
      )}
    </section>
  );
}
