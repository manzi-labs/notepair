import { useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { PlusIcon, PushPinIcon, XIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Note, NoteActions } from "@/notes/useNotes";

type TabSwitcherProps = {
  tabs: Note[];
  activeId: string | null;
  actions: NoteActions;
};

export function TabSwitcher({ tabs, activeId, actions }: TabSwitcherProps) {
  const [open, setOpen] = useState(false);

  const pick = (id: string) => {
    actions.activate(id);
    setOpen(false);
  };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        render={
          <Button
            variant="ghost"
            size="icon-lg"
            className="rounded-full"
            aria-label={`Show ${tabs.length} open tabs`}
          />
        }
      >
        <span className="grid size-[18px] place-items-center rounded-[3px] border-[1.5px] border-current text-[10px] font-semibold leading-none">
          {tabs.length > 99 ? ":D" : tabs.length}
        </span>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Popup
          className={cn(
            "fixed inset-0 z-50 flex flex-col bg-sidebar text-sidebar-foreground outline-none",
            "transition-[opacity,scale] duration-200 ease-out motion-reduce:transition-none",
            "data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0",
          )}
        >
          <header className="flex h-12 shrink-0 items-center gap-1 border-b px-2">
            <Dialog.Title className="flex-1 px-2 text-sm font-medium">
              {tabs.length} {tabs.length === 1 ? "tab" : "tabs"}
            </Dialog.Title>
            <Button
              variant="ghost"
              size="icon"
              aria-label="New note"
              onClick={() => {
                actions.newNote();
                setOpen(false);
              }}
            >
              <PlusIcon />
            </Button>
            <Dialog.Close render={<Button variant="ghost">Done</Button>} />
          </header>

            <ul className="grid flex-1 auto-rows-min grid-cols-2 gap-3 overflow-y-auto p-3">
              {tabs.map((tab, i) => (
                <li
                  key={tab.id}
                  className="relative animate-in fill-mode-both fade-in slide-in-from-bottom-4 motion-reduce:animate-none"
                  style={{ animationDelay: `${i * 30}ms` }}
                >
                  <button
                    type="button"
                    onClick={() => pick(tab.id)}
                    className={cn(
                      "flex aspect-[3/4] w-full flex-col overflow-hidden border bg-background text-left",
                      tab.id === activeId && "ring-2 ring-primary",
                    )}
                  >
                    <span className="truncate border-b py-2 pl-2 pr-8 text-xs font-medium">{tab.failure?"! ":tab.saved!==tab.doc?"● ":""}{tab.title}</span>
                    <span className="line-clamp-[12] whitespace-pre-wrap p-2 text-[10px] leading-snug text-muted-foreground">
                      {tab.doc}
                    </span>
                  </button>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`${tab.pinned ? "Unpin" : "Close"} ${tab.title}`}
                    onClick={() => (tab.pinned ? actions.togglePin(tab.id) : actions.close(tab.id))}
                    className="absolute right-1 top-1"
                  >
                    {tab.pinned ? <PushPinIcon /> : <XIcon />}
                  </Button>
                </li>
              ))}
            </ul>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
