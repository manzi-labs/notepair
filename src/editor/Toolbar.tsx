import { Fragment } from "react";
import type { EditorView } from "@codemirror/view";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { toolbarGroups, type ToolbarItem } from "./toolbarItems";
import { HeadingMenu } from "./HeadingMenu";

function ToolbarButton({ item, view }: { item: ToolbarItem; view: EditorView | null }) {
  const ItemIcon = item.icon;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className="rounded-full"
            aria-label={item.title}
            disabled={!view}
            onMouseDown={(e) => {
              e.preventDefault();
              if (view) item.run(view);
            }}
            onClick={(e) => {
              if (e.detail === 0 && view) item.run(view);
            }}
          />
        }
      >
        <ItemIcon />
      </TooltipTrigger>
      <TooltipContent side="top">{item.title}</TooltipContent>
    </Tooltip>
  );
}

type ToolbarProps = {
  view: EditorView | null;
  visible: boolean;
  onMenuOpenChange: (open: boolean) => void;
};

export function Toolbar({ view, visible, onMenuOpenChange }: ToolbarProps) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center px-4">
      <div
        role="toolbar"
        aria-label="Formatting"
        className={cn(
          "pointer-events-auto flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border bg-popover/90 px-2 py-1 shadow-lg backdrop-blur",
          "transition-[opacity,translate,visibility] duration-200 ease-out motion-reduce:transition-none",
          !visible && "invisible translate-y-3 opacity-0 delay-75",
        )}
      >
        <HeadingMenu view={view} onOpenChange={onMenuOpenChange} />
        {toolbarGroups.map((group, gi) => (
          <Fragment key={gi}>
            <Separator orientation="vertical" className="mx-1 h-5 self-center" />
            {group.map((item) => (
              <ToolbarButton key={item.id} item={item} view={view} />
            ))}
          </Fragment>
        ))}
      </div>
    </div>
  );
}
