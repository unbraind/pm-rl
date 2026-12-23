/** Prepared-release hooks exercise the same V8 worker reports and source gate as CI. */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";

import { makeTempDir } from "./helpers/tmp.ts";

test("release hooks merge complementary native shards and refuse incomplete or foreign receipts", t => {
  const { root, cleanup } = makeTempDir();
  t.after(cleanup);
  const checkout = join(root, "prepared checkout");
  const artifacts = join(root, "artifacts");
  mkdirSync(join(checkout, "test"), { recursive: true });
  mkdirSync(join(checkout, "scripts"));
  for (const file of ["scripts/coverage-gate.ts", "scripts/script-launcher.ts", "test/support/release-coverage.ts"]) {
    cpSync(resolve(file), join(checkout, file));
  }
  const { scripts } = JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string> };
  writeFileSync(join(checkout, "package.json"), JSON.stringify({
    type: "module",
    scripts: { "coverage:collect": scripts["coverage:collect"], "coverage:report": scripts["coverage:report"], build: "node --version", "build:test": "node --version" },
    coverageGate: {
      sources: ["source.ts"],
      tests: ["test/*.test.ts"],
      thresholds: { lines: 100, branches: 100, functions: 100, statements: 100 },
    },
  }));
  writeFileSync(join(checkout, ".gitignore"), "coverage/\n");
  writeFileSync(join(checkout, "source.ts"), `export function choose(value: boolean) {
  if (value) return 1;
  return 2;
}
`);
  for (const [file, value, expected] of [["first", true, 1], ["second", false, 2]] as const) {
    writeFileSync(join(checkout, "test", `${file}.test.ts`), `import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { choose } from "../source.ts";
test("${file}", () => {
  assert.equal(existsSync("coverage/fail-once"), false);
  assert.equal(process.env.PM_TEST_DEPTH, "full");
  assert.equal(choose(${value}), ${expected});
});
`);
  }
  const env: NodeJS.ProcessEnv = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", NPM_CONFIG_USERCONFIG: "/dev/null" };
  delete env.NODE_TEST_CONTEXT;
  delete env.NODE_V8_COVERAGE;
  const git = (...args: string[]) => execFileSync("git", args, { cwd: checkout, env, stdio: "pipe" });
  git("init", "--quiet");
  git("add", ".");
  const commit = (...args: string[]) => git("-c", "user.name=Coverage Fixture", "-c", "user.email=coverage@example.test", "commit", "--quiet", ...args);
  commit("-m", "Prepare fixture");
  const npm = (script: string, ...args: string[]) => {
    const child = spawnSync(process.platform === "win32" ? "npm.cmd" : "npm", [
      "run", script, "--", "npm", "../artifacts", "2", ...args,
    ], { cwd: checkout, env, encoding: "utf8", shell: process.platform === "win32" });
    assert.ifError(child.error);
    return { status: child.status, output: child.stdout + child.stderr };
  };
  const collect = (index: string) => npm("coverage:collect", index);
  const report = () => npm("coverage:report");
  assert.match(collect("2").output, /outside the plan/u);
  // A failed shard leaves nothing behind; the same directory accepts the retry.
  const flag = join(checkout, "coverage", "fail-once");
  mkdirSync(join(checkout, "coverage"), { recursive: true });
  writeFileSync(flag, "");
  assert.notEqual(collect("0").status, 0);
  assert.equal(existsSync(join(artifacts, "npm", "0")), false);
  rmSync(flag);
  for (const index of ["0", "1"]) {
    const result = collect(index);
    assert.equal(result.status, 0, result.output);
    assert.match(result.output, /thresholds deferred/u);
  }
  const merged = report();
  assert.equal(merged.status, 0, merged.output);
  assert.match(merged.output, /thresholds met \(lines 100\.00%, branches 100\.00%, functions 100\.00%, statements 100\.00%\)/u);

  const first = join(artifacts, "npm", "0");
  const second = join(artifacts, "npm", "1");
  renameSync(second, join(root, "held shard"));
  const missing = report();
  assert.equal(missing.status, 1, missing.output);
  assert.match(missing.output, /Missing or unexpected coverage shard directories/u);
  cpSync(first, second, { recursive: true });
  const duplicate = report();
  assert.equal(duplicate.status, 1, duplicate.output);
  assert.match(duplicate.output, /Invalid coverage receipt for shard 1/u);
  rmSync(second, { recursive: true });
  renameSync(join(root, "held shard"), second);

  commit("--allow-empty", "-m", "Advance commit without changing the tree");
  const foreign = report();
  assert.equal(foreign.status, 1, foreign.output);
  assert.match(foreign.output, /Invalid coverage receipt for shard 0/u);
});
