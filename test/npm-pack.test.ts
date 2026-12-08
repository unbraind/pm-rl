/** Test the npm shim boundary and real pack receipts without a tracker or registry install. */
import assert from "node:assert/strict";
import childProcess from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { devNull, tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { npmBuild, npmPack } from "../scripts/npm-pack.ts";

test("Windows passes only fixed arguments to npm.cmd and keeps the archive path in npm configuration", (t) => {
  const shell = t.mock.method(childProcess, "execSync", () => "raw stdout\n");
  const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
  syncBuiltinESMExports();
  try {
    Object.defineProperty(process, "platform", { ...platform, value: "win32" });
    const destination = "archive folder & %TEMP%";
    const env = { NPM_CONFIG_PACK_DESTINATION: "old destination", PATH: "controlled" };
    const options = { cwd: "fixture package", env, timeout: 2345 };
    assert.equal(npmPack("json", destination, options), "raw stdout\n");
    assert.equal(npmPack("dry-run-json", undefined, options), "raw stdout\n");
    assert.equal(npmBuild(options), "raw stdout\n");
    assert.deepEqual(shell.mock.calls.map((call) => call.arguments), [
      ["npm.cmd pack --ignore-scripts --json", { ...options, env: { PATH: "controlled", npm_config_pack_destination: destination }, encoding: "utf8" }],
      ["npm.cmd pack --dry-run --json --ignore-scripts", { ...options, encoding: "utf8" }],
      ["npm.cmd run build", { ...options, encoding: "utf8" }],
    ]);
    assert.equal(env.NPM_CONFIG_PACK_DESTINATION, "old destination");
    assert.equal(npmPack("json", destination), "raw stdout\n");
  } finally {
    Object.defineProperty(process, "platform", platform);
    shell.mock.restore();
    syncBuiltinESMExports();
  }
});

const filename = "rl-pack-fixture-1.2.3.tgz";

/** Create a package with a visible build and prepack side effect. */
function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "pm-rl npm shim "));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const cwd = join(root, "fixture package");
  const destination = join(root, "packed archives & %PATH%");
  mkdirSync(cwd);
  mkdirSync(destination);
  writeFileSync(join(cwd, "package.json"), JSON.stringify({
    name: "rl-pack-fixture", version: "1.2.3", files: ["sample.txt"],
    scripts: { build: "node write-marker.cjs build", prepack: "node write-marker.cjs prepack" },
  }));
  writeFileSync(join(cwd, "sample.txt"), "shim pack fixture\n");
  writeFileSync(join(cwd, "write-marker.cjs"), "require('node:fs').writeFileSync(process.argv[2] + '.marker', 'ran')\n");
  const env: NodeJS.ProcessEnv = { ...process.env, NPM_CONFIG_USERCONFIG: devNull, npm_config_userconfig: devNull };
  for (const key of Object.keys(env)) {
    if (/token|secret|password|credential|api_?key|NPM_MEDIA_SERVER/i.test(key)) delete env[key];
  }
  return { cwd, destination, options: { cwd, env, timeout: 30_000 } };
}

/** Check the receipt schema and its reference to the exact archive bytes. */
function receipt(stdout: string): { filename: string; integrity: string } {
  const entries = JSON.parse(stdout) as { filename: string; files: { path: string }[]; integrity: string }[];
  assert.equal(entries.length, 1);
  const [entry] = entries;
  assert.equal(entry.filename, filename);
  assert.deepEqual(entry.files.map((file) => file.path).sort(), ["package.json", "sample.txt"]);
  return entry;
}

test("real npm pack returns its JSON receipt and writes the expected archive to a path with spaces", (t) => {
  const { cwd, destination, options } = fixture(t);
  for (const mode of ["json", "quiet-json"] as const) {
    const packed = receipt(npmPack(mode, destination, options));
    const archive = join(destination, packed.filename);
    const digest = createHash("sha512").update(readFileSync(archive)).digest("base64");
    assert.equal(packed.integrity, `sha512-${digest}`);
    assert.deepEqual(readdirSync(destination), [filename]);
    rmSync(archive);
  }
  assert.equal(existsSync(join(cwd, filename)), false);
  assert.equal(existsSync(join(cwd, "prepack.marker")), false);
});

test("real npm dry-run and plain receipts preserve build and prepack behavior", (t) => {
  const { cwd, destination, options } = fixture(t);
  npmBuild(options);
  assert.equal(readFileSync(join(cwd, "build.marker"), "utf8"), "ran");
  receipt(npmPack("dry-run-json", undefined, options));
  assert.equal(existsSync(join(cwd, filename)), false);
  assert.deepEqual(readdirSync(destination), []);
  for (const mode of ["silent", "quiet", "silent-with-scripts"] as const) {
    assert.equal(npmPack(mode, destination, options).trim(), filename);
    assert.deepEqual(readdirSync(destination), [filename]);
    rmSync(join(destination, filename));
    assert.equal(existsSync(join(cwd, "prepack.marker")), mode === "silent-with-scripts");
  }
});

test("packed README documents the published npm package", (t) => {
  const { destination, options } = fixture(t);
  const cwd = fileURLToPath(new URL("../", import.meta.url));
  const packed = JSON.parse(npmPack("json", destination, { ...options, cwd })) as { filename: string }[];
  assert.equal(packed.length, 1);
  const readme = childProcess.execFileSync("tar", ["-xOzf", join(destination, packed[0].filename), "package/README.md"], {
    cwd: destination, env: options.env, encoding: "utf8", timeout: options.timeout,
  });
  assert.doesNotMatch(readme, /unreleased package|first npm release is pending|once published/iu, "packed README must not describe a pending first release");
  assert.match(readme, /`pm-rl` is published on npm/u);
  assert.match(readme, /pm package install npm:pm-rl/u);
});
