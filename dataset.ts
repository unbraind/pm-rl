import { statePath } from "./state-boundary.ts";
import { parseBoundedJson, encodeBoundedJson } from "./tracker-record.ts";
/** Public, commit-pinned tracker histories projected to a small redistributable lifecycle task. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, posix } from "node:path";
import { resolveRuntimeStatusRegistry, type PmSettings } from "@unbrained/pm-cli/sdk";
import { normalizeStatusInput } from "@unbrained/pm-cli/sdk/runtime";
import { hashJson, type JsonValue } from "./index.ts";
import { calibratePrefixTarget, prefixInnerExample, projectHistoryPrefix, validateHistoryPrefix, validateLifecyclePrefix, type HistoryPrefix, type PrefixProjection, type TargetDistribution } from "./prefix-data.ts";

/** Repository isolation roles; inner held-out items come only from the training repositories. */
export const TRACKER_SPLITS = ["train", "inner-held-out", "meta-validation", "final-test"] as const;
/** One sealed dataset compartment. */
export type TrackerSplit = typeof TRACKER_SPLITS[number];
/** A prefix contains only normalized lifecycle states, never titles, comments, identities or free text. */
export interface TrackerExample {
  readonly id: string;
  readonly repo: string;
  readonly commit: string;
  readonly prefix: readonly string[];
  readonly label: "completed" | "cancelled" | "fast" | "slow";
  readonly history?: HistoryPrefix;
}
/** Snapshot manifest binds split content, repository roles and source license declarations. */
export interface TrackerDataset {
  readonly format: "pm-rl/tracker-dataset/1";
  readonly task: "terminal-disposition" | "history-prefix";
  readonly calibration?: { readonly threshold_ms: number; readonly candidates: readonly TargetDistribution[] };
  readonly seed: number;
  readonly omitted_sources: readonly { readonly repo: string; readonly commit: string; readonly reason: "no_prefixed_terminal_transition" }[];
  readonly sources: readonly { readonly repo: string; readonly commit: string; readonly license: "MIT"; readonly role: "train" | "meta-validation" | "final-test" }[];
  readonly splits: Readonly<Record<TrackerSplit, { readonly digest: string; readonly count: number }>>;
  readonly digest: string;
}

/** Invoke bounded read-only Git/GitHub operations without shell evaluation of tracker content. */
function sourceCommand(command: string, args: string[], cwd: string): string {
  return execFileSync(command, args, { cwd, encoding: "utf8", timeout: 30_000, maxBuffer: 8 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] }).trim();
}

/** Read exact committed pathnames without Git quoting or whitespace normalization, within the source listing bound. */
export function trackerTreePaths(root: string, commit: string, path: string): string[] {
  return execFileSync("git", ["ls-tree", "-r", "--name-only", "-z", commit, "--", path], {
    cwd: root, encoding: "utf8", timeout: 30_000, maxBuffer: 8 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"],
  }).split("\0").filter(Boolean);
}

/** Read selected committed blobs in one bounded Git process, preserving byte lengths for Unicode history. */
export function historyBlobs(root: string, commit: string, paths: readonly string[]): string[] {
  const bytes = execFileSync("git", ["cat-file", "--batch", "-z"], { cwd: root, input: paths.map((path) => `${commit}:${path}\0`).join(""),
    timeout: 30_000, maxBuffer: 64 * 1024 * 1024, stdio: ["pipe", "pipe", "pipe"] });
  let offset = 0;
  return paths.map(() => {
    const end = bytes.indexOf(10, offset);
    const header = bytes.subarray(offset, end).toString("ascii");
    assert.match(header, /^[a-f0-9]{40} blob \d+$/, "dataset_history_blob");
    const length = Number(header.slice(header.lastIndexOf(" ") + 1));
    assert.ok(length <= 8 * 1024 * 1024, "dataset_history_bytes");
    offset = end + 1 + length + 1;
    return bytes.subarray(end + 1, offset - 1).toString("utf8");
  });
}

/** Extract the first terminal outcome from append-only history, excluding that outcome from its prefix. */
export function trackerHistoryExample(history: string, repo: string, commit: string, item: string, registry = resolveRuntimeStatusRegistry({} as PmSettings["schema"])): TrackerExample | null {
  const prefix: string[] = [];
  for (const line of history.split("\n").filter(Boolean)) {
    const event = parseBoundedJson(line) as { patch?: readonly { path: string; value?: unknown; op?: string }[] };
    for (const patch of event.patch ?? []) {
      if (patch.path !== "/metadata/status" || patch.op === "remove") continue;
      const status = normalizeStatusInput(patch.value, registry) ?? String(patch.value);
      if (registry.terminal_statuses.has(status)) {
        if (prefix.length === 0) return null; // Imported terminal snapshots carry no predictive prefix.
        return { id: hashJson({ repo, item }), repo, commit, prefix,
          label: registry.terminal_done_statuses.has(status) ? "completed" : "cancelled" };
      }
      const lifecycle = status === registry.open_status || registry.draft_statuses.has(status) ? "open"
        : registry.blocked_statuses.has(status) ? "blocked" : status === registry.in_progress_status || registry.active_statuses.has(status) ? "in_progress" : status;
      validateLifecyclePrefix([lifecycle]);
      prefix.push(lifecycle);
    }
  }
  return null;
}

/** Resolve status roles from the same immutable Git tree as its histories, never the working schema. */
export function committedTrackerStatusRegistry(root: string, commit: string): ReturnType<typeof resolveRuntimeStatusRegistry> {
  const paths = new Set(trackerTreePaths(root, commit, ".agents/pm"));
  const settingsPath = ".agents/pm/settings.json";
  const settings = paths.has(settingsPath) ? parseBoundedJson(historyBlobs(root, commit, [settingsPath])[0]) as { schema?: PmSettings["schema"] } : {};
  const schema = settings.schema;
  /** Apply identical path, blob and JSON bounds to both committed schema sections. */
  const readSchemaFile = (section: "statuses" | "workflows"): unknown => {
    const file = schema?.files?.[section]?.trim() || `schema/${section}.json`;
    assert.ok(typeof file === "string" && !posix.isAbsolute(file) && !file.includes("\\") && file.split("/").every((part) => part !== ".."), section === "statuses" ? "dataset_status_schema_path" : "dataset_workflow_schema_path");
    const path = posix.normalize(`.agents/pm/${file}`);
    return paths.has(path) ? parseBoundedJson(historyBlobs(root, commit, [path])[0]) : null;
  };
  const value = readSchemaFile("statuses");
  const container = value !== null && typeof value === "object" ? value as Record<string, unknown> : {};
  const definitions = Array.isArray(value) ? value : Array.isArray(container["statuses"]) ? container["statuses"] : Array.isArray(container["definitions"]) ? container["definitions"] : [];
  const workflowValue = readSchemaFile("workflows");
  const workflowContainer = workflowValue !== null && typeof workflowValue === "object" && !Array.isArray(workflowValue) ? workflowValue as Record<string, unknown> : {};
  const workflow = [workflowContainer["workflow"], workflowContainer["workflows"]].find((entry) => entry !== null && typeof entry === "object" && !Array.isArray(entry)) ?? workflowContainer;
  // SDK hydration appends optional file definitions to the normalized inline/default registry.
  const inline = resolveRuntimeStatusRegistry(schema as PmSettings["schema"]);
  return resolveRuntimeStatusRegistry({ ...schema, workflow: { ...schema?.workflow, ...workflow as PmSettings["schema"]["workflow"] }, statuses: [...inline.definitions, ...definitions as PmSettings["schema"]["statuses"]] } as PmSettings["schema"]);
}

/** Explicit task and sealed public commit pins; default builds preserve the original environment. */
export interface TrackerBuildOptions {
  readonly task?: "terminal-disposition" | "history-prefix";
  readonly pins?: readonly { readonly repo: string; readonly commit: string; readonly role: "train" | "meta-validation" | "final-test" }[];
}

/** Shared normalized exclusions for public tracker sources, including repository identities and physical locations. */
export const EXCLUDED_TRACKER_NAMES = Object.freeze(["pm-cli", "pm-hosted-data", "pm-web", "pm-gpt", "pm-observer", "pm-web-hosted"] as const);
/** Apply the same case, whitespace and Unicode normalization at every source-entry boundary. */
export function excludedTrackerName(value: string): boolean { return (EXCLUDED_TRACKER_NAMES as readonly string[]).includes(value.normalize("NFKC").trim().toLowerCase()); }

/** Resolve public-source coordinates only after rejecting raw and physical private path aliases.
 * @internal
 */
export function checkedTrackerSourcePath(directory: string): string {
  /** Normalize every component identically at the caller and resolved boundary. */
  const forbidden = (value: string): boolean => {
    const parts = value.split(/[\\/]/).filter(Boolean).map((part) => part.normalize("NFKC").trim().toLowerCase());
    // Callers supply <repo>/.agents/pm, so the final three components identify the tracker repository.
    // copyImproverSources constructs this fixed layout; buildTrackerDataset additionally validates layout and remote identity.
    // A fleet container may be named pm-cli; the tracker repository itself may not.
    return parts.some((part, index) => excludedTrackerName(part) && (part !== "pm-cli" || index >= parts.length - 3));
  };
  assert.ok(!forbidden(directory), "dataset_forbidden_source");
  const path = realpathSync(directory);
  assert.ok(!forbidden(path), "dataset_forbidden_source");
  return path;
}

/** Verify live public visibility, MIT licensing and the exact commit before copying or reading source content. */
export function verifyPublicTrackerSource(repo: string, commit: string, cwd: string): void {
  assert.match(repo, /^[\w-]+\/pm-[\w-]+$/, "dataset_github_source");
  assert.ok(!excludedTrackerName(repo.split("/")[1]), "dataset_excluded_repo");
  assert.match(commit, /^[a-f0-9]{40}$/, "dataset_commit");
  const metadata = parseBoundedJson(sourceCommand("gh", ["repo", "view", repo, "--json", "visibility,licenseInfo,nameWithOwner"], cwd)) as { visibility: string; licenseInfo: { key: string } | null; nameWithOwner: string } | null;
  assert.ok(metadata?.visibility === "PUBLIC" && metadata.licenseInfo?.key === "mit" && typeof metadata.nameWithOwner === "string" && metadata.nameWithOwner.toLowerCase() === repo.toLowerCase(), "dataset_public_mit_required");
  assert.equal(sourceCommand("gh", ["api", `repos/${repo}/commits/${commit}`, "--jq", ".sha"], cwd), commit, "dataset_public_commit_required");
}

/** Build only from committed public MIT tracker histories; explicitly deny hosted and excluded repositories. */
export function buildTrackerDataset(directories: readonly string[], output: string, seed = 42, options: TrackerBuildOptions = {}): TrackerDataset {
  assert.ok(directories.length >= 3 && directories.length <= 64 && Number.isInteger(seed) && seed >= 0 && seed <= 0xffff_ffff, "dataset_bounds");
  assert.ok(options.task === undefined || ["terminal-disposition", "history-prefix"].includes(options.task), "dataset_task");
  const inspected = directories.map((directory) => {
    const path = checkedTrackerSourcePath(directory);
    const root = dirname(dirname(path));
    assert.equal(path, statePath(root, ".agents", "pm"), "dataset_tracker_directory");
    const remote = sourceCommand("git", ["remote", "get-url", "origin"], root);
    const match = /^(?:https:\/\/github\.com\/|git@github\.com:)([\w-]+\/pm-[\w-]+?)(?:\.git)?$/.exec(remote);
    assert.ok(match !== null, "dataset_github_source");
    const repo = match[1];
    assert.ok(!excludedTrackerName(repo.split("/")[1]), "dataset_excluded_repo");
    const pin = options.pins?.find((source) => source.repo === repo);
    assert.ok(options.pins === undefined || pin !== undefined, "dataset_pin_missing");
    const commit = pin?.commit ?? sourceCommand("git", ["rev-parse", "HEAD"], root);
    verifyPublicTrackerSource(repo, commit, root);
    const registry = committedTrackerStatusRegistry(root, commit);
    const paths = trackerTreePaths(root, commit, ".agents/pm/history");
    assert.ok(paths.length <= 10_000, "dataset_history_limit");
    const examples: TrackerExample[] = [];
    const projections: PrefixProjection[] = [];
    const selected = paths.filter((name) => /^\.agents\/pm\/history\/[\w.-]+\.jsonl$/.test(name));
    const histories = historyBlobs(root, commit, selected);
    for (const [index, file] of selected.entries()) {
      const projection = options.task === "history-prefix" ? projectHistoryPrefix(histories[index], repo, commit, file, seed) : null;
      if (projection !== null) projections.push(projection);
      const example = options.task === "history-prefix" ? projection?.example ?? null : trackerHistoryExample(histories[index], repo, commit, file, registry);
      if (example !== null) examples.push(example);
    }
    return { repo, commit, examples, projections, role: pin?.role };
  });
  assert.equal(new Set(inspected.map((source) => source.repo.toLowerCase())).size, inspected.length, "dataset_duplicate_repo");
  const snapshots = inspected.filter((source) => source.examples.length > 0);
  const omitted_sources = inspected.filter((source) => source.examples.length === 0).map((source) => ({ repo: source.repo, commit: source.commit, reason: "no_prefixed_terminal_transition" as const }));
  assert.ok(snapshots.length >= 3, "dataset_eligible_sources");
  snapshots.sort((a, b) => hashJson({ repo: a.repo, seed }).localeCompare(hashJson({ repo: b.repo, seed })));
  const data: Record<TrackerSplit, TrackerExample[]> = { train: [], "inner-held-out": [], "meta-validation": [], "final-test": [] };
  const trainCount = Math.max(1, Math.floor(snapshots.length * 0.6));
  const validationEnd = Math.max(trainCount + 1, Math.floor(snapshots.length * 0.8));
  // Identical observable prefixes stay together, even across training repositories. This also preserves
  // the process adapter's stricter refusal of duplicate feature/reward content across its inner split.
  const groups = [...new Set(snapshots.slice(0, trainCount).flatMap((source) => source.examples.map((example) => hashJson([...example.prefix]))))].sort();
  const innerGroups = new Set(groups.filter((_group, index) => index % 5 === 0));
  const calibration = options.task === "history-prefix" ? calibratePrefixTarget(snapshots.flatMap((source, index) => (source.role ?? (index < trainCount ? "train" : "other")) === "train" ? source.projections.filter((row) => !prefixInnerExample(row.example.id)) : [])) : undefined;
  const sources = snapshots.map((source, index) => {
    const role: "train" | "meta-validation" | "final-test" = source.role ?? (index < trainCount ? "train" : index < validationEnd ? "meta-validation" : "final-test");
    for (const [index, original] of source.examples.entries()) {
      const example = calibration === undefined ? original : { ...original, label: source.projections[index].remaining_ms <= calibration.threshold_ms ? "fast" as const : "slow" as const };
      const inner = calibration === undefined ? innerGroups.has(hashJson([...example.prefix])) : prefixInnerExample(example.id);
      const split = role === "train" && inner ? "inner-held-out" : role;
      data[split].push(example);
    }
    return { repo: source.repo, commit: source.commit, license: "MIT" as const, role };
  });
  const splits = {} as Record<TrackerSplit, { digest: string; count: number }>;
  for (const split of TRACKER_SPLITS) {
    const examples = data[split].sort((a, b) => a.id.localeCompare(b.id));
    assert.ok(examples.length > 0 && examples.length <= 10_000, "dataset_split_size");
    splits[split] = { digest: hashJson(examples as unknown as JsonValue), count: examples.length };
  }
  const record = { format: "pm-rl/tracker-dataset/1" as const, task: options.task ?? "terminal-disposition", seed, sources, omitted_sources, splits, ...(calibration === undefined ? {} : { calibration }) };
  const manifest = { ...record, digest: hashJson(record as unknown as JsonValue) };
  const files = TRACKER_SPLITS.map((split) => ({ name: `${split}.json`, text: encodeBoundedJson(data[split]) }));
  writeDatasetBundle(output, files, manifest, "dataset.json");
  return manifest;
}

/** Write one dataset bundle: each content file, then the manifest, both created exclusively so a rebuild never overwrites an earlier bundle. */
export function writeDatasetBundle(output: string, files: readonly { readonly name: string; readonly text: string }[], manifest: unknown, manifestName: string): void {
  const manifestText = encodeBoundedJson(manifest, undefined, 2);
  mkdirSync(statePath(output), { recursive: true });
  for (const file of files) writeFileSync(statePath(output, file.name), file.text, { flag: "wx" });
  writeFileSync(statePath(output, manifestName), manifestText, { flag: "wx" });
}

/** Verify a dataset manifest without opening held-out or final-test compartments. */
export function readTrackerDataset(directory: string): TrackerDataset {
  const { digest, ...record } = parseBoundedJson(readFileSync(statePath(directory, "dataset.json"), "utf8")) as TrackerDataset;
  assert.equal(hashJson(record as unknown as JsonValue), digest, "dataset_manifest_identity");
  assert.ok(record.format === "pm-rl/tracker-dataset/1" && ["terminal-disposition", "history-prefix"].includes(record.task), "dataset_format");
  assert.equal(new Set(record.sources.map((source) => source.repo)).size, record.sources.length, "dataset_duplicate_repo");
  return { ...record, digest };
}

/** Open exactly one compartment, verifying content identity, provenance, bounds and repository isolation. */
export function readTrackerSplit(directory: string, manifest: TrackerDataset, split: TrackerSplit): readonly TrackerExample[] {
  const examples = parseBoundedJson(readFileSync(statePath(directory, `${split}.json`), "utf8")) as TrackerExample[];
  const spec = manifest.splits[split];
  assert.equal(hashJson(examples as unknown as JsonValue), spec.digest, "dataset_split_identity");
  assert.ok(examples.length > 0 && examples.length <= 10_000 && examples.length === spec.count, "dataset_split_size");
  assert.equal(new Set(examples.map((example) => example.id)).size, examples.length, "dataset_duplicate_example");
  for (const example of examples) {
    const source = manifest.sources.find((entry) => entry.repo === example.repo);
    const role = split === "inner-held-out" ? "train" : split;
    assert.ok(source !== undefined && source.role === role && source.commit === example.commit && source.license === "MIT", "dataset_repo_leakage");
    assert.ok((manifest.task === "history-prefix" ? ["fast", "slow"] : ["completed", "cancelled"]).includes(example.label), "dataset_label");
    if (manifest.task === "history-prefix") validateHistoryPrefix(example.history!);
    assert.ok(validateLifecyclePrefix(example.prefix), "dataset_prefix");
  }
  return examples;
}

/** A bounded prefix signature with blocked-state sign; neither labels nor repository identity enter the feature. */
export function trackerFeature(example: TrackerExample): number {
  const signature = Number.parseInt(hashJson([...example.prefix]).slice(0, 12), 16) / 0x1000000000000;
  return (0.25 + signature / 4) * (example.prefix.at(-1) === "blocked" ? -1 : 1);
}
