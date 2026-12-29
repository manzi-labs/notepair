import test from "node:test";
import assert from "node:assert/strict";
import { NoteList, rewriteLinks } from "../src/notes/links.ts";
import { remap } from "../src/notes/files.ts";

test("a rename only changes the links it broke", () => {
  const rename = (paths, from, to, note, text) => {
    const move = (path) => remap(path, from, to);
    return rewriteLinks(text, note, { before: new NoteList(paths), after: new NoteList(paths.map(move)), move });
  };
  const paths = ["Old.md", "Work/Other.md", "Work/Log.md"];
  assert.equal(
    rename(paths, "Old.md", "New name.md", "Work/Log.md", "a [[old#H|x]] [[Other]] `[[Old]]` [t](../Old.md#H) [[Gone]] b"),
    "a [[New name#H|x]] [[Other]] `[[Old]]` [t](../New%20name.md#H) [[Gone]] b",
  );
  assert.equal(
    rename(paths, "Work", "Archive/2026", "Old.md", "[[Other]] [[Work/Other]] [o](Work/Other.md)"),
    "[[Other]] [[Other]] [o](Archive/2026/Other.md)",
  );
  assert.equal(rename(paths, "Work/Log.md", "Log.md", "Work/Log.md", "[o](Other.md) [[#H]]"), "[o](Work/Other.md) [[#H]]");
  // Taking another note's name must not steal its links.
  assert.equal(rename(["Deep/A.md", "B.md", "C.md"], "B.md", "A.md", "C.md", "[[A]] [[B]]"), "[[Deep/A]] [[A]]");
  assert.equal(rename(paths, "Old.md", "C#.md", "Work/Log.md", "[[Old|x]]"), "[x](../C%23.md)");
});
