import { parent, stem } from "@/notes/files";
import { useBacklinks, useNotes } from "@/notes/useNotes";

export function BacklinksPanel() {
  const { active, actions } = useNotes();
  const notes = useBacklinks(active?.path);
  if (!notes.length)
    return (
      <p className="px-3 py-2 text-xs text-muted-foreground">
        {active ? "No other notes link here yet." : "No open note."}
      </p>
    );
  return (
    <ul className="py-1">
      {notes.map(({ path, lines }) => (
        <li key={path}>
          <button
            type="button"
            title={path}
            onClick={() => actions.open(path)}
            className="flex w-full flex-col gap-1 px-3 py-2 text-left hover:bg-muted"
          >
            <span className="flex w-full items-baseline gap-2">
              <span className="truncate text-sm">{stem(path)}</span>
              <span className="min-w-0 truncate text-xs text-muted-foreground">{parent(path)}</span>
            </span>
            {lines.map((line) => (
              <span key={line} className="line-clamp-3 text-xs break-words text-muted-foreground">
                {line}
              </span>
            ))}
          </button>
        </li>
      ))}
    </ul>
  );
}
