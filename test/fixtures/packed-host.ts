/** Resolve and invoke the pinned host used by packed evidence consumers. */
import assert from "node:assert/strict";
import { execFileSync, type ExecFileSyncOptionsWithStringEncoding } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { identityExecutable } from "./identity-path.ts";

const hostPackage = "@unbrained/pm-cli";
export const packedHostModes = ["npm-global", "bun-global", "npx", "bunx", "project-local"] as const;
type HostMode = typeof packedHostModes[number];
type EntryPoint = readonly [file: string, ...args: string[]];
type RunOptions = Omit<ExecFileSyncOptionsWithStringEncoding, "encoding" | "shell">;

/** Run a native binary or a Node entry point with a separate argument vector. */
export function runPackedCommand(entry: EntryPoint, args: readonly string[], options: RunOptions): string {
  const [file, ...prefix] = entry;
  return execFileSync(file, [...prefix, ...args], {
    timeout: 180_000, maxBuffer: 8 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"],
    ...options, encoding: "utf8", shell: false,
  });
}

/** Resolve Bun once, before callers narrow PATH for the no-Git replay. */
export function packedBun(env: NodeJS.ProcessEnv): string {
  return resolve(identityExecutable(process.platform === "win32" ? "bun.exe" : "bun", env.PATH));
}

/** Resolve npm and npx behind their standard Windows bootstrap shims. */
function npmTool(tool: "npm" | "npx", env: NodeJS.ProcessEnv): EntryPoint {
  const windows = process.platform === "win32";
  const executable = resolve(identityExecutable(windows ? `${tool}.cmd` : tool, env.PATH));
  if (!windows) return [executable];
  const entry = join(dirname(executable), "node_modules", "npm", "bin", `${tool}-cli.js`);
  assert.ok(existsSync(entry), `Missing npm CLI entry for ${tool}.cmd`);
  return [process.execPath, entry];
}

/** Select the installed host entry point without evaluating a Windows batch file. */
export function resolvePackedHost(mode: HostMode, root: string, env: NodeJS.ProcessEnv, pin?: string): EntryPoint {
  if (mode === "npx" || mode === "bunx") {
    assert.ok(pin, "Runner acquisition requires a pinned host version");
    const spec = `${hostPackage}@${pin}`;
    return mode === "npx"
      ? [...npmTool("npx", env), "--yes", `--package=${spec}`, "pm"]
      : [packedBun(env), "x", "--package", spec, "pm"];
  }
  const windows = process.platform === "win32";
  if (mode === "bun-global") return [join(root, "bin", windows ? "pm.exe" : "pm")];
  const modules = join(root, "node_modules");
  const bin = mode === "project-local" ? join(modules, ".bin") : windows ? root : join(root, "bin");
  if (!windows) return [join(bin, "pm")];
  assert.ok(existsSync(join(bin, "pm.cmd")), "Missing npm pm.cmd shim");
  // The shim and pinned package share an npm installation root. Use the same
  // manifest bin target via Node so body text and paths are never cmd syntax.
  const packageRoot = join(modules, hostPackage);
  const manifest = JSON.parse(readFileSync(join(packageRoot, "package.json"), "utf8")) as { bin?: { pm?: string } };
  assert.ok(manifest.bin?.pm, "Missing pm bin in the installed host manifest");
  return [process.execPath, join(packageRoot, manifest.bin.pm)];
}

/** Install into an isolated prefix or leave runner acquisition to npx/bunx. */
export function acquirePackedHost(
  mode: HostMode, root: string, pin: string, env: NodeJS.ProcessEnv,
): { entry: EntryPoint; env: NodeJS.ProcessEnv } {
  mkdirSync(root, { recursive: true });
  const spec = `${hostPackage}@${pin}`;
  const environment = mode === "bun-global" ? { ...env, BUN_INSTALL: root } : env;
  if (mode === "bun-global") {
    runPackedCommand([packedBun(env)], ["install", "--global", "--ignore-scripts", "--no-progress", spec], { cwd: root, env: environment });
  } else if (mode === "npm-global" || mode === "project-local") {
    const scope = mode === "npm-global" ? ["--global"] : [];
    runPackedCommand(npmTool("npm", env), ["install", ...scope, "--prefix", root, "--ignore-scripts", "--no-audit", "--no-fund", spec], {
      cwd: root, env: environment,
    });
  }
  return { entry: resolvePackedHost(mode, root, environment, pin), env: environment };
}
