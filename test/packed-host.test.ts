/** Certify the same resolver used after packing, on the host's actual npm/Bun installations. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { devNull, tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { npmPack } from "../scripts/npm-pack.ts";
import { acquirePackedHost, packedBun, packedHostModes, resolvePackedHost, runPackedCommand } from "./fixtures/packed-host.ts";

const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
  devDependencies: Record<string, string>;
};
const pin = manifest.devDependencies["@unbrained/pm-cli"];

test("Windows npm host resolution follows the installed pm.cmd layout without passing arguments to a shell", () => {
  const root = mkdtempSync(join(tmpdir(), "rl pm shim "));
  const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
  try {
    Object.defineProperty(process, "platform", { ...platform, value: "win32" });
    for (const mode of ["npm-global", "project-local"] as const) {
      const prefix = join(root, mode);
      const modules = join(prefix, "node_modules");
      const pkg = join(modules, "@unbrained", "pm-cli");
      const bin = mode === "project-local" ? join(modules, ".bin") : prefix;
      mkdirSync(pkg, { recursive: true }); mkdirSync(bin, { recursive: true });
      const entry = join(pkg, "cli.cjs");
      writeFileSync(join(pkg, "package.json"), '{"bin":{"pm":"cli.cjs"}}');
      writeFileSync(entry, "process.stdout.write(JSON.stringify(process.argv.slice(2)))");
      assert.throws(() => resolvePackedHost(mode, prefix, process.env), /Missing npm pm\.cmd shim/);
      writeFileSync(join(bin, "pm.cmd"), '@echo This synthetic shim must not be executed\n');
      const args = ["& literal %PATH%", "line one\nline two", 'embedded "quote"'];
      const resolved = resolvePackedHost(mode, prefix, process.env);
      assert.deepEqual(resolved, [process.execPath, entry]);
      assert.deepEqual(JSON.parse(runPackedCommand(resolved, args, { cwd: root })), args);
    }
  } finally {
    Object.defineProperty(process, "platform", platform);
    rmSync(root, { recursive: true, force: true });
  }
});

test("the pinned pm host installs a packed artifact through npm global, local, npx and Bun routes", { timeout: 240_000 }, async (t) => {
  const root = mkdtempSync(join(tmpdir(), "rl packed "));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/token|secret|password|credential|api_?key|auth|^PM_|^BUN_INSTALL|^NPM_|NODE_V8_COVERAGE/i.test(key)) delete env[key];
  }
  Object.assign(env, {
    NPM_CONFIG_USERCONFIG: devNull, NPM_CONFIG_CACHE: join(root, "npm-cache"), BUN_INSTALL_CACHE_DIR: join(root, "bun-cache"),
    PM_TELEMETRY_DISABLED: "1", PM_SENTRY_DISABLED: "1", PM_AUTHOR: "packed-host-test", GIT_CEILING_DIRECTORIES: root,
  });

  const fixture = join(root, "fixture"); mkdirSync(fixture);
  writeFileSync(join(fixture, "package.json"), '{"name":"rl-pm-host-probe","version":"1.0.0","type":"module"}');
  writeFileSync(join(fixture, "manifest.json"), '{"name":"rl-pm-host-probe","version":"1.0.0","entry":"./index.js","capabilities":["commands"]}');
  writeFileSync(join(fixture, "index.js"), "export default { name: 'rl-pm-host-probe', commands: [] };\n");
  const pack = npmPack("silent", root, { cwd: fixture, env, timeout: 30_000 }).trim().split(/\r?\n/).at(-1)!;
  const archive = join(root, "packed fixture & literal.tgz");
  renameSync(join(root, pack), archive);

  let bunAvailable = true;
  try { packedBun(env); } catch (error) {
    if (process.platform === "win32" || !(error instanceof Error) || !error.message.includes("missing")) throw error;
    bunAvailable = false;
  }
  for (const mode of packedHostModes) {
    await t.test(mode, { skip: mode.startsWith("bun") && !bunAvailable && "Bun is not installed on this runner" }, () => {
      const cwd = join(root, mode);
      const prefix = mode === "project-local" ? cwd : join(cwd, "prefix");
      const host = acquirePackedHost(mode, prefix, pin, env);
      /** Keep every acquisition in its own tracker, outside the package checkout. */
      const invoke = (...args: string[]): string => runPackedCommand(host.entry, args, { cwd, env: host.env, timeout: 90_000 });
      assert.equal(invoke("--version").trim().split(/\s+/).at(-1), pin);
      if (process.platform === "win32" && (mode === "npm-global" || mode === "project-local")) {
        const bin = mode === "npm-global" ? prefix : join(prefix, "node_modules", ".bin");
        const version = execFileSync(process.env.ComSpec ?? "cmd.exe", ["/d", "/c", "pm.cmd", "--version"], {
          cwd: bin, env, encoding: "utf8", timeout: 30_000, windowsHide: true,
        });
        assert.equal(version.trim().split(/\s+/).at(-1), pin, "native npm shim must agree with the direct entry");
      }
      invoke("init", "pack-probe", "--defaults", "--agent-guidance", "skip", "--json");
      invoke("package", "install", archive, "--project", "--json");
      const managed = JSON.parse(invoke("package", "manage", "--json")) as { details: { extensions: { name: string }[] } };
      assert.ok(managed.details.extensions.some(extension => extension.name === "rl-pm-host-probe"));
      assert.ok(existsSync(archive), "the packed input remains untouched");
    });
  }
});
