import { useCallback, useEffect, useRef, useState } from "react";
import { FileBrowser } from "@/notes/FileBrowser";
import { ConfirmDialog } from "@/notes/ConfirmDialog";
import { UpdateLinksDialog } from "@/notes/UpdateLinksDialog";
import { VaultDialog, Welcome } from "@/notes/VaultDialog";
import { flushNotes, start, preview } from "@/notes/useNotes";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { GraphView } from "@/graph/GraphView";
import { HistoryView } from "@/history/HistoryView";
import { useSettings } from "@/settings/settings";
import { EditorPage } from "@/pages/EditorPage";
import { useNotes } from "@/notes/useNotes";
import type { CursorInfo } from "@/editor/cursorInfo";
import { type PageId, SettingsDialog } from "@/settings/SettingsDialog";
import { useApplySettings } from "@/settings/useApplySettings";
import type { Side } from "./panelWidths";
import { BacklinksPanel } from "./BacklinksPanel";
import { OutlinePanel } from "./OutlinePanel";
import { PanelSection, SidePanel } from "./SidePanel";
import { TabRow } from "./TabBar";
import { StatusBar } from "./StatusBar";
import { TopBar } from "./TopBar";
import { useIsDesktop } from "./useMediaQuery";
import { PanelContext, usePanelWidths } from "./usePanelWidths";

const PANELS_KEY = "notepair:panels";
const SECTIONS_KEY = "notepair:sections";

function useStored<T extends Record<string, boolean>>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      return { ...fallback, ...JSON.parse(localStorage.getItem(key) ?? "{}") };
    } catch {
      return fallback;
    }
  });
  useEffect(() => localStorage.setItem(key, JSON.stringify(value)), [key, value]);
  return [value, setValue] as const;
}

export function AppShell() {
  const { tabs, active, actions, vault, draft, dialog, relink, confirm, graph, history, registry, error } = useNotes();
  const { dailyVault, dailyOnStart, dailyName, dailyTemplate } = useSettings();
  const daily = { vault: dailyVault, name: dailyName, template: dailyTemplate };
  const [discard, setDiscard] = useState<string>();
  const [settingsPage, setSettingsPage] = useState<PageId>();
  useEffect(() => {
    start(dailyOnStart ? daily : undefined);
    if (preview) return;
    const unlisten = getCurrentWindow().onCloseRequested(async (event) => {
      try {
        await flushNotes();
      } catch {
        event.preventDefault();
      }
    });
    const unwatch = listen<string>("vault-changed", actions.refresh);
    window.addEventListener("focus", actions.refresh);
    const background = () => {
      if (document.hidden) void flushNotes().catch(() => {});
    };
    document.addEventListener("visibilitychange", background);
    return () => {
      void unlisten.then((fn) => fn());
      void unwatch.then((fn) => fn());
      window.removeEventListener("focus", actions.refresh);
      document.removeEventListener("visibilitychange", background);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the daily settings only matter at the start
  }, [actions]);
  const isDesktop = useIsDesktop();
  const panels = usePanelWidths();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  useApplySettings();
  const [cursor, setCursor] = useState<CursorInfo | null>(null);

  const [docked, setDocked] = useStored<Record<Side, boolean>>(PANELS_KEY, { left: true, right: false });
  const [drawer, setDrawer] = useState<Side | null>(null);

  const [sections, setSections] = useStored<Record<"outline" | "backlinks", boolean>>(SECTIONS_KEY, { outline: true, backlinks: true });
  const [readingFrom, setReadingFrom] = useState(0);

  const openSettings = useCallback((page?: PageId) => {
    setDrawer(null);
    setSettingsPage(page);
    setSettingsOpen(true);
  }, []);
  const openToday = () => {
    if (registry.vaults.some((v) => v.id === dailyVault)) actions.openDaily(daily);
    else openSettings("vaults");
  };
  const openFilesSettings = useCallback(() => openSettings("files"), [openSettings]);
  const togglePanel = (side: Side) => {
    if (isDesktop) setDocked((d) => ({ ...d, [side]: !d[side] }));
    else setDrawer((d) => (d === side ? null : side));
  };

  useEffect(() => setDiscard(undefined), [active?.doc]);

  const panelProps = (side: Side) => ({
    ...panels.controls(side),
    side,
    docked: isDesktop,
    open: isDesktop ? docked[side] : drawer === side,
    onOpenChange: (open: boolean) => {
      if (isDesktop) setDocked((d) => ({ ...d, [side]: open }));
      else setDrawer(open ? side : null);
    },
  });

  useEffect(() => {
    setDrawer(null);
    setDiscard(undefined);
  }, [active?.id, graph, history]);

  useEffect(() => {
    if (draft) {
      if (isDesktop) setDocked((d) => ({ ...d, left: true }));
      else setDrawer("left");
    }
  }, [draft, isDesktop]);
  useEffect(() => {
    if (dialog) {
      setDrawer(null);
      setSettingsOpen(false);
    }
  }, [dialog]);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (dialog || settingsOpen || draft || relink || confirm) return;
      if ((key === "t" || key === "n") && !e.shiftKey) actions.newNote();
      else if (key === "s") actions.save();
      else if (key === "o" && !preview) actions.patch({ dialog: vault ? "open" : "manage" });
      else if (key === "w" && !e.shiftKey) {
        if (active) actions.close(active.id);
      } else if (key === "tab") actions.cycle(e.shiftKey ? -1 : 1);
      else if (key === "g" && !e.shiftKey && !welcome) actions.toggleGraph();
      else if (key === "d" && e.shiftKey && !preview) openToday();
      else if (key === "f" && e.shiftKey && isDesktop) searchRef.current?.select();
      else if (key === "\\") togglePanel("left");
      else if (key === ",") setSettingsOpen(true);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const welcome = !vault && !preview;

  return (
    <PanelContext.Provider value={isDesktop ? panels.dimensions : null}>
      <div className="flex h-screen flex-col bg-background text-foreground">
        {(isDesktop || welcome) && (
          <TopBar
            isDesktop={isDesktop}
            searchRef={searchRef}
            onToggleLeft={() => togglePanel("left")}
            onToggleRight={() => togglePanel("right")}
            onToggleGraph={welcome ? undefined : actions.toggleGraph}
            onToggleHistory={welcome ? undefined : actions.toggleHistory}
            onOpenToday={preview ? undefined : openToday}
            onOpenSettings={() => openSettings()}
          />
        )}
        <div className="flex min-h-0 flex-1">
          <SidePanel title="Files" {...panelProps("left")}>
            <FileBrowser preferences={openFilesSettings} />
          </SidePanel>

          <div className="flex min-w-0 flex-1 flex-col">
            {isDesktop && <TabRow tabs={tabs} activeId={active?.id ?? null} actions={actions} />}
            {error && !dialog && (
              <div
                role="alert"
                className="flex items-center justify-between gap-3 border-b p-2 text-xs text-destructive"
              >
                <span className="break-all">{error}</span>
                <button onClick={() => actions.patch({ error: undefined })}>Dismiss</button>
              </div>
            )}
            {active && active.failure && (
              <div className="flex items-center gap-3 border-b px-3 py-1 text-xs">
                <span className="mr-auto text-muted-foreground">Save failed</span>
                <button
                  onClick={() => {
                    if (discard === active.id) {
                      actions.reload(active.path);
                      setDiscard(undefined);
                    } else setDiscard(active.id);
                  }}
                >
                  {discard === active.id ? "Discard edits and reload?" : "Reload from disk"}
                </button>
                <button onClick={actions.save}>Retry</button>
              </div>
            )}
            {welcome ? (
              <Welcome />
            ) : (
              <div className="relative flex min-h-0 flex-1">
                <div inert={graph || !!history} className="flex min-w-0 flex-1">
                  <EditorPage
                    key={vault?.id}
                    note={active}
                    onNewNote={actions.newNote}
                    onOpenSection={(section) => {
                      setSections((s) => ({ ...s, [section]: true }));
                      panelProps("right").onOpenChange(true);
                    }}
                    onSectionChange={setReadingFrom}
                    onCursorChange={setCursor}
                    mobile={
                      isDesktop
                        ? undefined
                        : {
                            onOpenFiles: () => togglePanel("left"),
                            onOpenGraph: actions.toggleGraph,
                            onOpenHistory: actions.toggleHistory,
                            onOpenToday: openToday,
                            onOpenSettings: () => openSettings(),
                          }
                    }
                  />
                </div>
                {graph && <GraphView mobile={!isDesktop} />}
                {history && <HistoryView mobile={!isDesktop} />}
              </div>
            )}
          </div>

          <SidePanel title="Details" {...panelProps("right")}>
            <div className="flex min-h-0 flex-1 flex-col">
              <PanelSection
                title="Outline"
                open={sections.outline}
                onOpenChange={(outline) => setSections((s) => ({ ...s, outline }))}
              >
                <OutlinePanel position={cursor?.pos ?? readingFrom} onJump={() => setDrawer(null)} />
              </PanelSection>
              <PanelSection
                title="Backlinks"
                open={sections.backlinks}
                onOpenChange={(backlinks) => setSections((s) => ({ ...s, backlinks }))}
              >
                <BacklinksPanel />
              </PanelSection>
            </div>
          </SidePanel>
        </div>
        <StatusBar note={active} cursor={cursor} onOpenDevices={() => openSettings("devices")} />
        <SettingsDialog
          key={settingsPage ?? ""}
          initialPage={settingsPage}
          open={settingsOpen}
          onOpenChange={(open) => {
            setSettingsOpen(open);
            if (!open) setSettingsPage(undefined);
          }}
        />
        {dialog && <VaultDialog key={dialog} />}
        <UpdateLinksDialog />
        <ConfirmDialog />
      </div>
    </PanelContext.Provider>
  );
}
