import { useEffect, useRef } from "react";
import { PlusIcon, PushPinIcon, XIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import type { Note, NoteActions } from "@/notes/useNotes";
import { BarButton } from "./BarButton";

type TabBarProps = {
  tabs: Note[];
  activeId: string | null;
  actions: NoteActions;
};

export function TabBar({ tabs, activeId, actions }: TabBarProps) {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>('[aria-selected="true"]')
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeId, tabs.length]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    actions.cycle(e.key === "ArrowRight" ? 1 : -1);
    requestAnimationFrame(() =>
      listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus(),
    );
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label="Open notes"
      onKeyDown={onKeyDown}
      className="flex min-w-0 overflow-x-auto [scrollbar-width:none]"
    >
      {tabs.map((tab) => {
        const active = tab.id === activeId;
        return (
          <div
            key={tab.id}
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            title={tab.title}
            onClick={() => actions.activate(tab.id)}
            onAuxClick={(e) => e.button === 1 && actions.close(tab.id)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") actions.activate(tab.id);
            }}
            className={cn(
              "group relative flex w-44 min-w-24 shrink cursor-default items-center gap-1 border-r pl-3 pr-1 text-xs select-none outline-none",
              "focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset",
              active
                ? "bg-background text-foreground"
                : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
            )}
          >
            {active && <span className="absolute inset-x-0 top-0 h-0.5 bg-primary" />}
            <span className="flex-1 truncate">{tab.failure?"! ":tab.saved!==tab.doc?"● ":""}{tab.title}</span>
            <button
              type="button"
              tabIndex={-1}
              aria-label={`${tab.pinned ? "Unpin" : "Close"} ${tab.title}`}
              onClick={(e) => {
                e.stopPropagation();
                if (tab.pinned) actions.togglePin(tab.id);
                else actions.close(tab.id);
              }}
              className={cn(
                "grid size-5 shrink-0 place-items-center hover:bg-muted",
                active || tab.pinned ? "opacity-100" : "opacity-0 group-hover:opacity-100",
              )}
            >
              {tab.pinned ? <PushPinIcon className="size-3" /> : <XIcon className="size-3" />}
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function TabRow(props: TabBarProps) {
  return (
    <div className="flex h-9 shrink-0 items-stretch border-b bg-sidebar">
      <TabBar {...props} />
      <div className="flex items-center px-1">
        <BarButton label="New note (Ctrl+T)" onClick={props.actions.newNote}>
          <PlusIcon />
        </BarButton>
      </div>
    </div>
  );
}
