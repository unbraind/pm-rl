/** Behavioral checks for pinned lifecycle roles and released history-prefix identities. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { PmClient } from "@unbrained/pm-cli/sdk/core";
import { EXIT_CODE, init, isPmCliExpectedError, normalizeStatusInput, readSettings } from "@unbrained/pm-cli/sdk/runtime";
import { resolveRuntimeStatusRegistry } from "@unbrained/pm-cli/sdk";
import { buildTrackerDataset, readTrackerDataset, readTrackerSplit, TRACKER_SPLITS } from "../dataset.ts";
import { projectHistoryPrefix } from "../prefix-data.ts";
import { git, withTrackerSources } from "./fixtures/meta-workspace.ts";

const roles = ["train", "meta-validation", "final-test"] as const;
const repos = ["pm-alpha", "pm-beta", "pm-gamma"] as const;

/** Recognize a typed status refusal with the original status and an item ID. */
function isUnknownStatus(error: unknown, item: string, status: string): boolean {
  return isPmCliExpectedError(error) && error.exitCode === EXIT_CODE.USAGE && error.context.code === "dataset_unknown_status"
    && error.context.item_id === item && error.context.details?.status === status && error.message.includes(item) && error.message.includes(status);
}

test("custom lifecycle roles seal histories written by a non-Git SDK tracker", async ({ mock }) => {
  await withTrackerSources(async ({ root, directories }) => {
    const plain = join(root, "plain"); mkdirSync(plain);
    const { path: pmRoot } = await init("prefix-roles", { defaults: true, agentGuidance: "skip", author: "prefix-fixture" }, { cwd: plain, pmRoot: join(plain, ".agents/pm") });
    const client = new PmClient({ cwd: plain, pmRoot, author: "prefix-fixture", noExtensions: true });
    for (const [status, role] of [
      ["queued", ["active", "default_open"]], ["working", ["active"]], ["paused", ["blocked"]],
      ["shipped", ["terminal", "terminal_done"]], ["abandoned", ["terminal", "terminal_canceled"]],
    ] as const) await client.schemaAddStatus(status, { role: [...role], alias: [`alias-${status}`] });
    // Configure the open status explicitly using the SDK's workflow file.
    writeFileSync(join(pmRoot, "schema/workflows.json"), JSON.stringify({ open_status: "queued" }));
    const start = Date.parse("2026-01-01T00:00:00Z");
    const items: string[] = [];
    mock.timers.enable({ apis: ["Date"], now: start });
    try {
      for (let index = 0; index < 20; index += 1) {
        const at = start + index * 100_000;
        mock.timers.setTime(at);
        const { item: { id } } = await client.create({ id: `custom-${index}`, type: "Task", status: "queued", title: "Synthetic feature", description: "Visible description" });
        items.push(id);
        mock.timers.setTime(at + 100);
        await client.update(id, { status: "working" });
        mock.timers.setTime(at + 200);
        await client.update(id, { status: "paused" });
        mock.timers.setTime(at + (index + 1) * 1000);
        await client.update(id, { status: index % 2 === 0 ? "shipped" : "abandoned" });
      }
      mock.timers.setTime(start + 2_000_000);
      await client.update(items[0], { status: "queued", title: "After prediction", tags: "future-only" });
    } finally { mock.timers.reset(); }
    assert.equal(existsSync(join(plain, ".git")), false);
    const schema = (await readSettings(pmRoot)).schema;
    const registry = resolveRuntimeStatusRegistry({ ...schema, statuses: [...schema.statuses, { id: "unclassified", roles: [] }] });
    assert.equal(registry.open_status, "queued");
    const first = readFileSync(join(pmRoot, "history", `${items[0]}.jsonl`), "utf8");
    const byCut = new Map(Array.from({ length: 20 }, (_, seed) => {
      const row = projectHistoryPrefix(first, "public-fixture/pm-alpha", "pin", "custom-0", seed, registry)!;
      return [row.example.history!.elapsed_ms, { row, seed }];
    }));
    assert.equal(byCut.size, 3);
    for (const [index, [elapsed, next]] of ([[0, "in_progress"], [100, "blocked"], [200, "closed"]] as const).entries()) {
      const { row } = byCut.get(elapsed)!;
      assert.deepEqual(row.example.prefix, ["open", "in_progress", "blocked"].slice(0, index + 1));
      assert.deepEqual(row.example.history!.events, ["create", "update", "update"].slice(0, index + 1));
      assert.equal(row.example.history!.fields.filter((field) => field === "tags").length, 1);
      assert.equal(row.next_lifecycle, next);
      assert.equal(row.reopened, "true");
      assert.equal(row.remaining_ms, 1000 - elapsed);
    }
    const aliased = first.replace('"value":"working"', '"value":" ALIAS-WORKING "');
    assert.notEqual(aliased, first);
    const project = (history: string, seed: number) => projectHistoryPrefix(history, "public-fixture/pm-alpha", "pin", "custom-0", seed, registry);
    for (let seed = 0; seed < 8; seed += 1) assert.deepEqual(project(aliased, seed), project(first, seed));
    const futureDated = first.replace("2026-01-01T00:00:00.100Z", "2026-01-01T00:00:00.300Z");
    assert.notEqual(futureDated, first);
    assert.equal(project(futureDated, byCut.get(200)!.seed), null);
    const undated = first.replace("2026-01-01T00:00:00.100Z", "undated");
    assert.notEqual(undated, first);
    assert.equal(project(undated, byCut.get(200)!.seed), null);
    const reopening = first.lastIndexOf('"value":"queued"');
    const retired = `${first.slice(0, reopening)}"value":"retired"${first.slice(reopening + '"value":"queued"'.length)}`;
    for (let seed = 0; seed < 8; seed += 1) assert.deepEqual(project(retired, seed), { ...project(first, seed), reopened: "false" });
    for (const [history, status] of [
      [first.replace('"value":"working"', '"value":"unclassified"'), "unclassified"],
      [first.replace('"value":"paused"', '"value":"unknown"'), "unknown"],
      [first.replace('"value":"paused"', '"omitted":"paused"'), "undefined"],
    ]) assert.throws(() => project(history, 42), (error) => isUnknownStatus(error, "custom-0", status));

    const selected = directories.slice(0, 3);
    const capture = (directory: string) => {
      const project = dirname(dirname(directory));
      cpSync(pmRoot, directory, { recursive: true });
      git(project, ["add", "--", ".agents/pm/settings.json", ".agents/pm/schema", ".agents/pm/history"]);
      git(project, ["-c", "user.name=Public Fixture", "-c", "user.email=public@example.test", "commit", "-qm", "Pin real SDK histories and schema"]);
      return git(project, ["rev-parse", "HEAD"]);
    };
    for (const directory of selected) git(dirname(dirname(directory)), ["rm", "-qr", ".agents/pm/history"]);
    const pins = selected.map((directory, index) => ({ repo: `public-fixture/${repos[index]}`, commit: capture(directory), role: roles[index] }));
    const options = { task: "history-prefix" as const, pins };
    const output = join(plain, "sealed");
    const sealed = buildTrackerDataset(selected, output, 42, options);
    assert.deepEqual(readTrackerDataset(output), sealed);
    const rows = TRACKER_SPLITS.flatMap((split) => readTrackerSplit(output, sealed, split));
    assert.equal(rows.length, 60);
    assert.deepEqual(new Set(rows.flatMap((row) => row.prefix)), new Set(["open", "in_progress", "blocked"]));
    assert.ok(sealed.calibration!.candidates[0].counts.canceled > 0);

    await client.schemaAddStatus("underway", { role: ["active"] });
    await client.schemaRemoveStatus("working");
    assert.equal(normalizeStatusInput("working", resolveRuntimeStatusRegistry((await readSettings(pmRoot)).schema)), undefined);
    await client.update(items[0], { status: "underway", title: "Changed after the snapshot" });
    assert.notEqual(capture(selected[0]), pins[0].commit);
    const renamed = join(plain, "renamed");
    assert.deepEqual(buildTrackerDataset(selected, renamed, 42, options), sealed);
    for (const split of TRACKER_SPLITS) assert.deepEqual(readTrackerSplit(renamed, sealed, split), readTrackerSplit(output, sealed, split));
    const refused = join(plain, "unrecognized");
    assert.throws(() => buildTrackerDataset(selected, refused, 42, { task: "history-prefix" }), (error) => isUnknownStatus(error, items[0], "working"));
    assert.equal(existsSync(refused), false);
  });
});

test("origin/main history-prefix fixture reads and rebuilds with exact identities", async () => {
  // Sealed by ef275b844c2b8468d85a46e841aa5f93484d2b27 using this synthetic corpus, before role normalization.
  const fixture = fileURLToPath(new URL("./fixtures/prefix-origin-main/", import.meta.url));
  const expected = readTrackerDataset(fixture);
  assert.equal(expected.digest, "afdd13813d05d23a877f253958c1686ce8199ea3cc8e018e7c9c0a9605024b72");
  assert.equal(expected.calibration!.candidates[0].counts.cancelled, 2);
  await withTrackerSources(async ({ root, directories }) => {
    const selected = directories.slice(0, 3);
    const pins = selected.map((directory, index) => {
      const project = dirname(dirname(directory));
      const keep = index === 0 ? 20 : 1;
      git(project, ["rm", "-q", "--", ...Array.from({ length: 32 - keep }, (_, i) => `.agents/pm/history/item-${i + keep}.jsonl`)]);
      const tree = git(project, ["write-tree"]);
      const date = "2026-01-01T00:00:00Z";
      const commit = execFileSync("git", ["-c", "user.name=Public Fixture", "-c", "user.email=public@example.test", "commit-tree", tree, "-m", "Released prefix fixture"], {
        cwd: project, encoding: "utf8", env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date },
      }).trim();
      return { repo: `public-fixture/${repos[index]}`, commit, role: roles[index] };
    });
    const output = join(root, "rebuilt");
    assert.deepEqual(buildTrackerDataset(selected, output, expected.seed, { task: "history-prefix", pins }), expected);
    for (const split of TRACKER_SPLITS) {
      assert.deepEqual(readTrackerSplit(output, expected, split), readTrackerSplit(fixture, expected, split));
      assert.deepEqual(readFileSync(join(output, `${split}.json`)), readFileSync(join(fixture, `${split}.json`)));
    }
  });
});
