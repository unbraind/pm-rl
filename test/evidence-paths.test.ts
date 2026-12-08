/** Check the refresh's pre-staging path guard without writing or publishing evidence. */
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep, win32 } from "node:path";
import { test } from "node:test";
import { assertArchiveMemberPath, evidenceOutputPath } from "./fixtures/evidence-paths.ts";

test("the native guard accepts same-drive siblings and refuses source-local paths and traversal back inside", () => {
  const parent = resolve(tmpdir(), "evidence-guard");
  const source = join(parent, "source");
  const sibling = join(parent, "source-output", "nested");
  assert.equal(evidenceOutputPath(source, sibling), sibling);
  assert.equal(evidenceOutputPath(source, relative(source, sibling)), sibling);
  assert.equal(evidenceOutputPath(source, ".."), dirname(source));
  for (const destination of [source, "nested", "..suffix", `..${sep}source${sep}back-inside`]) {
    assert.throws(() => evidenceOutputPath(source, destination), /outside the source tree/);
  }
});

test("Windows relative paths distinguish a sibling from a path on another drive", () => {
  const source = win32.join("C:\\", "source");
  for (const output of [win32.join("C:\\", "source-sibling", "evidence"), win32.join("D:\\", "evidence")]) {
    assert.equal(evidenceOutputPath(source, output, win32), output);
  }
  assert.throws(() => evidenceOutputPath(source, "c:/SOURCE/evidence", win32), /outside the source tree/);
});

test("archive receipts cannot name absolute or traversing paths", () => {
  for (const file of ["dist/index.js", "docs/..notes.json"]) assert.doesNotThrow(() => assertArchiveMemberPath(file));
  for (const file of ["/package.js", "C:/package.js", "C:package.js", "../package.js", "dist/../package.js", "dist\\..\\package.js"]) {
    assert.throws(() => assertArchiveMemberPath(file), /package-relative archive member/);
  }
});
