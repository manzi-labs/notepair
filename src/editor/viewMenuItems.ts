import {
  type Icon,
  LinkSimpleIcon, ListBulletsIcon, CodeIcon, BookOpenIcon, GraphIcon,
  PushPinIcon, BookmarkSimpleIcon,
  PencilLineIcon, FolderSimpleIcon, GitMergeIcon,
  MagnifyingGlassIcon, SwapIcon,
  CopyIcon, ArrowSquareOutIcon, FilePdfIcon,
  TrashIcon, FilePlusIcon, ClockCounterClockwiseIcon,
} from "@phosphor-icons/react";

export type ViewMenuItem = {
  id: string;
  label: string;
  icon: Icon;
  kind?: "action" | "source-mode" | "reading-view" | "outline" | "backlinks" | "graph";
  items?: ViewMenuItem[];
  mobileOnly?: boolean;
  desktopOnly?: boolean;
  destructive?: boolean;
};

export const viewMenuGroups: ViewMenuItem[][] = [
  [
    { id: "outline",         label: "Outline",                 icon: ListBulletsIcon, kind: "outline", mobileOnly: true },
    { id: "backlinks",       label: "Backlinks in document",   icon: LinkSimpleIcon, kind: "backlinks" },
    { id: "history",         label: "History",                 icon: ClockCounterClockwiseIcon },
    { id: "source-mode",     label: "Source mode",             icon: CodeIcon,     kind: "source-mode" },
    { id: "reading-view",    label: "Reading view",            icon: BookOpenIcon, kind: "reading-view", mobileOnly: true },
  ],
  [
    { id: "pin",             label: "Pin",                     icon: PushPinIcon },
    { id: "bookmark",        label: "Bookmark",                icon: BookmarkSimpleIcon },
  ],
  [
    { id: "rename",          label: "Rename…",                 icon: PencilLineIcon },
    { id: "move",            label: "Move file to…",           icon: FolderSimpleIcon },
    { id: "merge",           label: "Merge entire file with…", icon: GitMergeIcon },
  ],
  [
    { id: "template",        label: "Insert template…",        icon: FilePlusIcon },
    { id: "find",            label: "Find…",                   icon: MagnifyingGlassIcon },
    { id: "replace",         label: "Replace…",                icon: SwapIcon },
  ],
  [
    { id: "copy-path",       label: "Copy path",               icon: CopyIcon },
    { id: "linked-view",     label: "Open linked view",        icon: ArrowSquareOutIcon, desktopOnly: true, items: [
      { id: "linked-outline",   label: "Outline",              icon: ListBulletsIcon, kind: "outline" },
      { id: "linked-backlinks", label: "Backlinks",            icon: LinkSimpleIcon, kind: "backlinks" },
      { id: "linked-graph",     label: "Graph view",           icon: GraphIcon, kind: "graph" },
    ] },
    { id: "export-pdf",      label: "Export to PDF…",          icon: FilePdfIcon, desktopOnly: true },
  ],
  [
    { id: "delete",          label: "Delete file",             icon: TrashIcon, destructive: true },
  ],
];
