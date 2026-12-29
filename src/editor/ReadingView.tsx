import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useSettings } from "@/settings/settings";
import { authorCount, onAuthors, writtenBy } from "@/sync/authors";
import type { LiveNote } from "@/sync/liveNote";
import { CodeBlock } from "./CodeBlock";
import { deviceRemark } from "./deviceRemark";
import { NoteLink } from "./NoteLink";
import { sameHeading } from "./wikilinks";
import { wikiRemark } from "./wikiRemark";

export const components = { code: CodeBlock, a: NoteLink };
export const plugins = [remarkGfm, wikiRemark];

function usePlugins(markdown: string, live?: LiveNote) {
  const { markReading } = useSettings();
  const doc = markReading ? live?.doc : undefined;
  const authors = useSyncExternalStore(
    (notify) => (doc ? onAuthors(doc, notify) : () => {}),
    () => (doc ? authorCount(doc) : 0),
  );
  return useMemo(
    () => (doc ? [...plugins, deviceRemark(writtenBy(doc))] : plugins),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [doc, markdown, authors],
  );
}

type ReadingViewProps = {
  markdown: string;
  live?: LiveNote;
  jump?: string | number;
  onJumped: () => void;
  onSectionChange: (from: number) => void;
};

const start = ({ dataset }: HTMLElement) => Number(dataset.from ?? dataset.block);

export function ReadingView({ markdown, live, jump, onJumped, onSectionChange }: ReadingViewProps) {
  const remarkPlugins = usePlugins(markdown, live);
  const root = useRef<HTMLDivElement>(null);
  const jumpedTo = useRef(-1);
  const headings = () => [...(root.current?.querySelectorAll<HTMLElement>("[data-from]") ?? [])];

  const reportSection = () => {
    const { top } = root.current!.getBoundingClientRect();
    const passed = headings().filter((h, i) => !i || h.getBoundingClientRect().top < top + 48);
    onSectionChange(passed.length ? start(passed[passed.length - 1]) : 0);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(reportSection, [markdown]);

  useEffect(() => {
    if (jump === undefined) return;
    const found =
      typeof jump === "string"
        ? headings().find((h) => sameHeading(h.textContent ?? "", jump))
        : [...root.current!.querySelectorAll<HTMLElement>("[data-from], [data-block]")]
            .filter((block) => start(block) <= jump)
            .pop();
    if (found) {
      found.scrollIntoView();
      jumpedTo.current = root.current!.scrollTop;
      onSectionChange(start(found));
    }
    onJumped();
  }, [jump, onJumped, onSectionChange]);

  return (
    <div
      ref={root}
      onScroll={(e) => {
        if (e.currentTarget.scrollTop !== jumpedTo.current) reportSection();
      }}
      className="reading-view min-h-0 flex-1 overflow-y-auto"
    >
      <article
        className="prose mx-auto px-6 py-8 max-md:pb-20"
        style={{
          fontFamily: "var(--editor-font, inherit)",
          fontSize: "var(--editor-font-size, 16px)",
          lineHeight: "var(--editor-line-height, 1.6)",
          maxWidth: "var(--editor-max-width, 800px)",
        }}
      >
        <Markdown remarkPlugins={remarkPlugins} components={components}>{markdown}</Markdown>
      </article>
    </div>
  );
}
