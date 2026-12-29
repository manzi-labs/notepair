import { cn } from "@/lib/utils";
import { useNotes } from "@/notes/useNotes";
import { SearchSheet } from "./SearchSheet";
import { TabSwitcher } from "./TabSwitcher";

export function MobileDock({ hidden }: { hidden: boolean }) {
  const { tabs, active, actions } = useNotes();
  return (
    <div
      inert={hidden}
      className={cn(
        "absolute bottom-4 left-4 z-10 flex items-center gap-1 rounded-full border bg-popover/90 p-1 shadow-lg backdrop-blur",
        "transition-[opacity,translate] duration-200 ease-out motion-reduce:transition-none",
        hidden ? "translate-y-3 opacity-0" : "delay-100",
      )}
    >
      <SearchSheet />
      <TabSwitcher tabs={tabs} activeId={active?.id ?? null} actions={actions} />
    </div>
  );
}
