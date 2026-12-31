/** Host-level tests for pm-rl's schema and first environment/run lifecycle. */

import assert from "node:assert/strict";
import { assertMissingHostOption } from "./fixtures/extension-option-refusal.ts";
import { execFileSync } from "node:child_process";
import { resolvePackedHost, runPackedCommand } from "./fixtures/packed-host.ts";
import { npmPack } from "../scripts/npm-pack.ts";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

import { PmClient, type ItemDocument, type ItemMetadata } from "@unbrained/pm-cli/sdk/core";
import {
  checkExtensionManifestCompatibility,
  type BeforeMutationHookContext,
  type CommandHandlerContext,
  type ExtensionMutationGuardSdk,
} from "@unbrained/pm-cli/sdk/authoring";
import { EXIT_CODE, init, isPmCliExpectedError, runUpdate, runWithActiveExtensions } from "@unbrained/pm-cli/sdk/runtime";
import { createExtensionTestHarness } from "@unbrained/pm-cli/sdk/testing";

import extension, {
  canonicalJson,
  hashJson,
  idSegment,
  parseEnvironmentSpec,
  readStdin,
  stdinSource,
  RL_COMMANDS,
  RL_ITEM_TYPES,
  type EnvironmentSpec,
  type JsonValue,
  type RlCommandResult,
} from "../index.ts";

const roots: string[] = [];

after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

/** Create a real initialized tracker and activate the extension through the host. */
async function workspace(): Promise<{
  root: string;
  pmRoot: string;
  harness: Awaited<ReturnType<typeof createExtensionTestHarness>>;
}> {
  const root = mkdtempSync(join(tmpdir(), "pm-rl-test-"));
  roots.push(root);
  const initialized = await init("rl", { defaults: true, author: "pm-rl-test", agentGuidance: "skip" }, { cwd: root });
  // Materialize the public schema in this temporary tracker so direct command
  // invocations exercise the same real persisted state as the host-injected SDK.
  const client = new PmClient({ pmRoot: initialized.path, author: "pm-rl-test" });
  for (const itemType of RL_ITEM_TYPES) {
    await client.schemaAddType(itemType.name, {
      folder: itemType.folder,
      alias: [...(itemType.aliases ?? [])],
      description: itemType.description,
      defaultStatus: itemType.default_status,
    });
  }
  const harness = await createExtensionTestHarness(extension, { name: "pm-rl", capabilities: ["commands", "hooks", "schema"] });
  assert.deepEqual(harness.activation.failed, []);
  return { root, pmRoot: initialized.path, harness };
}

/** Extract a successful structured command result. */
function resultOf(run: { result?: unknown; handled: boolean }): RlCommandResult {
  assert.equal(run.handled, true, JSON.stringify(run));
  return run.result as RlCommandResult;
}

/** Representative environment fixture shared across lifecycle tests. */
const SPEC: EnvironmentSpec = {
  name: "Grid World",
  version: "3",
  task_suite: ["reach-goal", "avoid-trap"],
  reward_specification: { goal: 10, step: -0.01, trap: -5 },
  action_space: ["up", "down", "left", "right"],
};

test("readStdin drains a string chunk to EOF", async () => {
  assert.equal(await readStdin((async function* () { yield '{"step":1,"metric":"reward","value":2}\n'; })()), '{"step":1,"metric":"reward","value":2}\n');
});

test("readStdin drains a Uint8Array chunk to EOF as UTF-8", async () => {
  const payload = '{"step":2,"metric":"loss","value":0.5}\n';
  assert.equal(await readStdin((async function* () { yield new TextEncoder().encode(payload); })()), payload);
});

test("readStdin returns an empty string for an empty stream that ends immediately", async () => {
  assert.equal(await readStdin((async function* () {})()), "");
});

test("readStdin concatenates multiple mixed chunks in arrival order", async () => {
  const first = '{"step":1,"metric":"reward","value":3}\n';
  const second = '{"step":2,"metric":"reward","value":4}\n';
  const stream = (async function* () {
    yield first;
    yield new TextEncoder().encode(second);
  })();
  assert.equal(await readStdin(stream), first + second);
});

test("readStdin reassembles a multi-byte character split across a chunk boundary", async () => {
  const payload = '{"step":1,"metric":"réward","value":2}\n';
  const bytes = new TextEncoder().encode(payload);
  const split = payload.indexOf("é") + 1;
  const stream = (async function* () {
    yield bytes.subarray(0, split);
    yield bytes.subarray(split);
  })();
  assert.equal(await readStdin(stream), payload);
});

test("readStdin flushes a truncated trailing multi-byte sequence instead of dropping it", async () => {
  const bytes = new TextEncoder().encode("é");
  assert.equal(await readStdin((async function* () { yield bytes.subarray(0, 1); })()), "\uFFFD");
});

test("readStdin waits for a slow producer instead of treating the pause as EOF", async () => {
  // A producer that thinks for a tick before writing is waited for: the
  // async read does not return until the iterable ends. Under the old
  // synchronous readFileSync(0) this pause surfaced as EAGAIN and the valid
  // chunk was discarded as an empty stream, so the content was lost.
  const payload = '{"step":9,"metric":"reward","value":1}\n';
  const slow = (async function* () {
    await new Promise((resolve) => { setTimeout(resolve, 10); });
    yield payload;
  })();
  assert.equal(await readStdin(slow), payload);
});

/**
 * Swap the module-level stdin source for an injected iterable, run `body`, then
 * restore the real source. The save and swap are synchronous so no `await` can
 * interleave; the restore runs in `.finally` so a thrown assertion cannot leak
 * the fake onto later tests.
 */
function withStdin(stream: AsyncIterable<string | Uint8Array>, body: () => Promise<void>): Promise<void> {
  const saved = stdinSource.stream;
  stdinSource.stream = stream;
  return body().finally(() => { stdinSource.stream = saved; });
}

test("canonical environment identities ignore object insertion order but preserve array order", () => {
  const left: JsonValue = { z: 1, nested: { b: true, a: null }, list: ["x", "y"] };
  const right: JsonValue = { list: ["x", "y"], nested: { a: null, b: true }, z: 1 };
  assert.equal(canonicalJson(left), canonicalJson(right));
  assert.equal(hashJson(left), hashJson(right));
  assert.notEqual(hashJson(left), hashJson({ ...right, list: ["y", "x"] }));
  assert.equal(canonicalJson("plain"), '"plain"');
  assert.equal(canonicalJson(false), "false");
  assert.equal(canonicalJson(null), "null");
});

test("environment parsing rejects every incomplete or malformed source with an expected error", () => {
  assert.deepEqual(parseEnvironmentSpec(JSON.stringify(SPEC)), SPEC);
  for (const [text, message] of [
    ["not-json", /not valid JSON/],
    ["[]", /one JSON object/],
    [JSON.stringify({ ...SPEC, name: "" }), /non-empty string name/],
    [JSON.stringify({ ...SPEC, version: 4 }), /non-empty string version/],
    [JSON.stringify({ name: "x", version: "1", reward_specification: {} }), /requires task_suite/],
    [JSON.stringify({ name: "x", version: "1", task_suite: [] }), /requires reward_specification/],
  ] as Array<[string, RegExp]>) {
    assert.throws(() => parseEnvironmentSpec(text), message);
  }
  assert.equal(idSegment(" Grid / World v3 "), "grid-world-v3");
  assert.equal(idSegment("***"), "environment");
  assert.equal(idSegment("a".repeat(40)).length, 28);
});

test("the shipped extension activates all commands, item types, fields, and least-privilege capabilities", async () => {
  const { harness } = await workspace();
  for (const command of RL_COMMANDS) harness.assertCommandContract({ name: command.name });
  for (const itemType of RL_ITEM_TYPES) harness.assertItemType({ name: itemType.name });
  harness.assertHook({ kind: "before_mutation", extensionName: "pm-rl" });
  assert.deepEqual(harness.assertCapabilityUsage({ declared: ["commands", "hooks", "schema"] }).unused, []);

  const rawManifest = JSON.parse(readFileSync(join(import.meta.dirname, "..", "manifest.json"), "utf8")) as Record<string, unknown>;
  const manifest = rawManifest as {
    name: string;
    version: string;
    entry: string;
    pm_min_version: string;
  };
  const pkg = JSON.parse(readFileSync(join(import.meta.dirname, "..", "package.json"), "utf8")) as {
    name: string;
    version: string;
    peerDependencies: Record<string, string>;
  };
  assert.equal(extension.name, manifest.name);
  assert.equal(extension.version, manifest.version);
  assert.equal(pkg.version, manifest.version);
  assert.equal(manifest.entry, "./dist/index.js");
  assert.equal(manifest.pm_min_version, "2026.11.8");
  assert.equal(pkg.peerDependencies["@unbrained/pm-cli"], ">=2026.11.8");
  assert.deepEqual(checkExtensionManifestCompatibility(rawManifest, { pmVersion: "2026.11.8" }).findings, []);
  for (const pmVersion of ["2026.11.2", "2026.11.7"]) {
    const compatibility = checkExtensionManifestCompatibility(rawManifest, { pmVersion });
    assert.equal(compatibility.compatible, false);
    assert.deepEqual(compatibility.findings.map(({ code, message }) => ({ code, message })), [{
      code: "pm_min_version_unmet",
      message: `Requires pm >= 2026.11.8 but the target is pm ${pmVersion}; the loader skips the extension.`,
    }]);
  }
  await harness.deactivate();
});

test("an environment registers idempotently by canonical content and can be listed and shown", async () => {
  const { root, pmRoot, harness } = await workspace();
  const file = join(root, "grid.json");
  await assert.rejects(
    harness.runCommand({ command: "rl env register", pmRoot, options: { file: join(root, "absent.json") } }),
    /Environment file could not be read/,
  );
  writeFileSync(file, JSON.stringify(SPEC));
  const first = resultOf(await harness.runCommand({ command: "rl env register", pmRoot, options: { file } }));
  assert.equal(first.created, true);
  assert.match(first.id ?? "", /^rl-env-grid-world-3-[0-9a-f]{12}$/);
  const second = resultOf(await harness.runCommand({ command: "rl env register", pmRoot, options: { file } }));
  assert.equal(second.created, false);
  assert.equal(second.id, first.id);

  const listed = resultOf(await harness.runCommand({ command: "rl env list", pmRoot }));
  assert.equal(listed.details?.count, 1);
  const shown = resultOf(await harness.runCommand({ command: "rl env show", pmRoot, args: [first.id!] }));
  assert.equal(shown.details?.version, "3");
  assert.match(String(shown.details?.body), /reward_specification/);
  const updateOptions = { message: "simulate an identity collision", affectedVersion: "different" };
  await new PmClient({ pmRoot, author: "pm-rl-test" }).update(first.id!, updateOptions);
  await assert.rejects(
    harness.runCommand({ command: "rl env register", pmRoot, options: { file } }),
    /already exists with a different specification hash/,
  );
});

test("a changed reward specification registers as a new version rather than overwriting the referenced one", async () => {
  const { root, pmRoot, harness } = await workspace();
  const originalFile = join(root, "original.json");
  writeFileSync(originalFile, JSON.stringify(SPEC));
  const first = resultOf(await harness.runCommand({ command: "rl env register", pmRoot, options: { file: originalFile } }));
  assert.equal(first.created, true);
  const changedFile = join(root, "changed.json");
  writeFileSync(changedFile, JSON.stringify({ ...SPEC, reward_specification: { goal: 999 } }));
  const second = resultOf(await harness.runCommand({ command: "rl env register", pmRoot, options: { file: changedFile } }));
  assert.equal(second.created, true);
  assert.notEqual(second.id, first.id);
  const listed = resultOf(await harness.runCommand({ command: "rl env list", pmRoot }));
  assert.equal(listed.details?.count, 2);
});

test("a referenced environment is refused at the write boundary by the command, SDK, and direct core routes", async () => {
  const { root, pmRoot, harness } = await workspace();
  // Exercise the shipped archive. The CLI refuses a source-directory install
  // once dependency trees make its bounded scan incomplete.
  const packOutput = npmPack("silent", root, { cwd: process.cwd() });
  // npm 10 on Node 22 also prints the prepare script's output to stdout.
  const archive = packOutput.trim().split(/\r?\n/).at(-1);
  assert.ok(archive && /^pm-rl-.*\.tgz$/.test(archive), "npm pack did not return the pm-rl archive as its final line");
  const host = resolvePackedHost("project-local", process.cwd(), process.env);
  /** Exercise the real packaged extension through the pinned repository host. */
  const invoke = (...args: string[]): string => runPackedCommand(host, args, { cwd: root });
  invoke("package", "install", join(root, archive), "--project", "--json");
  const environmentFile = join(root, "environment.json");
  writeFileSync(environmentFile, JSON.stringify(SPEC));
  const environment = resultOf(await harness.runCommand({ command: "rl env register", pmRoot, options: { file: environmentFile } }));
  const run = resultOf(await harness.runCommand({
    command: "rl run start",
    pmRoot,
    args: ["guarded-run"],
    options: { environment: environment.id, algorithm: "PPO" },
  }));
  const client = new PmClient({ pmRoot, author: "pm-rl-test" });
  const before = await client.get(environment.id!, { depth: "deep" });
  const beforeBody = String(before.item.body);
  const historyPath = join(pmRoot, "history", `${environment.id!}.jsonl`);
  const beforeHistory = readFileSync(historyPath, "utf8");
  const changedBody = [
    "# changed",
    "",
    "```json",
    JSON.stringify({ ...SPEC, reward_specification: { goal: 999 } }, null, 2),
    "```",
  ].join("\n");
  assert.throws(() => invoke("update", environment.id!, "--body", changedBody, "--message", "attempt guarded edit", "--json"),
    (error: unknown) => {
      assert.ok(error instanceof Error && "status" in error && typeof error.status === "number" && error.status !== 0);
      assert.ok("stdout" in error && "stderr" in error);
      assert.match(`${error.stdout}\n${error.stderr}`, /immutable|environment_referenced/);
      return true;
    });

  await assert.rejects(
    client.update(environment.id!, { body: changedBody, message: "attempt SDK edit" }),
    /immutable/,
  );

  await assert.rejects(
    runWithActiveExtensions({ path: pmRoot }, () => runUpdate(
      environment.id!,
      { body: changedBody, message: "attempt direct core edit" },
      { json: true, path: pmRoot, author: "pm-rl-test" },
    )),
    /immutable/,
  );

  const after = await client.get(environment.id!, { depth: "deep" });
  assert.equal(after.item.body, beforeBody);
  assert.equal(readFileSync(historyPath, "utf8"), beforeHistory);
  assert.equal(run.details?.environment_id, environment.id);
});

/**
 * Build a host-bound read-only SDK for the mutation guard from a real PmClient.
 *
 * The guard's `context.sdk.list()` returns full `ItemMetadata` so the
 * reference scan can inspect `type`, `environment`, and `dependencies`.
 * `listAllItemMetadataLight` is the public client method that materialises
 * exactly that projection without heavy bodies.
 */
function mutationGuardSdk(client: PmClient): ExtensionMutationGuardSdk {
  return {
    list: () => client.listAllItemMetadataLight(),
    get: async (id: string) => {
      try {
        const result = await client.get(id, { depth: "deep" });
        return { item: result.item as ItemMetadata, body: result.item.body ?? "" };
      } catch {
        return null;
      }
    },
  };
}

/** Construct a synthetic before-mutation context for one item and operation. */
function mutationContext(
  pmRoot: string,
  operation: string,
  before: ItemDocument | null,
  sdk: ExtensionMutationGuardSdk,
  changedFields: readonly string[] = ["body"],
): BeforeMutationHookContext {
  return {
    pm_root: pmRoot,
    operation,
    before,
    after: null,
    changed_fields: changedFields,
    actor: { author: "pm-rl-test", author_source: "asserted", principal: "pm-rl-test" },
    dry_run: false,
    sdk,
  };
}

test("the mutation guard allows a create because before is null", async () => {
  const { pmRoot, harness } = await workspace();
  const client = new PmClient({ pmRoot, author: "pm-rl-test" });
  const sdk = mutationGuardSdk(client);
  // A create has no prior item state; the guard must not block it.
  await harness.runMutationGuard({
    context: mutationContext(pmRoot, "create", null, sdk),
  });
});

test("the mutation guard allows a mutation to a non-Environment item", async () => {
  const { pmRoot, harness } = await workspace();
  const client = new PmClient({ pmRoot, author: "pm-rl-test" });
  const issue = await client.create({
    id: "non-env-item",
    title: "Not an environment",
    type: "Issue",
    status: "open",
  });
  const before: ItemDocument = {
    metadata: { ...issue.item, type: "Issue" } as ItemMetadata,
    body: String(issue.item.body ?? ""),
  };
  await harness.runMutationGuard({
    context: mutationContext(pmRoot, "update", before, mutationGuardSdk(client)),
  });
});

test("the mutation guard allows a mutation to an unreferenced Environment", async () => {
  const { root, pmRoot, harness } = await workspace();
  const environmentFile = join(root, "environment.json");
  writeFileSync(environmentFile, JSON.stringify(SPEC));
  const environment = resultOf(await harness.runCommand({ command: "rl env register", pmRoot, options: { file: environmentFile } }));
  const client = new PmClient({ pmRoot, author: "pm-rl-test" });
  // A reference-type item with no dependency edges and a non-matching
  // `environment` field exercises the `dependencies ?? false` branch of
  // `metadataReferencesEnvironment`: the type check passes, the environment
  // field does not match, and `dependencies` is undefined so `?? false` fires.
  await client.create({
    id: "run-without-deps",
    title: "Run without deps",
    type: "Run",
    status: "in_progress",
    environment: "some-other-env",
  });
  const existing = await client.get(environment.id!, { depth: "deep" });
  const before: ItemDocument = {
    metadata: existing.item as ItemMetadata,
    body: String(existing.item.body ?? ""),
  };
  // No run or generation references this environment yet, so the guard allows.
  await harness.runMutationGuard({
    context: mutationContext(pmRoot, "update", before, mutationGuardSdk(client)),
  });
});

test("the mutation guard refuses an update to a referenced Environment through the source hook", async () => {
  const { root, pmRoot, harness } = await workspace();
  const environmentFile = join(root, "environment.json");
  writeFileSync(environmentFile, JSON.stringify(SPEC));
  const environment = resultOf(await harness.runCommand({ command: "rl env register", pmRoot, options: { file: environmentFile } }));
  // Two runs reference the same environment so the sort comparator in the
  // guard's reference list is exercised (it is never called for 0 or 1 items).
  await harness.runCommand({
    command: "rl run start",
    pmRoot,
    args: ["hook-guarded-run-a"],
    options: { environment: environment.id, algorithm: "PPO" },
  });
  await harness.runCommand({
    command: "rl run start",
    pmRoot,
    args: ["hook-guarded-run-b"],
    options: { environment: environment.id, algorithm: "DQN" },
  });
  const client = new PmClient({ pmRoot, author: "pm-rl-test" });
  const existing = await client.get(environment.id!, { depth: "deep" });
  const before: ItemDocument = {
    metadata: existing.item as ItemMetadata,
    body: String(existing.item.body ?? ""),
  };
  // The Runs' `environment` field references this Environment, so the guard refuses.
  await assert.rejects(
    harness.runMutationGuard({
      context: mutationContext(pmRoot, "update", before, mutationGuardSdk(client)),
    }),
    /immutable/,
  );
});

test("the mutation guard refuses a close and a delete to a referenced Environment", async () => {
  const { root, pmRoot, harness } = await workspace();
  const environmentFile = join(root, "environment.json");
  writeFileSync(environmentFile, JSON.stringify(SPEC));
  const environment = resultOf(await harness.runCommand({ command: "rl env register", pmRoot, options: { file: environmentFile } }));
  await harness.runCommand({
    command: "rl run start",
    pmRoot,
    args: ["hook-close-delete-run"],
    options: { environment: environment.id, algorithm: "PPO" },
  });
  const client = new PmClient({ pmRoot, author: "pm-rl-test" });
  const existing = await client.get(environment.id!, { depth: "deep" });
  const before: ItemDocument = {
    metadata: existing.item as ItemMetadata,
    body: String(existing.item.body ?? ""),
  };
  const sdk = mutationGuardSdk(client);
  // Every operation that would change the Environment is refused, not just update.
  await assert.rejects(
    harness.runMutationGuard({ context: mutationContext(pmRoot, "close", before, sdk, ["status"]) }),
    /immutable/,
  );
  await assert.rejects(
    harness.runMutationGuard({ context: mutationContext(pmRoot, "delete", before, sdk, ["*"]) }),
    /immutable/,
  );
});

test("the mutation guard refuses when a dependency edge references the Environment", async () => {
  const { root, pmRoot, harness } = await workspace();
  const environmentFile = join(root, "environment.json");
  writeFileSync(environmentFile, JSON.stringify(SPEC));
  const environment = resultOf(await harness.runCommand({ command: "rl env register", pmRoot, options: { file: environmentFile } }));
  // A Benchmark stores contamination edges as typed dependency edges WITHOUT
  // setting the `environment` metadata field. This exercises the `dependencies`
  // branch of `metadataReferencesEnvironment` independently of the
  // `environment`-field branch.
  const benchmarkFile = join(root, "benchmark.json");
  writeFileSync(benchmarkFile, JSON.stringify({
    name: "Contam Bench",
    version: "1",
    task_suite: ["task-a"],
    scoring_function: "mean",
    pass_criteria: "score \u003e 0.5",
    direction: "maximize",
    contaminated_environments: [environment.id!],
  }));
  await harness.runCommand({
    command: "rl benchmark register",
    pmRoot,
    options: { file: benchmarkFile },
  });
  const client = new PmClient({ pmRoot, author: "pm-rl-test" });
  const existing = await client.get(environment.id!, { depth: "deep" });
  const before: ItemDocument = {
    metadata: existing.item as ItemMetadata,
    body: String(existing.item.body ?? ""),
  };
  await assert.rejects(
    harness.runMutationGuard({
      context: mutationContext(pmRoot, "update", before, mutationGuardSdk(client)),
    }),
    /immutable/,
  );
});

test("the mutation guard allows an Environment referenced only by a non-reference type", async () => {
  const { root, pmRoot, harness } = await workspace();
  const environmentFile = join(root, "environment.json");
  writeFileSync(environmentFile, JSON.stringify(SPEC));
  const environment = resultOf(await harness.runCommand({ command: "rl env register", pmRoot, options: { file: environmentFile } }));
  // MergeOutcome is NOT in ENVIRONMENT_REFERENCE_TYPES, so even if it carries
  // an environment dependency edge the guard does not consider it a reference.
  const client = new PmClient({ pmRoot, author: "pm-rl-test" });
  await client.create({
    id: "merge-outcome-with-dep",
    title: "Merge outcome referencing env",
    type: "MergeOutcome",
    status: "open",
    dep: [environment.id!],
  });
  const existing = await client.get(environment.id!, { depth: "deep" });
  const before: ItemDocument = {
    metadata: existing.item as ItemMetadata,
    body: String(existing.item.body ?? ""),
  };
  await harness.runMutationGuard({
    context: mutationContext(pmRoot, "update", before, mutationGuardSdk(client)),
  });
});

test("a real run links exact provenance, appends NDJSON metrics, reads them in step order, and finishes", async () => {
  const { root, pmRoot, harness } = await workspace();
  const environmentFile = join(root, "environment.json");
  const configFile = join(root, "config.json");
  const metricFile = join(root, "metrics.ndjson");
  writeFileSync(environmentFile, JSON.stringify(SPEC));
  writeFileSync(configFile, JSON.stringify({ learning_rate: 0.001, seed: 7 }));
  writeFileSync(metricFile, [
    '{"step":2,"metric":"episode_return","value":8}',
    '{"step":0,"metric":"episode_return","value":1}',
    '{"step":1,"metric":"loss","value":0.5}',
  ].join("\n"));
  const environment = resultOf(await harness.runCommand({ command: "rl env register", pmRoot, options: { file: environmentFile } }));
  const started = resultOf(await harness.runCommand({
    command: "rl run start",
    pmRoot,
    args: ["training-seed-7"],
    options: { environment: environment.id, algorithm: "PPO", configFile },
  }));
  assert.equal(started.created, true);
  assert.equal(started.details?.environment_id, environment.id);

  const logged = resultOf(await harness.runCommand({ command: "rl run log", pmRoot, args: [started.id!], options: { file: metricFile } }));
  // These bounds describe stream arrival order; `show` separately sorts by numeric step.
  assert.equal(logged.details?.appended, 3);
  assert.equal(logged.details?.segments, 1);
  assert.ok(Number(logged.details?.stored_bytes) > 0);
  assert.equal(logged.details?.first_step, 2);
  assert.equal(logged.details?.last_step, 1);
  const shown = resultOf(await harness.runCommand({ command: "rl run show", pmRoot, args: [started.id!] }));
  const events = shown.details?.events as Array<{ step: number }>;
  assert.deepEqual(events.map((event) => event.step), [0, 1, 2]);
  assert.equal(shown.details?.comments, 0);

  const finished = resultOf(await harness.runCommand({ command: "rl run finish", pmRoot, args: [started.id!], options: { reason: "budget exhausted" } }));
  assert.equal(finished.details?.status, "closed");
  await assert.rejects(
    harness.runCommand({ command: "rl run log", pmRoot, args: [started.id!], options: { file: metricFile } }),
    /only an in-progress run accepts metrics/,
  );
});

test("two real Git branches merge independently appended run metrics without loss", async () => {
  const { root, pmRoot, harness } = await workspace();
  const environmentFile = join(root, "environment.json");
  const agentAFile = join(root, "agent-a.ndjson");
  const agentBFile = join(root, "agent-b.ndjson");
  writeFileSync(environmentFile, JSON.stringify(SPEC));
  writeFileSync(agentAFile, '{"step":1,"metric":"reward","value":3}');
  // Equal payloads are distinct accepted log occurrences. Note metadata gives
  // each branch occurrence identity; payload-level deduplication would lose one.
  writeFileSync(agentBFile, '{"step":1,"metric":"reward","value":3}');

  execFileSync("git", ["init", "-b", "main"], { cwd: root });
  execFileSync("git", ["config", "user.name", "pm-rl-test"], { cwd: root });
  execFileSync("git", ["config", "user.email", "pm-rl-test@example.invalid"], { cwd: root });
  execFileSync("pm", ["merge", "install"], { cwd: root });
  const environment = resultOf(await harness.runCommand({ command: "rl env register", pmRoot, options: { file: environmentFile } }));
  const run = resultOf(await harness.runCommand({
    command: "rl run start",
    pmRoot,
    args: ["concurrent-sweep"],
    options: { environment: environment.id, algorithm: "PPO" },
  }));
  execFileSync("git", ["add", ".agents", ".gitattributes"], { cwd: root });
  execFileSync("git", ["commit", "-m", "Seed shared run"], { cwd: root });

  execFileSync("git", ["switch", "-c", "agent-a"], { cwd: root });
  const agentA = resultOf(await harness.runCommand({ command: "rl run log", pmRoot, args: [run.id!], options: { file: agentAFile } }));
  assert.equal(agentA.details?.appended, 1);
  execFileSync("git", ["add", ".agents"], { cwd: root });
  execFileSync("git", ["commit", "-m", "Agent A metric"], { cwd: root });

  execFileSync("git", ["switch", "main"], { cwd: root });
  execFileSync("git", ["switch", "-c", "agent-b"], { cwd: root });
  const agentB = resultOf(await harness.runCommand({ command: "rl run log", pmRoot, args: [run.id!], options: { file: agentBFile } }));
  assert.equal(agentB.details?.appended, 1);
  execFileSync("git", ["add", ".agents"], { cwd: root });
  execFileSync("git", ["commit", "-m", "Agent B metric"], { cwd: root });

  execFileSync("git", ["switch", "agent-a"], { cwd: root });
  execFileSync("git", ["merge", "--no-edit", "agent-b"], { cwd: root });
  const shown = resultOf(await harness.runCommand({ command: "rl run show", pmRoot, args: [run.id!] }));
  assert.deepEqual(shown.details?.events, [
    { step: 1, metric: "reward", value: 3 },
    { step: 1, metric: "reward", value: 3 },
  ]);
});

test("a run can use an empty configuration while malformed or missing inputs fail closed", async () => {
  const { root, pmRoot, harness } = await workspace();
  const environmentFile = join(root, "environment.json");
  writeFileSync(environmentFile, JSON.stringify(SPEC));
  const environment = resultOf(await harness.runCommand({ command: "rl env register", pmRoot, options: { file: environmentFile } }));
  const started = resultOf(await harness.runCommand({ command: "rl run start", pmRoot, args: ["empty-config"], options: { environment: environment.id, algorithm: "DQN" } }));
  assert.equal(started.details?.config_hash, hashJson({}));
  await assert.rejects(
    harness.runCommand({ command: "rl run finish", pmRoot, args: [started.id!], options: { reason: "no data" } }),
    /has no metric events and cannot be finished/,
  );

  const invalidConfig = join(root, "bad.json");
  writeFileSync(invalidConfig, "not-json");
  await assert.rejects(
    harness.runCommand({ command: "rl run start", pmRoot, args: ["bad-config"], options: { environment: environment.id, algorithm: "DQN", configFile: invalidConfig } }),
    /not valid JSON/,
  );
  await assert.rejects(
    harness.runCommand({ command: "rl run start", pmRoot, args: ["missing-config"], options: { environment: environment.id, algorithm: "DQN", configFile: join(root, "absent.json") } }),
    /could not be read/,
  );

  const malformedMetrics = join(root, "malformed.ndjson");
  writeFileSync(malformedMetrics, '{"step":0,"metric":"reward","value":1}\nnot-json\n');
  const historyPath = join(pmRoot, "history", `${started.id}.jsonl`);
  const historyBefore = readFileSync(historyPath);
  await assert.rejects(
    harness.runCommand({ command: "rl run log", pmRoot, args: [started.id!], options: { file: malformedMetrics } }),
    (error) => {
      assert.ok(isPmCliExpectedError(error));
      assert.equal(error.context.code, "malformed_line");
      assert.equal(error.exitCode, EXIT_CODE.USAGE);
      assert.match(error.message, /^Line 2 is not valid JSON/);
      return true;
    },
  );
  assert.deepEqual(readFileSync(historyPath), historyBefore);

  const emptyMetrics = join(root, "empty.ndjson");
  writeFileSync(emptyMetrics, "\n");
  await assert.rejects(
    harness.runCommand({ command: "rl run log", pmRoot, args: [started.id!], options: { file: emptyMetrics } }),
    /contains no events/,
  );
  await assert.rejects(
    harness.runCommand({ command: "rl run log", pmRoot, args: [started.id!], options: { file: join(root, "absent.ndjson") } }),
    /could not be read/,
  );
  const stdinDescriptor = Object.getOwnPropertyDescriptor(process.stdin, "isTTY");
  Object.defineProperty(process.stdin, "isTTY", { configurable: true, value: true });
  try {
    await assert.rejects(
      harness.runCommand({ command: "rl run log", pmRoot, args: [started.id!] }),
      /requires --file or piped NDJSON/,
    );
  } finally {
    if (stdinDescriptor === undefined) delete (process.stdin as { isTTY?: boolean }).isTTY;
    else Object.defineProperty(process.stdin, "isTTY", stdinDescriptor);
  }
  await withStdin((async function* () {})(), async () => {
    await assert.rejects(
      harness.runCommand({ command: "rl run log", pmRoot, args: [started.id!] }),
      /contains no events/,
    );
  });

  const client = new PmClient({ pmRoot, author: "pm-rl-test" });
  const incomplete = await client.create({
    id: "incomplete-environment",
    title: "Incomplete environment",
    type: "Environment",
    status: "open",
  });
  await assert.rejects(
    harness.runCommand({ command: "rl run start", pmRoot, args: ["unattributable"], options: { environment: incomplete.item.id, algorithm: "DQN" } }),
    /has no specification affected_version/,
  );

  const malformedOptions = {
    id: "malformed-environment",
    title: "Malformed environment",
    type: "Environment",
    status: "open",
    body: "This body has no JSON fence.",
    message: "seed malformed environment",
    affectedVersion: hashJson(SPEC),
  };
  const malformed = await client.create(malformedOptions);
  await assert.rejects(
    harness.runCommand({ command: "rl run start", pmRoot, args: ["malformed-source"], options: { environment: malformed.item.id, algorithm: "DQN" } }),
    /has no JSON specification fence/,
  );

  const changedSpec: EnvironmentSpec = { ...SPEC, reward_specification: { goal: 100 } };
  await client.update(environment.id!, {
    body: `# changed\n\n\`\`\`json\n${JSON.stringify(changedSpec, null, 2)}\n\`\`\``,
    message: "simulate a forbidden in-place environment mutation",
  });
  await assert.rejects(
    harness.runCommand({ command: "rl run start", pmRoot, args: ["mutated-source"], options: { environment: environment.id, algorithm: "DQN" } }),
    /no longer matches its content-addressed identity/,
  );
});

test("repeated realistic metric batches retain every event with measured bounded history amplification", async (context) => {
  const { root, pmRoot, harness } = await workspace();
  const environmentFile = join(root, "environment.json");
  const metricFile = join(root, "metrics.ndjson");
  writeFileSync(environmentFile, JSON.stringify(SPEC));
  const environment = resultOf(await harness.runCommand({ command: "rl env register", pmRoot, options: { file: environmentFile } }));
  const run = resultOf(await harness.runCommand({ command: "rl run start", pmRoot, args: ["sustained-rate"], options: { environment: environment.id, algorithm: "PPO" } }));
  let canonicalInputBytes = 0;
  let storedSegmentBytes = 0;
  const batches = 40;
  const eventsPerBatch = 250;
  for (let batch = 0; batch < batches; batch += 1) {
    const input = Array.from({ length: eventsPerBatch }, (_value, offset) => JSON.stringify({
      step: batch * eventsPerBatch + offset,
      metric: offset % 10 === 0 ? "episode_return" : "loss",
      value: (batch * eventsPerBatch + offset) / 100,
      tags: { worker: `worker-${batch % 4}` },
    })).join("\n");
    canonicalInputBytes += Buffer.byteLength(input);
    writeFileSync(metricFile, input);
    const logged = resultOf(await harness.runCommand({ command: "rl run log", pmRoot, args: [run.id!], options: { file: metricFile } }));
    assert.equal(logged.details?.appended, eventsPerBatch);
    assert.equal(logged.details?.segments, 1);
    storedSegmentBytes += Number(logged.details?.stored_bytes);
  }
  const shown = resultOf(await harness.runCommand({ command: "rl run show", pmRoot, args: [run.id!] }));
  assert.equal((shown.details?.events as unknown[]).length, batches * eventsPerBatch);
  const historyBytes = statSync(join(pmRoot, "history", `${run.id!}.jsonl`)).size;
  assert.ok(storedSegmentBytes < canonicalInputBytes * 0.2, `${storedSegmentBytes} compressed bytes for ${canonicalInputBytes} input bytes`);
  assert.ok(historyBytes < canonicalInputBytes * 0.7, `${historyBytes} history bytes for ${canonicalInputBytes} input bytes`);
  context.diagnostic(`${batches * eventsPerBatch} events: ${canonicalInputBytes} input bytes, ${storedSegmentBytes} segment bytes, ${historyBytes} total history bytes`);
});

test("domain commands reject missing arguments, options and wrong item types and can run without SDK injection", async () => {
  const { pmRoot, harness } = await workspace();
  await assert.rejects(harness.runCommand({ command: "rl env show", pmRoot }), /requires an environment id/);
  await assertMissingHostOption(harness, { command: "rl run finish", pmRoot, args: ["unknown"] }, "--reason");
  const wrong = await new PmClient({ pmRoot, author: "pm-rl-test" }).create({
    id: "wrong-type",
    title: "Not an environment",
    type: "Issue",
    status: "open",
  });
  await assert.rejects(harness.runCommand({ command: "rl env show", pmRoot, args: [wrong.item.id] }), /expected Environment/);
  const listed = resultOf(await harness.runCommand({ command: "rl env list", pmRoot, global: { author: "fallback-test" } }));
  assert.equal(listed.details?.count, 0, "the public real-client fallback must work while the harness omits sdk");
  const command = RL_COMMANDS.find((candidate) => candidate.name === "rl env list");
  assert.ok(command?.run !== undefined);
  const client = new PmClient({ pmRoot, author: "injected-test" });
  const injectedSdk = { client } as NonNullable<CommandHandlerContext["sdk"]>;
  const injected = await command.run({ command: "rl env list", args: [], options: {}, global: {}, pm_root: pmRoot, sdk: injectedSdk }) as RlCommandResult;
  assert.equal(injected.details?.count, 0);
});

test("metric history reads refuse an SDK omission envelope even after requesting unbounded output", async (testContext) => {
  const { root, pmRoot, harness } = await workspace();
  const environmentFile = join(root, "omission-environment.json");
  writeFileSync(environmentFile, JSON.stringify(SPEC));
  const environment = resultOf(await harness.runCommand({ command: "rl env register", pmRoot, options: { file: environmentFile } }));
  const run = resultOf(await harness.runCommand({
    command: "rl run start",
    pmRoot,
    args: ["omitted-history"],
    options: { environment: environment.id, algorithm: "PPO" },
  }));
  const client = new PmClient({ pmRoot, author: "pm-rl-test" });
  testContext.mock.method(client, "notes", async () => ({
    output_budget_exceeded: {
      omitted_result: true,
      reason: "requested_budget_infeasible",
      restore_with: "retry unbounded",
      recovery: { outputBudget: "unbounded" },
    },
    read_output: {},
  }) as never);
  const command = RL_COMMANDS.find((candidate) => candidate.name === "rl run show");
  assert.ok(command?.run !== undefined);
  const sdk = { client } as NonNullable<CommandHandlerContext["sdk"]>;
  await assert.rejects(
    command.run({ command: "rl run show", args: [run.id!], options: {}, global: {}, pm_root: pmRoot, sdk }),
    /note history was omitted despite an unbounded read request/,
  );
});

test("fallback mutations honor the option, environment and project author on real trackers", async () => {
  const { root, pmRoot } = await workspace();
  const command = RL_COMMANDS.find((candidate) => candidate.name === "rl env register");
  assert.ok(command?.run !== undefined);
  const previousAuthor = process.env.PM_AUTHOR;
  try {
    delete process.env.PM_AUTHOR;
    for (const [expected, global] of [
      ["pm-rl-test", undefined],
      ["environment-author", { author: "   " }],
      ["explicit-author", { author: "explicit-author" }],
    ] as const) {
      const file = join(root, `${expected}.json`);
      writeFileSync(file, JSON.stringify({ ...SPEC, name: expected }));
      const result = await command.run({ command: "rl env register", args: [], options: { file }, pm_root: pmRoot,
        ...(global === undefined ? {} : { global }),
      } as CommandHandlerContext) as RlCommandResult;
      const history = readFileSync(join(pmRoot, "history", `${result.id}.jsonl`), "utf8");
      assert.equal(JSON.parse(history.split("\n")[0]).author, expected);
      process.env.PM_AUTHOR = "environment-author";
    }
  } finally {
    if (previousAuthor === undefined) delete process.env.PM_AUTHOR;
    else process.env.PM_AUTHOR = previousAuthor;
  }
});

test("loop promotion uses the project author and explains an incomplete approval without global options", async () => {
  const { pmRoot } = await workspace();
  const command = RL_COMMANDS.find((candidate) => candidate.name === "rl loop run");
  assert.ok(command?.run !== undefined);
  const client = new PmClient({ pmRoot, author: "pm-rl-test" });
  const approval = await client.create({ type: "Decision", title: "Allow one promotion" });
  const context = {
    command: "rl loop run", args: ["author-loop"], pm_root: pmRoot,
    options: { file: "examples/loop-bandit.json", approval: approval.item.id },
  } as unknown as CommandHandlerContext;
  const previousAuthor = process.env.PM_AUTHOR;
  delete process.env.PM_AUTHOR;
  try {
    await assert.rejects(command.run(context), (error: unknown) => isPmCliExpectedError(error)
      && error.context.code === "approval_missing_spec"
      && error.context.item_id === approval.item.id
      && /permitted_promotions/.test(String(error.context.required)));
    await client.update(approval.item.id, { body: '```json\n{"permitted_promotions":1}\n```' });
    const result = await command.run(context) as RlCommandResult;
    const generations = result.details?.generations as { promoted: boolean; promoted_by: string }[];
    assert.equal(generations[0]?.promoted, true);
    assert.equal(generations[0].promoted_by, "pm-rl-test");
  } finally {
    if (previousAuthor !== undefined) process.env.PM_AUTHOR = previousAuthor;
  }
});
