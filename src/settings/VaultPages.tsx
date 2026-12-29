import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useNotes, actions, preview } from "@/notes/useNotes";
import { defaults, basename } from "@/notes/files";
import { formatDate } from "@/notes/templates";
import { pickVault } from "@/notes/FileBrowser";
import { SettingRow, SettingSection, SettingSwitch, SettingSelect } from "./controls";
import { setSetting, useSettings } from "./settings";

function SavedText({ labelledBy, value, onSave }: { labelledBy: string; value: string; onSave: (value: string) => void }) {
  return (
    <input
      key={value}
      aria-labelledby={labelledBy}
      className="w-32 border px-2 py-1 text-sm"
      defaultValue={value}
      onBlur={(e) => {
        if (e.target.value !== value) onSave(e.target.value);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
  );
}

function FormatSetting({
  label,
  description,
  presets,
  value,
  onSave,
}: {
  label: string;
  description: string;
  presets: string[];
  value: string;
  onSave: (value: string) => void;
}) {
  const [now] = useState(() => new Date());
  const [custom, setCustom] = useState(!presets.includes(value));
  return (
    <>
      <SettingRow label={label} description={description}>
        {(id) => (
          <SettingSelect
            labelledBy={id}
            value={custom ? "" : value}
            onValueChange={(next) => {
              setCustom(!next);
              if (next) onSave(next);
            }}
            options={[
              ...presets.map((preset) => ({ value: preset, label: formatDate(now, preset) })),
              { value: "", label: "Custom…" },
            ]}
          />
        )}
      </SettingRow>
      {custom && (
        <SettingRow label={"Custom " + label.toLowerCase()} description={"Shows " + formatDate(now, value)}>
          {(id) => <SavedText labelledBy={id} value={value} onSave={(next) => onSave(next.trim() || presets[0])} />}
        </SettingRow>
      )}
    </>
  );
}

function DailySettings() {
  const { registry } = useNotes();
  const s = useSettings();
  const known = registry.vaults.some((v) => v.id === s.dailyVault);
  return (
    <SettingSection title="Daily notes">
      <SettingRow label="Daily notes vault" description="Where Today's note (Ctrl+Shift+D) opens.">
        {(id) => (
          <SettingSelect
            labelledBy={id}
            value={known ? s.dailyVault : ""}
            onValueChange={(v) => setSetting("dailyVault", v)}
            options={[
              { value: "", label: "None" },
              ...registry.vaults.map((v) => ({ value: v.id, label: basename(v.path) })),
            ]}
          />
        )}
      </SettingRow>
      {known ? (
        <>
          <SettingRow label="Open today's note on startup" description="Instead of the last vault.">
            {(id) => (
              <SettingSwitch
                labelledBy={id}
                checked={s.dailyOnStart}
                onCheckedChange={(v) => setSetting("dailyOnStart", v)}
              />
            )}
          </SettingRow>
          <FormatSetting
            label="Note name"
            description="Each day's note is named after its date."
            presets={["YYYY-MM-DD", "D MMMM YYYY", "YYYY-MM-DD dddd"]}
            value={s.dailyName}
            onSave={(v) => setSetting("dailyName", v)}
          />
          <SettingRow label="Template" description="A note in that vault's templates folder. Leave empty for a blank note.">
            {(id) => (
              <SavedText labelledBy={id} value={s.dailyTemplate} onSave={(v) => setSetting("dailyTemplate", v.trim())} />
            )}
          </SettingRow>
        </>
      ) : (
        <Button
          size="sm"
          variant="outline"
          className="my-3"
          onClick={() =>
            actions.createDaily().then(
              (id) => setSetting("dailyVault", id),
              () => {}, // shown above
            )
          }
        >
          Create a daily notes vault
        </Button>
      )}
    </SettingSection>
  );
}

export function VaultsPage() {
  const { vault, registry: r, error } = useNotes();
  if (preview) return <p>Open the Notepair app to manage local vaults.</p>;
  return (
    <>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <SettingSection title="Storage">
        {vault && (
          <div className="mb-4">
            <strong>{basename(vault.path)}</strong>
            <p className="mb-2 break-all text-xs text-muted-foreground">{vault.path}</p>
            {!r.mobile && (
              <Button size="sm" variant="outline" onClick={() => actions.reveal()}>
                Reveal in file manager
              </Button>
            )}
          </div>
        )}
        <div className="mb-3 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => actions.patch({ dialog: "manage" })}>
            Manage vaults
          </Button>
          <Button variant="outline" size="sm" onClick={() => actions.patch({ dialog: "create" })}>
            Create vault
          </Button>
          {!r.mobile && (
            <Button variant="outline" size="sm" onClick={() => pickVault()}>
              Open folder as vault
            </Button>
          )}
        </div>
        <p className="text-sm">Default vault directory</p>
        <p className="mb-2 break-all text-xs text-muted-foreground">{r.directory}</p>
        {!r.mobile && (
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              try {
                const directory = await actions.pick();
                if (directory) actions.preferences({ directory });
              } catch (e) {
                actions.patch({ error: String(e) });
              }
            }}
          >
            Change directory for future vaults
          </Button>
        )}
      </SettingSection>
      <DailySettings />
      <SettingSection title="Startup">
        <SettingRow label="Open last vault on startup">
          {(id) => (
            <SettingSwitch
              labelledBy={id}
              checked={r.reopen}
              onCheckedChange={(reopen) => actions.preferences({ reopen })}
            />
          )}
        </SettingRow>
        <SettingRow label="Restore open tabs">
          {(id) => (
            <SettingSwitch
              labelledBy={id}
              checked={r.restore}
              onCheckedChange={(restore) => actions.preferences({ restore })}
            />
          )}
        </SettingRow>
      </SettingSection>
    </>
  );
}
export function FilesPage() {
  const { settings: s, entries, vault, error } = useNotes();
  if (!vault) return <p className="text-sm">Open a vault to configure its files.</p>;
  const configure = actions.configure;
  const toggle = (
    key: "auto" | "extensions" | "hidden" | "foldersFirst" | "reveal" | "remember" | "descending",
    label: string,
  ) => (
    <SettingRow label={label}>
      {(id) => (
        <SettingSwitch
          labelledBy={id}
          checked={s[key]}
          onCheckedChange={(value) => configure({ [key]: value })}
        />
      )}
    </SettingRow>
  );
  const name = (value: string) => configure({ name: value.trim() || defaults.name });
  const folders = entries.filter((e) => e.folder).map((e) => ({ label: e.path, value: e.path }));
  return (
    <div className="[&_select]:max-w-[44vw] md:[&_select]:max-w-56">
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <SettingSection title={basename(vault.path)}>
        <SettingRow label="Default location for new notes">
          {(id) => (
            <SettingSelect
              labelledBy={id}
              value={s.location}
              onValueChange={(location) => configure({ location })}
              options={[
                { value: "root", label: "Vault folder" },
                { value: "current", label: "Same folder as current file" },
                { value: "specific", label: "In the folder specified below" },
              ]}
            />
          )}
        </SettingRow>
        {s.location === "specific" && (
          <SettingRow label="Notes folder">
            {(id) => (
              <SettingSelect
                labelledBy={id}
                value={s.folder}
                onValueChange={(folder) => configure({ folder })}
                options={[
                  { value: "", label: "Vault root" },
                  ...folders,
                ]}
              />
            )}
          </SettingRow>
        )}
        <SettingRow label="Default new note name">
          {(id) => <SavedText labelledBy={id} value={s.name} onSave={name} />}
        </SettingRow>
        {toggle("auto", "Automatically save changes")}
        <SettingRow label="Autosave delay">
          {(id) => (
            <SettingSelect
              labelledBy={id}
              disabled={!s.auto}
              value={String(s.delay)}
              onValueChange={(v) => configure({ delay: Number(v) })}
              options={[250, 500, 1000, 2000, 5000].map((ms) => ({
                label: ms / 1000 + " s",
                value: String(ms),
              }))}
            />
          )}
        </SettingRow>
      </SettingSection>
      <SettingSection title="Links">
        <SettingRow
          label="Update links after renaming"
          description="When you rename or move a note that others link to."
        >
          {(id) => (
            <SettingSelect
              labelledBy={id}
              value={s.relink}
              onValueChange={(relink) => configure({ relink })}
              options={[
                { value: "ask", label: "Ask" },
                { value: "always", label: "Always" },
                { value: "never", label: "Never" },
              ]}
            />
          )}
        </SettingRow>
      </SettingSection>
      <SettingSection title="Templates">
        <SettingRow label="Templates folder" description="Notes in this folder can be inserted into others.">
          {(id) => (
            <SettingSelect
              labelledBy={id}
              value={s.templates}
              onValueChange={(templates) => configure({ templates })}
              options={
                folders.some((f) => f.value === s.templates)
                  ? folders
                  : [{ value: s.templates, label: s.templates + " (not created)" }, ...folders]
              }
            />
          )}
        </SettingRow>
        <FormatSetting
          label="Date format"
          description="For {{date}} in templates, and in the history."
          presets={["YYYY-MM-DD", "DD/MM/YYYY", "MM/DD/YYYY", "D MMMM YYYY"]}
          value={s.dateFormat}
          onSave={(dateFormat) => configure({ dateFormat })}
        />
        <FormatSetting
          label="Time format"
          description="For {{time}} in templates, and in the history."
          presets={["HH:mm", "h:mm A"]}
          value={s.timeFormat}
          onSave={(timeFormat) => configure({ timeFormat })}
        />
      </SettingSection>
      <SettingSection title="File browser">
        {toggle("extensions", "Show Markdown extensions")}
        {toggle("hidden", "Show hidden files")}
        <SettingRow label="Sort files by">
          {(id) => (
            <SettingSelect
              labelledBy={id}
              value={s.sort}
              onValueChange={(sort) => configure({ sort })}
              options={[
                { value: "name", label: "Name" },
                { value: "created", label: "Date created" },
                { value: "modified", label: "Date modified" },
              ]}
            />
          )}
        </SettingRow>
        {toggle("descending", "Descending order")}
        {toggle("foldersFirst", "Folders first")}
        {toggle("reveal", "Reveal active file in explorer")}
        {toggle("remember", "Remember expanded folders")}
      </SettingSection>
      <Button size="sm" variant="outline" onClick={() => configure({ ...defaults, bookmarks: s.bookmarks })}>
        Reset file settings
      </Button>
    </div>
  );
}
