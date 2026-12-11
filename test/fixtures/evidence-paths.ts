/** Validate the output coordinate before the refresh creates staging files. */
import assert from "node:assert/strict";
import path from "node:path";

/** Resolve an output directory that is lexically outside the source tree. */
export function evidenceOutputPath(source: string, destination: string, paths = path): string {
  const output = paths.resolve(source, destination);
  const relative = paths.relative(source, output);
  assert.ok(paths.isAbsolute(relative) || relative === ".." || relative.startsWith(`..${paths.sep}`),
    "Use an output directory outside the source tree");
  return output;
}

/** Check the portable paths emitted in npm's pack receipt before reading them. */
export function assertArchiveMemberPath(file: string): void {
  assert.ok(path.win32.parse(file).root === "" && !file.includes("\\") && !file.split("/").includes(".."),
    "Expected a package-relative archive member");
}
