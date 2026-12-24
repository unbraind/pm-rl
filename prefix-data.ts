import { parseBoundedJson } from "./tracker-record.ts";
/** Public-history projections whose observables stop at one seeded event cut. */
import assert from "node:assert/strict";
import { basename } from "node:path";
import { resolveRuntimeStatusRegistry, type PmSettings } from "@unbrained/pm-cli/sdk";
import { createPmCliExpectedError, EXIT_CODE, normalizeStatusInput } from "@unbrained/pm-cli/sdk/runtime";
import { hashJson } from "./index.ts";
import type { TrackerExample } from "./dataset.ts";

/** Default SDK roles for direct projections of histories without a source schema. */
export const DEFAULT_DATASET_STATUS_REGISTRY = resolveRuntimeStatusRegistry({} as PmSettings["schema"]);

/** Project snapshot lifecycle roles onto the serialized dataset vocabulary. */
export function normalizeDatasetStatus(value: unknown, item: string, registry: ReturnType<typeof resolveRuntimeStatusRegistry>) {
  const status = normalizeStatusInput(value, registry);
  if (status !== undefined) {
    if (registry.terminal_statuses.has(status)) {
      // Released next-lifecycle calibration preserves both historical cancellation spellings.
      const lifecycle = registry.terminal_done_statuses.has(status) ? "closed" : value === "cancelled" ? "cancelled" : "canceled";
      return { status, lifecycle, terminal: true };
    }
    if (status === registry.open_status || registry.draft_statuses.has(status)) return { status, lifecycle: "open", terminal: false };
    if (registry.blocked_statuses.has(status)) return { status, lifecycle: "blocked", terminal: false };
    if (status === registry.in_progress_status || registry.active_statuses.has(status)) return { status, lifecycle: "in_progress", terminal: false };
  }
  const itemId = basename(item, ".jsonl");
  const invalid = (JSON.stringify(value) ?? "undefined").replace(/^"|"$/g, "").slice(0, 128);
  throw createPmCliExpectedError(`dataset_unknown_status: ${invalid} (item ${itemId})`, {
    exitCode: EXIT_CODE.USAGE, context: { code: "dataset_unknown_status", item_id: itemId, details: { status: invalid } },
  });
}

/** Bounded, identity-free inputs available before the future close event. */
export interface HistoryPrefix {
  readonly events: readonly string[];
  readonly fields: readonly string[];
  readonly words: readonly number[];
  readonly elapsed_ms: number;
  readonly authors: number;
}
/** Unlabelled duration is sealed by the builder after training-only calibration. */
export interface PrefixProjection {
  readonly example: TrackerExample;
  readonly remaining_ms: number;
  readonly next_lifecycle: string;
  readonly reopened: string;
  readonly item_type: string;
}
/** Candidate frequencies describe only training examples, never either outer holdout. */
export interface TargetDistribution {
  readonly target: string;
  readonly counts: Readonly<Record<string, number>>;
  readonly samples: number;
  readonly majority: number;
}
/** Stable item assignment preserves one item per compartment, independent of its features and target. */
export function prefixInnerExample(id: string): boolean { return Number.parseInt(id.slice(0, 8), 16) % 5 === 0; }

/** Empty lifecycle prefixes are ineligible; unknown nonterminal statuses refuse before sealing or reading. */
export function validateLifecyclePrefix(prefix: readonly string[]): boolean {
  for (const status of prefix) assert.ok(["open", "in_progress", "blocked"].includes(status), `dataset_unknown_status: ${status.slice(0, 32)}`);
  return prefix.length > 0;
}

/** Extract lifecycle and content changes without retaining author identities or raw public text. */
export function projectHistoryPrefix(history: string, repo: string, commit: string, item: string, seed: number, registry = DEFAULT_DATASET_STATUS_REGISTRY): PrefixProjection | null {
  const events = history.split("\n").filter(Boolean).map((line) => parseBoundedJson(line) as {
    ts?: string; author?: string; op?: string; patch?: readonly { path: string; value?: unknown; op?: string }[];
  });
  const changes = events.flatMap((event, index) => (event.patch ?? []).filter((patch) => patch.path === "/metadata/status" && patch.op !== "remove")
    .map((patch) => ({ index, value: patch.value })));
  const states: (ReturnType<typeof normalizeDatasetStatus> & { index: number })[] = [];
  // The first terminal state decides the example, so a later unknown status cannot refuse it.
  for (const { index, value } of changes) {
    states.push({ index, ...normalizeDatasetStatus(value, item, registry) });
    if (states.at(-1)!.terminal) break;
  }
  const terminal = states.find((state) => state.terminal);
  if (terminal === undefined || terminal.index === 0) return null;
  const id = hashJson({ repo, item });
  const cut = Number.parseInt(hashJson({ id, seed }).slice(0, 8), 16) % terminal.index;
  const lifecycle = states.filter((state) => state.index <= cut).map((state) => state.lifecycle);
  if (!validateLifecyclePrefix(lifecycle)) return null;
  const visible = events.slice(0, cut + 1);
  const first = Date.parse(events[0].ts ?? "");
  const now = Date.parse(events[cut].ts ?? "");
  const end = Date.parse(events[terminal.index].ts ?? "");
  if (![first, now, end].every(Number.isFinite) || now < first || end < now) return null;
  // An undated event has no evidence that it happened by the prediction time.
  if (!visible.every((event) => Date.parse(String(event.ts)) <= now)) return null;
  const fields: string[] = []; const words: number[] = []; let titleSeen = false; let descriptionSeen = false;
  for (const event of visible) for (const patch of event.patch ?? []) {
    const field = patch.path.split("/")[2];
    if (["status", "priority", "type", "tags", "assignee", "files", "docs", "tests", "comments", "description", "title"].includes(field)) fields.push(field);
    if (patch.op === "remove") continue;
    if ((field === "title" && !titleSeen) || (field === "description" && !descriptionSeen)) {
      if (field === "title") titleSeen = true; else descriptionSeen = true;
      pushWordHashes(patch.value, words);
    }
  }
  const prefix: HistoryPrefix = {
    events: prefixEventLabels(visible, ["create", "update", "claim", "release", "comment", "comment_add", "files_add", "docs_add", "test_add"]),
    fields: fields.slice(-2048), words: words.slice(0, 512), elapsed_ms: now - first,
    authors: prefixAuthorCount(visible),
  };
  return { example: { id, repo, commit, prefix: lifecycle, label: "fast", history: prefix },
    remaining_ms: end - now, next_lifecycle: states.find((state) => state.index > cut)!.lifecycle,
    reopened: String(changes.some(({ index, value }) => index > terminal.index && normalizeStatusInput(value, registry) === registry.open_status)),
    item_type: String(events.flatMap((event) => event.patch ?? []).find((patch) => patch.path === "/metadata/type")?.value ?? "unknown") };
}

/** The two event fields the prefix projections read: the operation label and the author identity. */
export interface PrefixEvent { readonly op?: string; readonly author?: string }

/** Label the last 512 visible operations, collapsing any operation outside `known` to "other". */
export function prefixEventLabels(visible: readonly PrefixEvent[], known: readonly string[]): readonly string[] {
  return visible.slice(-512).map((event) => { const op = event.op; return op !== undefined && known.includes(op) ? op : "other"; });
}

/** Count distinct authors without retaining their identities. */
export function prefixAuthorCount(visible: readonly PrefixEvent[]): number {
  return new Set(visible.map((event) => event.author).filter((author) => author !== undefined)).size;
}

/** Hash each lower-case word of a patched value into the bounded word feature. */
export function pushWordHashes(value: unknown, words: number[]): void {
  for (const word of String(value).toLowerCase().match(/[a-z][a-z0-9]{1,31}/g) ?? []) words.push(Number.parseInt(hashJson(word).slice(0, 8), 16));
}

/** Freeze a median boundary and measure four predeclared targets using the fit compartment alone. */
export function calibratePrefixTarget(rows: readonly PrefixProjection[]): { threshold_ms: number; candidates: TargetDistribution[] } {
  assert.ok(rows.length >= 10, "prefix_calibration_samples");
  const durations = rows.map((row) => row.remaining_ms).sort((a, b) => a - b);
  const threshold_ms = durations[Math.floor(durations.length / 2)];
  const candidates = ["next_lifecycle", "reopened", "item_type", "time_to_close"].map((target) => {
    const counts: Record<string, number> = {};
    for (const row of rows) {
      const label = target === "time_to_close" ? (row.remaining_ms <= threshold_ms ? "fast" : "slow") : String(row[target as "next_lifecycle" | "reopened" | "item_type"]);
      counts[label] = (counts[label] ?? 0) + 1;
    }
    return { target, counts, samples: rows.length, majority: Math.max(...Object.values(counts)) / rows.length };
  });
  assert.ok(candidates[3].majority <= 0.6, "prefix_unbalanced_target");
  return { threshold_ms, candidates };
}

/** Refuse malformed observables before they enter a trainer or sealed evaluator. */
export function validateHistoryPrefix(prefix: HistoryPrefix): void {
  assert.ok(prefix.events.length > 0 && prefix.events.length <= 512 && prefix.events.every((event) => /^[a-z_]{1,24}$/.test(event)), "prefix_events");
  assert.ok(prefix.fields.length <= 2048 && prefix.fields.every((field) => /^[a-z_]{1,24}$/.test(field)), "prefix_fields");
  assert.ok(prefix.words.length <= 512 && prefix.words.every((word) => Number.isInteger(word) && word >= 0 && word <= 0xffff_ffff), "prefix_words");
  assert.ok(Number.isFinite(prefix.elapsed_ms) && prefix.elapsed_ms >= 0 && Number.isSafeInteger(prefix.authors) && prefix.authors >= 0, "prefix_scalars");
}
