/** Adapt the prepared-release artifact contract to the quick CI coverage gate. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { globSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

import { defaultSpawn, isMainInvocation, runGate } from "../../scripts/coverage-gate.ts";

/** Match Node's native shard assignment over the sorted test file list. */
function shardPlan(root: string, patterns: readonly string[], count: number): string[][] {
  const files = globSync([...patterns], { cwd: root, exclude: ["**/node_modules/**"] }).sort();
  assert.ok(count <= files.length, "Each coverage shard must own at least one test file");
  return Array.from({ length: count }, (_, index) => files.filter((_, position) => position % count === index));
}

/** Bind the receipt to the clean prepared checkout and runtime. */
function preparedCheckout(root: string, lane: string) {
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  git("diff", "--quiet", "HEAD", "--");
  const [commit, tree] = git("show", "-s", "--format=%H%n%T", "HEAD").split("\n");
  return { commit, tree, root, lane, node: process.version };
}

/** Require a nonempty inventory of ordinary V8 worker reports. */
function rawInventory(directory: string): string[] {
  const entries = readdirSync(directory, { withFileTypes: true });
  assert.ok(entries.length && entries.every(entry => entry.isFile() && /^coverage-\d+-\d+-\d+\.json$/u.test(entry.name)), "Invalid raw coverage inventory");
  return entries.map(entry => entry.name).sort();
}

/** Collect one zero-based shard or enforce all thresholds on a complete lane. */
export function releaseCoverage(root: string, [mode, lane, artifacts, shardCount, shardIndex, ...extra]: readonly string[]): number {
  assert.ok(
    (mode === "collect" || mode === "report") && (lane === "npm" || lane === "bun") && artifacts?.trim()
      && /^[1-9]\d{0,2}$/u.test(shardCount) && Number(shardCount) <= 128 && extra.length === 0,
    "Usage: collect <npm|bun> <artifact-dir> <count> <index> | report <npm|bun> <artifact-dir> <count>",
  );
  const count = Number(shardCount);
  const { coverageGate } = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { coverageGate: NonNullable<Parameters<typeof runGate>[0]> };
  const plan = shardPlan(root, coverageGate.tests, count);
  const directory = resolve(root, artifacts, lane);
  assert.ok(!directory.startsWith(join(root, "coverage") + sep), "Store shard artifacts outside the local coverage output");
  const identity = preparedCheckout(root, lane);
  const gate = (options: NonNullable<Parameters<typeof runGate>[4]>): number => {
    const result = runGate(coverageGate, root, (command, args, settings) => {
      const env: NodeJS.ProcessEnv = { ...settings.env, PM_TEST_DEPTH: "full" };
      delete env.NODE_TEST_CONTEXT;
      return defaultSpawn(command, args, { ...settings, env });
    }, undefined, { ...options, concurrency: 1 });
    process.stdout.write(result.stdout);
    process.stderr.write(result.stderr);
    return result.exitCode;
  };
  const receipt = (index: number, rawDirectory: string) => ({
    ...identity, count, index, files: plan[index], raw: rawInventory(rawDirectory),
  });

  if (mode === "collect") {
    const index = Number(shardIndex);
    assert.ok(/^(0|[1-9]\d*)$/u.test(shardIndex) && index < count, "Coverage shard index is outside the plan");
    const shard = join(directory, String(index));
    const raw = join(shard, "raw");
    mkdirSync(directory, { recursive: true });
    mkdirSync(shard);
    let complete = false;
    try {
      const result = gate({ shard: `${index + 1}/${count}`, rawShard: raw });
      if (result !== 0) return result;
      assert.deepEqual(preparedCheckout(root, lane), identity, "Prepared checkout changed during collection");
      writeFileSync(join(shard, "receipt.json"), JSON.stringify(receipt(index, raw)), { flag: "wx" });
      complete = true;
      return 0;
    } finally {
      // Only a finished shard may occupy its directory, so a failed one can be collected again.
      if (!complete) rmSync(shard, { recursive: true, force: true });
    }
  }

  assert.equal(shardIndex, undefined, "Coverage report takes no shard index");
  const indices = plan.map((_, index) => String(index));
  assert.deepEqual(readdirSync(directory).sort(), indices.sort(), "Missing or unexpected coverage shard directories");
  const merge = plan.map((_, index) => {
    const shard = join(directory, String(index));
    const rawDirectory = join(shard, "raw");
    const recorded: unknown = JSON.parse(readFileSync(join(shard, "receipt.json"), "utf8"));
    assert.deepEqual(recorded, receipt(index, rawDirectory), `Invalid coverage receipt for shard ${index}`);
    return { rawDirectory, url: pathToFileURL(identity.root).href };
  });
  return gate({ merge });
}

if (isMainInvocation(process.argv, import.meta.url)) {
  process.exitCode = releaseCoverage(realpathSync(process.cwd()), process.argv.slice(2));
}
