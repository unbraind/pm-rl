/** Run repository builds and npm packs through the platform's npm entry point. */
import { execFileSync, execSync, type ExecFileSyncOptionsWithStringEncoding } from "node:child_process";

const packArgs = {
  json: ["pack", "--ignore-scripts", "--json"],
  "quiet-json": ["pack", "--ignore-scripts", "--foreground-scripts=false", "--json"],
  "dry-run-json": ["pack", "--dry-run", "--json", "--ignore-scripts"],
  silent: ["pack", "--ignore-scripts", "--silent"],
  "silent-with-scripts": ["pack", "--silent"],
  quiet: ["pack", "--ignore-scripts", "--quiet"],
} as const;

type NpmOptions = Omit<ExecFileSyncOptionsWithStringEncoding, "encoding" | "shell">;

/** Pack with the selected receipt and lifecycle flags, forwarding stdout unchanged. */
export function npmPack(mode: keyof typeof packArgs, destination?: string, options: NpmOptions = {}): string {
  const args = packArgs[mode];
  if (process.platform !== "win32") {
    return execFileSync("npm", destination === undefined ? args : [...args, "--pack-destination", destination], {
      ...options, encoding: "utf8",
    });
  }
  // cmd.exe must interpret npm.cmd. The command contains only literal flags.
  const env = { ...(options.env ?? process.env) };
  if (destination !== undefined) {
    for (const key of Object.keys(env)) {
      if (key.toLowerCase() === "npm_config_pack_destination") delete env[key];
    }
    env.npm_config_pack_destination = destination;
  }
  return execSync(`npm.cmd ${args.join(" ")}`, { ...options, env, encoding: "utf8" });
}

/** Run the build step that prepares the files used by evidence scripts. */
export function npmBuild(options: NpmOptions): string {
  const invocation = { ...options, encoding: "utf8" as const };
  return process.platform === "win32"
    ? execSync("npm.cmd run build", invocation)
    : execFileSync("npm", ["run", "build"], invocation);
}
