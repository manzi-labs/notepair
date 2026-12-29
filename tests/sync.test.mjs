import test from "node:test";
import assert from "node:assert/strict";
import * as decoding from "lib0/decoding";
import { writtenBy } from "../src/sync/authors.ts";
import { VaultEngine } from "../src/sync/engine.ts";

class Device {
  constructor(name, files = {}) {
    this.name = name;
    this.disk = new Map(Object.entries(files));
    this.data = new Map();
    this.errors = [];
    this.links = new Map();
    this.busy = 0;
    this.queue = Promise.resolve();
    this.engine = new VaultEngine("v", {
      file: async (a) => {
        switch (a.kind) {
          case "read":
            return this.disk.get(a.path);
          case "save":
          case "place":
            this.disk.set(a.path, a.content);
            return;
          default:
            throw Error(a.kind);
        }
      },
      loadState: async (key) => this.data.get(key) ?? null,
      storeState: async (key, value) => void this.data.set(key, value.slice()),
      run: (task) => this.run(task),
      changed: (note) => this.run(() => this.engine.save(note)),
      replaced: () => {},
      moved: () => {},
      filesChanged: () => {},
      progress: () => {},
      synced: () => {},
      send: (to, message) => this.links.get(to)?.(message),
      error: (message) => this.errors.push(message),
    });
    this.engine.device = { id: name, name };
  }
  async boot() {
    await this.run(() => this.engine.start());
    await this.refresh();
  }
  refresh() {
    return this.run(() =>
      this.engine.refresh([...this.disk.keys()].map((path) => ({ path, folder: false, modified: this.disk.get(path).length }))),
    );
  }
  run(task) {
    this.busy++;
    this.queue = this.queue
      .then(task)
      .catch((e) => this.errors.push(String(e)))
      .finally(() => this.busy--);
    return this.queue;
  }
}
async function idle(...devices) {
  for (let quiet = 0; quiet < 4; ) {
    await new Promise((r) => setTimeout(r, 25));
    quiet = devices.some((d) => d.busy || d.engine.settleTimer) ? 0 : quiet + 1;
  }
}
function link(a, b) {
  for (const [from, to] of [
    [a, b],
    [b, a],
  ])
    from.links.set(to.name, (message) =>
      setImmediate(() => {
        const d = decoding.createDecoder(message);
        assert.equal(decoding.readVarString(d), "v");
        to.engine.receive(from.name, d);
      }),
    );
  a.run(() => a.engine.connect(b.name));
}

test("devices agree on who wrote what, and on the history", async () => {
  const a = new Device("a", { "Old.md": "Before. " });
  const b = new Device("b");
  await a.boot();
  await b.boot();
  link(a, b);
  await idle(a, b);

  const id = a.engine.idAt("Old.md");
  const type = (device, text) =>
    device.run(async () => {
      const note = await device.engine.load(id);
      note.doc.transact(() => note.text.insert(note.text.length, text), "typing");
    });
  await type(a, "From a. ");
  await idle(a, b);
  await type(b, "From b. ");
  await type(b, "More.");
  await idle(a, b);
  // Another program edits a's file, and adds one
  a.disk.set("Old.md", a.disk.get("Old.md") + " Outside.");
  a.disk.set("New.md", "");
  await a.refresh();
  await idle(a, b);

  for (const d of [a, b]) {
    const note = await d.engine.load(id);
    assert.equal(note.value, "Before. From a. From b. More. Outside.");
    assert.deepEqual(
      writtenBy(note.doc).map((w) => [w.device, note.value.slice(w.from, w.to)]),
      [
        ["a", "From a. "],
        ["b", "From b. More."],
        ["a", " Outside."],
      ],
    );
    assert.deepEqual(
      d.engine.history.entries().map((e) => [e.device, e.kind, e.path]),
      [
        ["a", "edited", "Old.md"],
        ["b", "edited", "Old.md"],
        ["a", "created", "New.md"],
      ],
    );
    assert.deepEqual(d.errors, []);
    d.engine.close();
  }
});
