import { actions, preview, useNotes, visitedNote } from "@/notes/useNotes";
import { Fragment, type ReactNode } from "react";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BookOpenIcon,
  CalendarBlankIcon,
  ClockCounterClockwiseIcon,
  DotsThreeVerticalIcon,
  GearSixIcon,
  GraphIcon,
  ListIcon,
  PencilSimpleIcon,
  SidebarSimpleIcon,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { EditMode } from "./viewMode";
import { viewMenuGroups, type ViewMenuItem } from "./viewMenuItems";

type ViewState = {
  editMode: EditMode;
  reading: boolean;
  onEditModeChange: (mode: EditMode) => void;
  onToggleReading: () => void;
  onOpenSection: (section: "outline" | "backlinks") => void;
  onFind: (replace: boolean) => void;
  onPrint: () => void;
};

export type MobileNav = {
  onOpenFiles: () => void;
  onOpenGraph: () => void;
  onOpenHistory: () => void;
  onOpenToday: () => void;
  onOpenSettings: () => void;
};

const itemActions: Record<string, (path: string) => void> = {
  bookmark: actions.toggleBookmark,
  rename: actions.renameActive,
  move: () => actions.patch({ dialog: "move" }),
  merge: () => actions.patch({ dialog: "merge" }),
  history: actions.noteHistory,
  template: () => actions.patch({ dialog: "template" }),
  "copy-path": () => actions.copyPath(),
  delete: (path) => actions.patch({ confirm: { kind: "remove", path } }),
};

function ViewMenuEntry({ item, ...state }: ViewState & { item: ViewMenuItem }) {
  const { editMode, reading, onEditModeChange, onToggleReading, onOpenSection, onFind, onPrint } = state;
  const { active, settings } = useNotes();

  if (item.items) {
    const ItemIcon = item.icon;
    return (
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>
          <ItemIcon />
          {item.label}
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          {item.items.map((sub) => (
            <ViewMenuEntry key={sub.id} item={sub} {...state} />
          ))}
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    );
  }

  if (item.kind === "source-mode") {
    const ItemIcon = item.icon;
    return (
      <DropdownMenuCheckboxItem
        checked={editMode === "source"}
        onCheckedChange={(checked) => onEditModeChange(checked ? "source" : "live")}
      >
        <ItemIcon />
        {item.label}
      </DropdownMenuCheckboxItem>
    );
  }

  if (item.kind === "reading-view") {
    const ItemIcon = reading ? PencilSimpleIcon : BookOpenIcon;
    return (
      <DropdownMenuItem onClick={onToggleReading}>
        <ItemIcon />
        {reading ? "Editing view" : "Reading view"}
      </DropdownMenuItem>
    );
  }

  const ItemIcon = item.icon;
  const { kind } = item;
  const viewActions: Record<string, () => void> = {
    pin: () => actions.togglePin(),
    find: () => onFind(false),
    replace: () => onFind(true),
    "export-pdf": onPrint,
  };
  const click =
    kind === "graph"
      ? actions.toggleGraph
      : kind === "outline" || kind === "backlinks"
        ? () => onOpenSection(kind)
        : viewActions[item.id];
  const label =
    item.id === "pin" && active?.pinned
      ? "Unpin"
      : item.id === "bookmark" && active && settings.bookmarks.includes(active.path)
        ? "Remove bookmark"
        : item.label;
  return (
    <DropdownMenuItem
      disabled={(!click && preview) || (item.id === "template" && reading)}
      onClick={click ?? (() => active && itemActions[item.id](active.path))}
      variant={item.destructive ? "destructive" : "default"}
    >
      <ItemIcon />
      {label}
    </DropdownMenuItem>
  );
}

function ViewMenuGroups({ groups, ...state }: ViewState & { groups: ViewMenuItem[][] }) {
  return groups.map((group, gi) => (
    <Fragment key={gi}>
      {gi > 0 && <DropdownMenuSeparator />}
      {group.map((item) => (
        <ViewMenuEntry key={item.id} item={item} {...state} />
      ))}
    </Fragment>
  ));
}

const desktopGroups = viewMenuGroups.map((group) => group.filter((item) => !item.mobileOnly));
const mobileGroups = viewMenuGroups.map((group) => group.filter((item) => !item.desktopOnly));

function ViewMenu(state: ViewState) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="More options" />}>
        <DotsThreeVerticalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <ViewMenuGroups groups={desktopGroups} {...state} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SaveButton() {
  const { active } = useNotes();
  if (!active || active.saved === active.doc) return null;
  return (
    <Button variant="ghost" size="sm" onClick={actions.save} title="Unsaved changes (Ctrl/Cmd+S)">
      ● Save
    </Button>
  );
}

export function MobileHeader({ title, nav, children }: { title?: string; nav: MobileNav; children?: ReactNode }) {
  return (
    <header className="flex h-11 shrink-0 items-center gap-1 border-b px-1">
      <Button variant="ghost" size="icon-lg" aria-label="Files" onClick={nav.onOpenFiles}>
        <SidebarSimpleIcon />
      </Button>
      <h1 className="min-w-0 flex-1 truncate text-center text-sm font-medium">{title}</h1>
      <SaveButton />
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon-lg" aria-label="Menu" />}>
          <ListIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {children}
          {!preview && (
            <DropdownMenuItem onClick={nav.onOpenToday}>
              <CalendarBlankIcon />
              Today's note
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={nav.onOpenGraph}>
            <GraphIcon />
            Graph view
          </DropdownMenuItem>
          <DropdownMenuItem onClick={nav.onOpenHistory}>
            <ClockCounterClockwiseIcon />
            Vault history
          </DropdownMenuItem>
          <DropdownMenuItem onClick={nav.onOpenSettings}>
            <GearSixIcon />
            Settings
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}

export function MobileViewItems(state: ViewState) {
  return (
    <>
      <ViewMenuGroups groups={mobileGroups} {...state} />
      <DropdownMenuSeparator />
    </>
  );
}

export function ViewHeader({ title, ...state }: ViewState & { title: string }) {
  useNotes();
  const ToggleIcon = state.reading ? PencilSimpleIcon : BookOpenIcon;
  const toggleLabel = state.reading
    ? "Switch to editing view (Ctrl+E)"
    : "Switch to reading view (Ctrl+E)";

  return (
    <header className="flex h-10 shrink-0 items-center gap-1 border-b px-2">
      <Button variant="ghost" size="icon-sm" disabled={visitedNote(-1) < 0} aria-label="Navigate back" onClick={() => actions.step(-1)}>
        <ArrowLeftIcon />
      </Button>
      <Button variant="ghost" size="icon-sm" disabled={visitedNote(1) < 0} aria-label="Navigate forward" onClick={() => actions.step(1)}>
        <ArrowRightIcon />
      </Button>

      <h1 className="min-w-0 flex-1 truncate text-center text-sm font-medium">{title}</h1>

      <SaveButton />

      <div className="flex items-center">
        <Tooltip>
          <TooltipTrigger
            render={
              <Button variant="ghost" size="icon-sm" aria-label={toggleLabel} onClick={state.onToggleReading} />
            }
          >
            <ToggleIcon />
          </TooltipTrigger>
          <TooltipContent side="bottom">{toggleLabel}</TooltipContent>
        </Tooltip>
        <ViewMenu {...state} />
      </div>
    </header>
  );
}
