import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { parseUrl, parseWiki } from "@/notes/links";
import { noteList, useNotes } from "@/notes/useNotes";

export function NoteLink({
  node: _node,
  ...props
}: ComponentProps<"a"> & { node?: unknown; "data-wiki"?: string }) {
  const { active, actions } = useNotes();
  const { "data-wiki": wiki, href, className, children, ...rest } = props;
  const link = wiki ? parseWiki(wiki) : parseUrl(href ?? "");
  if (!link || !active)
    return (
      <a href={href} className={className} {...rest}>
        {children}
      </a>
    );
  const found = noteList().resolve(link, active.path);
  return (
    <a
      {...rest}
      href="#"
      className={cn("note-link", !found && "note-link-missing", className)}
      onClick={(e) => {
        e.preventDefault();
        actions.follow(link, active.path);
      }}
    >
      {children}
    </a>
  );
}
