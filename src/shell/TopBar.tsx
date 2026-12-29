import type { RefObject } from "react";
import { CalendarBlankIcon, ClockCounterClockwiseIcon, GearSixIcon, GraphIcon, SidebarSimpleIcon } from "@phosphor-icons/react";
import { BarButton } from "./BarButton";
import { SearchBar } from "./SearchBar";

type TopBarProps = {
  isDesktop: boolean;
  searchRef: RefObject<HTMLInputElement | null>;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onToggleGraph?: () => void;
  onToggleHistory?: () => void;
  onOpenToday?: () => void;
  onOpenSettings: () => void;
};

export function TopBar({
  isDesktop,
  searchRef,
  onToggleLeft,
  onToggleRight,
  onToggleGraph,
  onToggleHistory,
  onOpenToday,
  onOpenSettings,
}: TopBarProps) {
  return (
    <header className="flex h-10 shrink-0 items-center gap-2 border-b bg-sidebar px-1">
      <BarButton label="Toggle left panel (Ctrl+\)" onClick={onToggleLeft}>
        <SidebarSimpleIcon />
      </BarButton>

      <div className="flex min-w-0 flex-1 justify-center">{isDesktop && <SearchBar inputRef={searchRef} />}</div>

      {onOpenToday && (
        <BarButton label="Today's note (Ctrl+Shift+D)" onClick={onOpenToday}>
          <CalendarBlankIcon />
        </BarButton>
      )}
      {onToggleHistory && (
        <BarButton label="History" onClick={onToggleHistory}>
          <ClockCounterClockwiseIcon />
        </BarButton>
      )}
      {onToggleGraph && (
        <BarButton label="Graph view (Ctrl+G)" onClick={onToggleGraph}>
          <GraphIcon />
        </BarButton>
      )}
      <BarButton label="Settings (Ctrl+,)" onClick={onOpenSettings}>
        <GearSixIcon />
      </BarButton>
      {isDesktop && (
        <BarButton label="Toggle right panel" onClick={onToggleRight}>
          <SidebarSimpleIcon className="-scale-x-100" />
        </BarButton>
      )}
    </header>
  );
}
