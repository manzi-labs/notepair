import test from "node:test";
import assert from "node:assert/strict";

test("saving keeps later typing, merges outside edits, and survives a failed write", async () => {
  const disk = new Map([["One.md", ""]]);
  const data = new Map();
  let blocked = false;
  let release;
  let started;
  const saving = new Promise((resolve) => {
    started = resolve;
  });
  globalThis.isTauri = true;
  globalThis.localStorage = { getItem: () => null, setItem() {} };
  globalThis.window = {
    setTimeout,
    clearTimeout,
    __TAURI_INTERNALS__: {
      transformCallback: () => 0,
      async invoke(command, { request }) {
        if (command === "sync_devices") return { name: "Test", devices: [] };
        if (command !== "vault") return;
        const { op, action: a } = request;
        if (op === "state") {
          if (request.data === undefined) return data.get(request.key) ?? null;
          data.set(request.key, request.data);
          return;
        }
        if (op === "list") return { last: "v", vaults: [{ id: "v", path: "/notes" }], restore: true, reopen: true };
        assert.equal(op, "files");
        switch (a.kind) {
          case "tree":
            return Array.from(disk.keys(), (path) => ({ path, folder: false }));
          case "settings":
            return { auto: false };
          case "contents":
            return a.paths.map((path) => disk.get(path) ?? null);
          case "read":
            return disk.get(a.path);
          case "save":
            if (blocked) throw Error("read-only");
            if (a.previous !== disk.get(a.path)) throw Error("conflict");
            if (!release) {
              started();
              await new Promise((resolve) => {
                release = resolve;
              });
            }
            disk.set(a.path, a.content);
            return;
          default:
            throw Error(a.kind);
        }
      },
    },
  };
  const { start, actions: a, snapshot: s, flushNotes } = await import("../src/notes/useNotes.ts");
  start();
  await flushNotes();
  a.open("One.md");
  await flushNotes();
  a.open("One.md", true);
  await flushNotes();
  const [{ id }, { id: other }] = s().tabs;

  a.updateDoc(id, "first");
  a.save();
  await saving;
  a.updateDoc(id, "second");
  release();
  await flushNotes();
  assert.equal(disk.get("One.md"), "second");
  assert.ok(s().tabs.every((t) => t.saved === "second"));

  disk.set("One.md", "second, external");
  a.updateDoc(id, "local second");
  await flushNotes();
  assert.equal(s().tabs[0].doc, "local second, external");
  assert.equal(disk.get("One.md"), "local second, external");

  blocked = true;
  a.updateDoc(id, "unsaved");
  a.close(other);
  a.close(id);
  await assert.rejects(flushNotes(), /read-only/);
  assert.deepEqual(s().confirm, { kind: "close", tab: id });
  a.close(id, "save");
  await assert.rejects(flushNotes(), /read-only/);
  assert.equal(s().tabs.length, 1);
  assert.equal(s().tabs[0].doc, "unsaved");
  assert.match(s().tabs[0].failure, /read-only/);
  blocked = false;
  a.reload("One.md");
  await flushNotes();
  assert.equal(s().tabs[0].doc, "local second, external");
});
