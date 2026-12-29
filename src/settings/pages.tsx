import { type ReactNode, useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { isTauri } from "@tauri-apps/api/core";
import { appDataDir } from "@tauri-apps/api/path";
import { Button } from "@/components/ui/button";
import { DAILY_TEMPLATE } from "@/notes/templates";
import type { EditMode } from "@/editor/viewMode";
import { Segmented, SettingRow, SettingSection, SettingSwitch, SettingText } from "./controls";
import { FontSelect } from "./FontSelect";
import { PalettePicker } from "./PalettePicker";
import { type Theme, setSetting, useSettings } from "./settings";

export function GeneralPage() {
  const s = useSettings();
  return (
    <>
      <SettingRow label="Default editing mode" description="The mode new tabs open in.">
        {(id) => (
          <Segmented<EditMode>
            labelledBy={id}
            value={s.defaultEditMode}
            onValueChange={(v) => setSetting("defaultEditMode", v)}
            options={[
              { value: "live", label: "Live preview" },
              { value: "source", label: "Source" },
            ]}
          />
        )}
      </SettingRow>
      <SettingRow label="Open notes in reading view" description="New tabs start rendered instead of editable.">
        {(id) => (
          <SettingSwitch labelledBy={id} checked={s.openInReading} onCheckedChange={(v) => setSetting("openInReading", v)} />
        )}
      </SettingRow>
    </>
  );
}

export function EditorSettingsPage() {
  const s = useSettings();
  return (
    <>
      <SettingSection title="Display">
        <SettingRow label="Show line numbers" description="The gutter on the left, with the line numbers and fold arrows.">
          {(id) => <SettingSwitch labelledBy={id} checked={s.lineNumbers} onCheckedChange={(v) => setSetting("lineNumbers", v)} />}
        </SettingRow>
        <SettingRow
          label="Relative line numbers"
          description="Show how far each line is from the cursor, like Vim's relativenumber. Needs line numbers on."
        >
          {(id) => (
            <SettingSwitch
              labelledBy={id}
              disabled={!s.lineNumbers}
              checked={s.relativeLineNumbers}
              onCheckedChange={(v) => setSetting("relativeLineNumbers", v)}
            />
          )}
        </SettingRow>
        <SettingRow label="Highlight the current line">
          {(id) => (
            <SettingSwitch
              labelledBy={id}
              checked={s.highlightActiveLine}
              onCheckedChange={(v) => setSetting("highlightActiveLine", v)}
            />
          )}
        </SettingRow>
        <SettingRow label="Wrap long lines" description="Off: long lines scroll sideways instead.">
          {(id) => <SettingSwitch labelledBy={id} checked={s.wrapLines} onCheckedChange={(v) => setSetting("wrapLines", v)} />}
        </SettingRow>
        <SettingRow label="Readable line length" description="Keep lines at most 800px wide, however wide the window.">
          {(id) => (
            <SettingSwitch labelledBy={id} checked={s.readableWidth} onCheckedChange={(v) => setSetting("readableWidth", v)} />
          )}
        </SettingRow>
      </SettingSection>

      <SettingSection title="Typing">
        <SettingRow label="Auto-pair brackets and quotes" description="Typing ( [ { or a quote also inserts the closing one.">
          {(id) => <SettingSwitch labelledBy={id} checked={s.autoPair} onCheckedChange={(v) => setSetting("autoPair", v)} />}
        </SettingRow>
        <SettingRow label="Indent with" description="What Tab adds. Shift+Tab removes it.">
          {(id) => (
            <Segmented
              labelledBy={id}
              value={s.indent}
              onValueChange={(v) => setSetting("indent", v)}
              options={[
                { value: "2", label: "2 spaces" },
                { value: "4", label: "4 spaces" },
                { value: "tab", label: "Tab" },
              ]}
            />
          )}
        </SettingRow>
        <SettingRow label="Spellcheck" description="Underline misspelled words as you type. On Linux, this needs a Hunspell dictionary for your language.">
          {(id) => <SettingSwitch labelledBy={id} checked={s.spellcheck} onCheckedChange={(v) => setSetting("spellcheck", v)} />}
        </SettingRow>
      </SettingSection>

      <SettingSection title="Vim">
        <SettingRow
          label="Vim key bindings"
          description="Edit with Vim motions and modes. The current mode shows in the status bar."
        >
          {(id) => <SettingSwitch labelledBy={id} checked={s.vim} onCheckedChange={(v) => setSetting("vim", v)} />}
        </SettingRow>
      </SettingSection>
    </>
  );
}

function FontSetting({
  label,
  description,
  preset,
  custom,
}: {
  label: string;
  description: string;
  preset: "uiFont" | "editorFont";
  custom: "uiFontCustom" | "editorFontCustom";
}) {
  const s = useSettings();
  return (
    <>
      <SettingRow label={label} description={description}>
        {(id) => (
          <FontSelect labelledBy={id} setting={preset} value={s[preset]} onValueChange={(v) => setSetting(preset, v)} />
        )}
      </SettingRow>
      {s[preset] === "custom" && (
        <SettingRow label="Font name" description="Any font installed on this computer, e.g. Iosevka.">
          {(id) => (
            <SettingText labelledBy={id} value={s[custom]} onValueChange={(v) => setSetting(custom, v)} placeholder="Font family" />
          )}
        </SettingRow>
      )}
    </>
  );
}

export function AppearancePage() {
  const s = useSettings();
  return (
    <>
      <SettingSection title="Theme">
        <SettingRow
          label="Mode"
          description='"System" follows your operating system.'
        >
          {(id) => (
            <Segmented<Theme>
              labelledBy={id}
              value={s.theme}
              onValueChange={(v) => setSetting("theme", v)}
              options={[
                { value: "system", label: "System" },
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
              ]}
            />
          )}
        </SettingRow>
        <PalettePicker />
      </SettingSection>

      <SettingSection title="Interface">
        <FontSetting label="Interface font" description="Menus, tabs, panels and dialogs." preset="uiFont" custom="uiFontCustom" />
        <SettingRow label="Interface size" description="Scales the whole interface, including this dialog.">
          {(id) => (
            <Segmented
              labelledBy={id}
              value={String(s.uiSize)}
              onValueChange={(v) => setSetting("uiSize", Number(v))}
              options={[
                { value: "14", label: "Small" },
                { value: "16", label: "Default" },
                { value: "18", label: "Large" },
              ]}
            />
          )}
        </SettingRow>
      </SettingSection>

      <SettingSection title="Editor text">
        <FontSetting label="Editor font" description="Your notes, in the editor and in reading view." preset="editorFont" custom="editorFontCustom" />
        <SettingRow label="Font size">
          {(id) => (
            <Segmented
              labelledBy={id}
              value={String(s.fontSize)}
              onValueChange={(v) => setSetting("fontSize", Number(v))}
              options={["14", "16", "18", "20"].map((px) => ({ value: px, label: px }))}
            />
          )}
        </SettingRow>
        <SettingRow label="Line height">
          {(id) => (
            <Segmented
              labelledBy={id}
              value={String(s.lineHeight)}
              onValueChange={(v) => setSetting("lineHeight", Number(v))}
              options={[
                { value: "1.4", label: "Compact" },
                { value: "1.6", label: "Normal" },
                { value: "1.8", label: "Relaxed" },
              ]}
            />
          )}
        </SettingRow>
      </SettingSection>

      <SettingSection title="Text by device">
        <p className="py-2 text-xs text-muted-foreground">
          Colours text by the device it was written on. Choose the colours under Devices. Text from before this was
          recorded stays plain.
        </p>
        <SettingRow label="In live preview">
          {(id) => <SettingSwitch labelledBy={id} checked={s.markLive} onCheckedChange={(v) => setSetting("markLive", v)} />}
        </SettingRow>
        <SettingRow label="In source mode">
          {(id) => <SettingSwitch labelledBy={id} checked={s.markSource} onCheckedChange={(v) => setSetting("markSource", v)} />}
        </SettingRow>
        <SettingRow label="In reading view" description="Except in code.">
          {(id) => <SettingSwitch labelledBy={id} checked={s.markReading} onCheckedChange={(v) => setSetting("markReading", v)} />}
        </SettingRow>
        <SettingRow label="Style">
          {(id) => (
            <Segmented
              labelledBy={id}
              value={s.markStyle}
              onValueChange={(v) => setSetting("markStyle", v)}
              options={[
                { value: "tint", label: "Background" },
                { value: "underline", label: "Underline" },
              ]}
            />
          )}
        </SettingRow>
      </SettingSection>
    </>
  );
}

function Example({ children }: { children: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative border bg-muted/50">
      <pre className="overflow-x-auto p-3 pr-16 text-xs select-text">{children}</pre>
      <Button
        variant="ghost"
        size="sm"
        className="absolute top-1 right-1"
        onClick={() => navigator.clipboard.writeText(children).then(() => setCopied(true), () => {})}
      >
        {copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}

function Guide({ title, children }: { title: string; children: ReactNode }) {
  return (
    <SettingSection title={title}>
      <div className="space-y-2 py-2 text-sm">{children}</div>
    </SettingSection>
  );
}

const LINKS = `[[Ideas]]
[[Ideas#Next steps]]
[[Ideas|my ideas]]
[my ideas](Ideas.md)`;

export function AboutPage() {
  const [version, setVersion] = useState("…");
  const [dataDir, setDataDir] = useState<string | null>(null);

  useEffect(() => {
    if (!isTauri()) return setVersion("dev (browser)");
    getVersion().then(setVersion);
    appDataDir().then(setDataDir);
  }, []);

  return (
    <>
      <SettingRow label="Version">{() => <span className="text-sm tabular-nums">{version}</span>}</SettingRow>
      {dataDir && (
        <SettingRow label="Settings file" description={`${dataDir}/settings.json`}>
          {() => null}
        </SettingRow>
      )}

      <Guide title="Links">
        <p>
          Type <code>[[</code> and pick a note. A link can also point to a heading or show different text, and
          ordinary Markdown links work too.
        </p>
        <Example>{LINKS}</Example>
        <p>Following a link to a note that doesn't exist creates it.</p>
      </Guide>

      <Guide title="Backlinks">
        <p>
          The right panel lists the notes that link to the open one, with the line each link is on. If Meeting
          contains <code>[[Ideas]]</code>, then Meeting is listed when you open Ideas.
        </p>
      </Guide>

      <Guide title="Graph">
        <p>
          Open it from the top bar, or the menu on a phone. Every note is a dot, with a line for each link. Click a
          dot to open its note, drag to move around and scroll to zoom. Dots are larger when more notes link to
          them, and faint when the note doesn't exist yet.
        </p>
        <p>
          Colour by Backlinks to find the notes others refer to most. Colour by Links to find the ones that refer
          to many others, such as an index.
        </p>
      </Guide>

      <Guide title="Templates">
        <p>
          A template is a note in the Templates folder. Press Alt+T while editing, or choose Insert template from
          the note's menu, to put a copy at the cursor.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <code>{"{{title}}"}</code> is the name of the note you're in.
          </li>
          <li>
            <code>{"{{date}}"}</code> and <code>{"{{time}}"}</code> are the current date and time. Set their formats
            in Files and links.
          </li>
          <li>
            <code>{"{{date:D MMMM YYYY}}"}</code> uses its own format. Put plain words in square brackets:{" "}
            <code>{"{{date:[Week of] D MMMM}}"}</code>.
          </li>
        </ul>
      </Guide>

      <Guide title="Daily notes">
        <p>
          Settings, under Vaults, can create a vault for daily notes. Today's note (Ctrl+Shift+D, or the calendar
          button) then opens the note for today, from any vault. The first time each day, it's created from the
          vault's Daily template:
        </p>
        <Example>{DAILY_TEMPLATE}</Example>
        <p>
          To connect the days, link to the one before with <code>[[2026-12-28]]</code>. The days then form a chain in
          the graph. Links only work within a vault, so daily notes can't link to notes in your other vaults.
        </p>
      </Guide>

      <Guide title="Devices and history">
        <p>
          Give each paired device a colour under Devices. Appearance can then colour text by the device it was
          written on, separately for each view.
        </p>
        <p>
          History, in the top bar, lists the notes and folders that were created, edited, renamed, moved or deleted,
          and on which device. For one note, choose History from its menu. Editing is listed at most once every half
          hour for each note.
        </p>
      </Guide>
    </>
  );
}
