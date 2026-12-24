/** Write the compatibility fixture using an unpacked, published pm-rl distribution. */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { PmClient } from "@unbrained/pm-cli/sdk/core";
import { init } from "@unbrained/pm-cli/sdk/runtime";
import * as published from "../../index.ts";
import type { JsonValue } from "../../index.ts";

const [archiveDirectory, integrity, destination] = process.argv.slice(2);
const { name, version } = JSON.parse(readFileSync(join(archiveDirectory, "package.json"), "utf8")) as { name: string; version: string };
const root = mkdtempSync(join(tmpdir(), "pm-rl-released-loop-"));
try {
  const { path: pmRoot } = await init("rl", { defaults: true, author: "pm-rl", agentGuidance: "skip" }, { cwd: root, pmRoot: join(root, ".agents", "pm") });
  const client = new PmClient({ cwd: root, pmRoot, author: "pm-rl", noExtensions: true });
  const approval = (await client.create({ id: "approval", title: "Loop approval", type: "Decision", body: '```json\n{"permitted_promotions":1}\n```' })).item.id;
  const config = {
    ...JSON.parse(readFileSync(resolve("examples/loop-bandit.json"), "utf8")) as Record<string, JsonValue>,
    max_generations: 1, samples_per_generation: 8, budget: 8, fit_steps: 20,
  };
  const coordinates = { pmRoot, author: "pm-rl" };
  await assert.rejects(published.runRlLoop(client, coordinates, { id: "released-loop", config, approval, onPhase(phase) {
    if (phase === "evaluate") throw new Error("Stop after the published primary receipt");
  } }), /Stop after the published primary receipt/);
  const files: Record<string, string> = {};
  /** Record portable SDK files without cache, lock or transaction state. */
  function collect(directory: string): void {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      const key = relative(pmRoot, path).split("\\").join("/");
      if (entry.isDirectory()) {
        if (!["runtime", "locks", "transactions"].includes(key)) collect(path);
      } else if (["settings.json", "settings.toml"].includes(key) || key.endsWith(".toon") || /^schema\/.*\.json$|^history\/.*\.jsonl$/.test(key)) {
        files[key] = readFileSync(path, "utf8");
      }
    }
  }
  collect(pmRoot);
  const expected = await published.resumeRlLoop(client, coordinates, { id: "released-loop", approval });
  assert.equal(expected.promoted, 1);
  const generation = (await published.readCompleteLoopItem(client, expected.generations[0].item)).item;
  writeFileSync(destination, JSON.stringify({
    producer: { name, version, integrity }, approval, expected, generation: generation.body, files,
  }, null, 2) + "\n");
} finally {
  rmSync(root, { force: true, recursive: true });
}
