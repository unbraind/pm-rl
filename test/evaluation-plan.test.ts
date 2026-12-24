import { identityPath } from "./fixtures/identity-path.ts";
/** Real non-git trackers and adversarial cohorts for predeclared policy comparisons. */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, symlinkSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { after, test } from "node:test";
import { PmClient } from "@unbrained/pm-cli/sdk/core";
import { init, isPmCliExpectedError } from "@unbrained/pm-cli/sdk/runtime";
import { createExtensionTestHarness } from "@unbrained/pm-cli/sdk/testing";
import extension, { extractGenerationSpec, generationProvenance, hashJson, readCompleteLoopItem, recordRefusedPolicyCard, verifyDecisionEvidence, verifyCompletedDecisionReceipt, type JsonValue, type RlCommandResult } from "../index.ts";
import { evaluationEvidence, evaluationComparison, evaluationPlanId, evaluatePlan, parseEvaluationPlan, registerEvaluationPlan, readEvaluationPlan, readEvaluationDecision, recordPlanEvaluation, enforceEvaluationPlan, evaluationInputDigest, decisionSnapshotDigest, parseEvaluationEvidence, type EvaluationPlan, type EvaluationObservation } from "../evaluation-plan.ts";
import type { GenerationSpec, ScoreRecord } from "../lineage.ts";
import { runTimedProof } from "./support/proof-budget.ts";

const roots: string[] = [];
after(() => { for (const root of roots) rmSync(root, { recursive: true, force: true }); });
/** A fixed paired design, with independent cohorts by default. */
function plan(overrides: Partial<EvaluationPlan> = {}): EvaluationPlan {
  return { format: "pm-rl/evaluation-plan/1", candidate: "rl-candidate", incumbent: "rl-seed", incumbent_version: hashJson(generationProvenance(spec())), population: "Public tracker items", selection: "Frozen snapshot; all declared members", correlation_unit: "independent project",
    members: Array.from({ length: 100 }, (_, i) => ({ id: `item-${i}`, unit: `project-${i}` })), objective: "episode_return", objective_version: "v1", evaluation_context: "held-out", direction: "maximize", reward_bounds: [0, 1],
    criterion: { confidence: 0.95, minSamples: 10, effectThreshold: 0 }, stopping: { kind: "fixed", observations: 100, independent_units: 100 }, ...overrides };
}
/** Perfect paired outcomes provide a clearly powered positive control. */
function observations(p: EvaluationPlan = plan()): EvaluationObservation[] { return p.members.map((m) => ({ id: m.id, candidate: 1, incumbent: 0 })); }
/** Check the machine code, conflict exit and actionable remedy together. */
function refusal(code: string) { return (error: unknown): boolean => isPmCliExpectedError(error) && error.exitCode === 4 && error.context.code === code && /new plan|fresh candidate/.test(error.message); }
/** A provenance-complete seed or candidate for SDK tests. */
function spec(parent: string | null = null, runs: string[] = []): GenerationSpec {
  return { base_checkpoint: "checkpoint", policy: parent === null ? "" : "policy", collection_runs: parent === null ? [] : runs.length === 0 ? ["rl-collection"] : runs, training_config: {}, environment_version: parent === null ? "" : "training-env", reward_spec_version: parent === null ? "" : "reward-v1", parent, seed: parent === null, promoted: false, approval: null, proxy_score: null, held_out_score: null, gap: null, promotion_evidence: null };
}
/** Use the same provenance hashing contract as command-created generations. */
async function generation(client: PmClient, id: string, value: GenerationSpec) {
  for (const run of value.collection_runs) {
    try { await client.get(run); } catch { await client.create({ id: run, type: "Run", title: "Planned collection" }); }
  }
  await client.create({ id, type: "Generation", title: id, body: `\`\`\`json\n${JSON.stringify(value)}\n\`\`\``, affectedVersion: hashJson(generationProvenance(value)) });
  return (await readCompleteLoopItem(client, id)).item;
}
/** A real tracker rooted outside any Git repository; no SDK methods are mocked. */
async function workspace() {
  const root = mkdtempSync(join(tmpdir(), "rl-evaluation-")); roots.push(root);
  const tracker = await init("rl", { defaults: true, author: "evaluation-test", agentGuidance: "skip" }, { cwd: root, pmRoot: join(root, ".agents/pm") });
  const client = new PmClient({ pmRoot: tracker.path, cwd: root, author: "evaluation-test", noExtensions: true });
  for (const type of ["Generation", "Run"]) await client.schemaAddType(type, { folder: `${type.toLowerCase()}s`, defaultStatus: "open" });
  await generation(client, "rl-seed", spec());
  return { root, pmRoot: tracker.path, client };
}
/** A held-out score for the planned objective and comparison context. */
function score(overrides: Partial<ScoreRecord> = {}): ScoreRecord { return { objective: "episode_return", objective_version: "v1", evaluation_context: "held-out", direction: "maximize", seed_set: evaluationComparison(plan()), scale: 1, value: 1, ...overrides }; }

test("loop panel round 2: ordinary fixed evidence keeps a collection Run with a panel-like name", async () => {
  const { client } = await workspace();
  const p = plan();
  const registered = await registerEvaluationPlan(client, p);
  const body = { ...spec(p.incumbent, [`${p.candidate}-step-panel`]), evaluation_plan: registered.comparison };
  const candidate = await generation(client, p.candidate, body);
  await recordPlanEvaluation(client, p.candidate, observations());
  const { evidence } = await readEvaluationDecision(client, p.candidate);
  assert.ok(evidence?.inputs.some((input) => input.id === `${p.candidate}-step-panel`));
  const prospective = { ...candidate, body: `\`\`\`json\n${JSON.stringify({ ...body, evaluation_evidence: evidence })}\n\`\`\`` };
  assert.deepEqual((await readEvaluationDecision(client, p.candidate, true, prospective)).evidence, evidence);
});

test("loop panel review: a hand-written candidate cannot exempt a protected cohort", async () => {
  const { client } = await workspace();
  const manualSeed = { ...spec(), training_config: { configuration: { downstream_panel: {} } } };
  await generation(client, "rl-manual-seed", manualSeed);
  const p = plan({ candidate: "rl-manual-g1", incumbent: "rl-manual-seed", incumbent_version: hashJson(generationProvenance(manualSeed)),
    selection: "all-loop-panel-cases", population: "manual-design",
    protected_cohorts: [{ id: "critical", members: ["item-0"], min_units: 1, max_regression: 0 }] });
  const registered = await registerEvaluationPlan(client, p);
  const rows = observations(p);
  rows[0] = { id: "item-0", candidate: 0, incumbent: 1 };
  const outcome = evaluatePlan(p, rows);
  assert.equal(outcome.verdict.decision, "refuse");
  assert.equal(outcome.cohorts?.[0].code, "eval_cohort_regression");
  const primary = score({ seed_set: registered.comparison, value: outcome.candidate_mean });
  const marker = { plan_digest: p.population, primary_score: { ...primary } };
  await generation(client, p.candidate, { ...spec(p.incumbent), evaluation_plan: registered.comparison, training_config: { downstream_panel: marker } });
  await recordPlanEvaluation(client, p.candidate, rows);
  const key = `${p.candidate}-step-panel`;
  const result = { plan_digest: p.population, comparison_digest: registered.comparison, candidate_mean: outcome.candidate_mean, samples: outcome.observations, code: null, reason: null };
  await client.create({ id: key, type: "Decision", title: "Hand-written panel receipt",
    body: JSON.stringify({ key, format: "pm-rl/loop-step/1", state: "complete", input: hashJson(marker), result, digest: hashJson(result) }) });
  await assert.rejects(enforceEvaluationPlan(client, p.candidate, primary), refusal("eval_cohort_regression"));
});

test("transient creation-history read failures leave evaluation plans retryable", async () => {
  const w = await workspace(); const registered = await registerEvaluationPlan(w.client, plan());
  const get = w.client.get.bind(w.client); let fail = true;
  w.client.get = (async (id, options) => {
    const result = await get(id, options);
    if (fail && id === registered.id && options?.at === "1") {
      fail = false; throw Object.assign(new Error("Temporary history read failure"), { code: "EIO" });
    }
    return result;
  }) as PmClient["get"];
  await assert.rejects(readEvaluationPlan(w.client, "rl-candidate"), (error: unknown) => isPmCliExpectedError(error) && error.context.code === "provenance_read_retryable");
  assert.equal((await readEvaluationPlan(w.client, "rl-candidate"))?.comparison, registered.comparison);
});

test("coverage: fixed evaluation bounds and source-time namespace changes remain typed refusals", async () => {
  for (const replacement of ["absent", "sequential"] as const) {
    const w = await workspace(); const primary = plan();
    await registerEvaluationPlan(w.client, primary); await generation(w.client, primary.candidate, spec("rl-seed"));
    await assert.rejects(recordPlanEvaluation(w.client, primary.candidate, null), refusal("eval_plan_stopping"));
    await assert.rejects(recordPlanEvaluation(w.client, primary.candidate, Array.from({ length: 10_001 }, () => ({ id: "member", candidate: 1, incumbent: 0 }))), refusal("eval_plan_stopping"));
    if (replacement === "sequential") {
      const review = "rl-other-review";
      const peerPlan = plan({ candidate: "rl-other-rl-candidate", stopping: { kind: "sequential", method: "hoeffding-alpha-spending/1", observations: primary.members.length, independent_units: primary.members.length, unit_order: primary.members.map(member => member.unit), looks: [primary.members.length], review } });
      await w.client.create({ id: review, type: "Decision", title: "Peer statistical design", body: JSON.stringify({ format: "pm-rl/sequential-review/1", comparison: evaluationComparison(peerPlan) }) });
      await registerEvaluationPlan(w.client, peerPlan);
    }
    const get = w.client.get.bind(w.client); let changed = false;
    /** The SDK still performs every read; another real configuration write changes its next namespace. */
    w.client.get = (async (...args) => {
      const result = await get(...args);
      if (!changed && args[0] === primary.candidate && args[1]?.at === undefined) {
        changed = true; await w.client.config("project", "set", "id_prefix", "rl-other");
      }
      return result;
    }) as PmClient["get"];
    try { await assert.rejects(recordPlanEvaluation(w.client, primary.candidate, observations(primary)), refusal(replacement === "absent" ? "eval_plan_missing" : "eval_plan_stopping")); }
    finally { Object.assign(w.client, { get }); }
    assert.ok(changed); assert.equal((await w.client.config("project", "get", "id_prefix")).nested_setting!.value, "rl-other");
    assert.equal(readFileSync(join(w.pmRoot, "plans", `${evaluationPlanId(primary.candidate)}.toon`), "utf8").includes(primary.population), true);
  }
});

test("coverage: shared native upstream evidence verifies once and refuses extra retained inputs", async () => {
  const w = await workspace(); let parent = "rl-seed", previous = spec();
  for (let index = 1; index <= 3; index += 1) {
    const candidate = `rl-linked-${index}`, current = spec(parent, [`rl-linked-run-${index}`]);
    const declared = plan({ candidate, incumbent: parent, incumbent_version: hashJson(generationProvenance(previous)) });
    await registerEvaluationPlan(w.client, declared); await generation(w.client, candidate, current);
    await recordPlanEvaluation(w.client, candidate, observations(declared));
    const graph = (await readEvaluationDecision(w.client, candidate)).evidence!;
    await w.client.update(candidate, { body: "```json\n" + JSON.stringify({ ...current, evaluation_evidence: graph }) + "\n```" });
    await verifyDecisionEvidence(w.client, graph);
    parent = candidate; previous = { ...current, evaluation_evidence: graph };
  }
  const final = await readEvaluationDecision(w.client, parent);
  assert.equal(final.report?.verdict.decision, "promote"); await verifyDecisionEvidence(w.client, final.evidence!);
  const extra = await w.client.create({ id: "rl-extra-cited", title: "Unrelated retained input", body: "Real native record" });
  const native = (await readCompleteLoopItem(w.client, extra.item.id, "1")).item, graph = final.evidence!;
  const input = { id: native.id, digest: evaluationInputDigest(native, graph.comparison), ...(graph.format === "pm-rl/evaluation-evidence/2" ? { at: "1", snapshot_digest: decisionSnapshotDigest(native) } : {}) };
  const { digest: _digest, ...manifest } = graph;
  const body = { ...manifest, inputs: [...manifest.inputs, input].sort((a, b) => Buffer.compare(Buffer.from(a.id), Buffer.from(b.id))) };
  const retained = parseEvaluationEvidence({ ...body, digest: hashJson(body as unknown as JsonValue) });
  await w.client.update(parent, { body: "```json\n" + JSON.stringify({ ...previous, evaluation_evidence: retained }) + "\n```" });
  const paths = [join(w.pmRoot, "generations", `${parent}.toon`), join(w.pmRoot, "history", `${parent}.jsonl`)];
  const before = paths.map(path => readFileSync(path, "utf8"));
  await assert.rejects(readEvaluationDecision(w.client, parent), (error: unknown) => isPmCliExpectedError(error) && error.context.code === "eval_plan_drift" && error.exitCode === 4 && error.context.item_id === native.id);
  assert.deepEqual(paths.map(path => readFileSync(path, "utf8")), before);
});

test("all plan fields and correlation assignments determine comparison identity", () => {
  const p = plan(); const identity = evaluationComparison(p);
  assert.equal(evaluationComparison({ ...p, members: [...p.members].reverse() }), identity);
  assert.throws(() => evaluationPlanId(" rl-candidate ", "write"), (error) => isPmCliExpectedError(error) && error.context.code === "rl_identifier_invalid");
  const changes: Partial<EvaluationPlan>[] = [ { candidate: "next" }, { incumbent: "other" }, { incumbent_version: "changed" }, { population: "other" }, { selection: "sample" }, { correlation_unit: "session" }, { objective: "accuracy" }, { objective_version: "v2" }, { evaluation_context: "other" }, { direction: "minimize" }, { reward_bounds: [-1, 1] }, { criterion: { ...p.criterion, confidence: 0.99 } }, { criterion: { ...p.criterion, minSamples: 20 } }, { criterion: { ...p.criterion, effectThreshold: 0.1 } }, { members: p.members.map((m) => ({ ...m, unit: `new-${m.unit}` })) }, { members: [...p.members, { id: "extra", unit: "extra" }], stopping: { kind: "fixed", observations: 101, independent_units: 101 } } ];
  for (const change of changes) assert.notEqual(evaluationComparison({ ...p, ...change }), identity);
  assert.equal(parseEvaluationPlan({ ...p, population: "  Population  " }).population, "Population");
});

test("invalid, ambiguous and adaptive plans refuse with a remedy", () => {
  const p = plan();
  for (const value of [null, [], "plan", { ...p, surprise: 1 }, { ...p, format: "v2" }, { ...p, direction: "other" }, { ...p, direction: ["maximize"] }, { ...p, direction: { value: "maximize" } }, { ...p, candidate: "rl-seed" }, { ...p, population: " " }, { ...p, population: 1 }, { ...p, population: "x".repeat(1025) }, { ...p, members: null }, { ...p, members: [] }, { ...p, members: Array.from({ length: 10001 }, () => ({ id: "x", unit: "x" })) }, { ...p, members: [{ id: "x" }] }, { ...p, members: [p.members[0], p.members[0]] }, { ...p, stopping: { ...p.stopping, kind: "adaptive" } }, { ...p, stopping: { ...p.stopping, observations: 101 } }, { ...p, stopping: { ...p.stopping, independent_units: 1 } }, { ...p, reward_bounds: null }, { ...p, reward_bounds: [0] }, { ...p, reward_bounds: [0, NaN] }, { ...p, reward_bounds: [1, 0] }, { ...p, reward_bounds: [-1e308, 1e308] }]) assert.throws(() => parseEvaluationPlan(value), refusal("eval_plan_invalid"));
  for (const [field, values] of Object.entries({ confidence: ["x", NaN, 0, 1], minSamples: ["x", 0, 1.5], effectThreshold: ["x", NaN, -1] })) for (const value of values) assert.throws(() => parseEvaluationPlan({ ...p, criterion: { ...p.criterion, [field]: value } }), refusal("eval_plan_invalid"));
});

test("correlated synthetic rows cannot masquerade as independent samples", () => {
  const independent = plan(); assert.equal(evaluatePlan(independent, observations()).verdict.decision, "promote");
  const correlated = plan({ members: independent.members.map((m) => ({ ...m, unit: "one-project" })), stopping: { kind: "fixed", observations: 100, independent_units: 1 } });
  const result = evaluatePlan(correlated, observations());
  assert.equal(result.observations, 100); assert.equal(result.independent_units, 1); assert.equal(result.verdict.decision, "refuse");
  if (result.verdict.decision === "refuse") assert.equal(result.verdict.code, "insufficient_samples");
  const unequal = plan({ members: [{ id: "a", unit: "one" }, { id: "b", unit: "one" }, { id: "c", unit: "two" }], stopping: { kind: "fixed", observations: 3, independent_units: 2 } });
  assert.equal(evaluatePlan(unequal, [{ id: "a", candidate: 1, incumbent: 0 }, { id: "b", candidate: 1, incumbent: 0 }, { id: "c", candidate: 0, incumbent: 0 }]).candidate_mean, 0.5);
  const minimized = plan({ direction: "minimize" }); assert.equal(evaluatePlan(minimized, observations().map((row) => ({ ...row, candidate: 0, incumbent: 1 }))).verdict.decision, "promote");
});

test("fixed stopping and exact paired membership forbid extra looks, duplication and aggregate counts", () => {
  const rows = observations();
  for (const input of [null, {}, rows.slice(1), [...rows, rows[0]]]) assert.throws(() => evaluatePlan(plan(), input), refusal("eval_plan_stopping"));
  for (const patch of [{ id: "unknown" }, { id: rows[1].id }, { candidate: 2 }, { incumbent: -1 }, { candidate: NaN }, { incumbent: "1" }]) assert.throws(() => evaluatePlan(plan(), [{ ...rows[0], ...patch }, ...rows.slice(1)]), refusal("eval_plan_evidence"));
  assert.throws(() => evaluatePlan(plan(), [{ ...rows[0], samples: 10000 }, ...rows.slice(1)]), refusal("eval_plan_invalid"));
});

test("large-offset tied rewards never promote the exact 100-unit reproduction", () => {
  const p = plan({ reward_bounds: [1e16, 1e16 + 2], criterion: { confidence: 0.95, minSamples: 10, effectThreshold: 0 } });
  const report = evaluatePlan(p, p.members.map((m) => ({ id: m.id, candidate: 1e16, incumbent: 1e16 })));
  assert.equal(report.independent_units, 100);
  assert.equal(report.candidate_mean, 1e16); assert.equal(report.incumbent_mean, 1e16);
  assert.equal(report.verdict.decision, "refuse");
  if (report.verdict.decision === "refuse") assert.equal(report.verdict.code, "no_statistical_improvement");
});

test("balanced large-offset rewards refuse despite different accumulation orders", () => {
  const members = Array.from({ length: 100 }, (_, i) => ({ id: String(i).padStart(3, "0"), unit: `unit-${i}` }));
  const p = plan({ members, reward_bounds: [1e16, 1e16 + 2] });
  const rows = members.map((m, i) => ({ id: m.id, candidate: i < 50 ? 1e16 + 2 : 1e16, incumbent: i < 50 ? 1e16 : 1e16 + 2 }));
  const report = evaluatePlan(p, rows);
  assert.equal(report.verdict.decision, "refuse");
  assert.equal(evaluatePlan(p, [...rows].reverse()).verdict.decision, "refuse");
});

test("reward magnitude and offset preserve tie refusals, powered controls and effect thresholds", () => {
  const bounds: readonly (readonly [number, number])[] = [[0, Number.MIN_VALUE], [0, 2 ** -1022], [1e-300, 1e-300 + 1e-315], [-1e-100, 1e-100], [0, 1], [1e16, 1e16 + 2], [-1e16, -1e16 + 2], [1e100, 1e100 + 1e85], [1e300, 1e300 + 1e285], [-1e308, -1e308 + 1e293], [0, 1e308], [Number.MAX_VALUE * 0.49, Number.MAX_VALUE], [-Number.MAX_VALUE, -Number.MAX_VALUE * 0.49]];
  for (const reward_bounds of bounds) for (const direction of ["maximize", "minimize"] as const) for (const units of [10, 100]) {
    const members = Array.from({ length: 100 }, (_, i) => ({ id: String(i).padStart(3, "0"), unit: `unit-${i % units}` }));
    const p = plan({ reward_bounds, direction, members, stopping: { kind: "fixed", observations: 100, independent_units: units } });
    const [lo, hi] = reward_bounds; const range = hi - lo;
    for (const value of [lo, lo + range / 2, hi]) {
      const report = evaluatePlan(p, members.map((m) => ({ id: m.id, candidate: value, incumbent: value })));
      assert.equal(report.verdict.decision, "refuse", `${reward_bounds}, ${direction}, ${units}, tie ${value}`);
      assert.equal(report.candidate_mean, report.incumbent_mean);
    }
    const balanced = members.map((m, i) => ({ id: m.id, candidate: i < 50 ? hi : lo, incumbent: i < 50 ? lo : hi }));
    assert.equal(evaluatePlan(p, balanced).verdict.decision, "refuse", `balanced ${reward_bounds}, ${direction}, ${units}`);
    const positive = members.map((m) => ({ id: m.id, candidate: direction === "maximize" ? hi : lo, incumbent: direction === "maximize" ? lo : hi }));
    const report = evaluatePlan(p, positive);
    assert.equal(report.verdict.decision, "promote", `powered ${reward_bounds}, ${direction}, ${units}`);
    assert.equal(report.candidate_mean, positive[0].candidate); assert.equal(report.incumbent_mean, positive[0].incumbent);
    assert.equal(evaluatePlan({ ...p, criterion: { ...p.criterion, effectThreshold: range * 0.9 } }, positive).verdict.decision, "refuse");
  }
});

test("raw aggregate means round only after equal-unit averaging", () => {
  const minimum = Number.MIN_VALUE;
  const cases = [
    { bounds: [-1e16, 0], units: ["a"], candidate: [-1], incumbent: [0], expected: [-1, 0] },
    { bounds: [0, 1e16], units: ["a"], candidate: [1], incumbent: [0], expected: [1, 0] },
    { bounds: [-1e16, 1e16], units: ["a", "a", "a"], candidate: [1e16, 3, -1e16], incumbent: [0, 0, 0], expected: [1, 0] },
    { bounds: [-1e16, 0], units: ["a", "b", "b", "b"], candidate: [-1, -1, -2, -3], incumbent: [0, 0, 0, 0], expected: [-1.5, 0] },
    { bounds: [0, Number.MAX_VALUE], units: ["a", "a"], candidate: [Number.MAX_VALUE, Number.MAX_VALUE], incumbent: [1, 1 + Number.EPSILON], expected: [Number.MAX_VALUE, 1] },
    { bounds: [-8 * minimum, 8 * minimum], units: ["a", "a"], candidate: [minimum, 2 * minimum], incumbent: [-minimum, -2 * minimum], expected: [2 * minimum, -2 * minimum] },
    { bounds: [0, 8 * minimum], units: ["a", "a", "a"], candidate: [minimum, minimum, 0], incumbent: [minimum, 0, 0], expected: [minimum, 0] },
  ];
  for (const { bounds, units, candidate, incumbent, expected } of cases) {
    const members = units.map((unit, index) => ({ id: `m-${index}`, unit }));
    const p = plan({ mean_method: "raw-float64/1", reward_bounds: [bounds[0], bounds[1]], members,
      stopping: { kind: "fixed", observations: members.length, independent_units: new Set(units).size } });
    const rows = members.map(({ id }, index) => ({ id, candidate: candidate[index], incumbent: incumbent[index] }));
    const report = evaluatePlan(p, rows);
    assert.deepEqual([report.candidate_mean, report.incumbent_mean], expected);
    assert.deepEqual(evaluatePlan(p, [...rows].reverse()), report);
  }
  assert.throws(() => parseEvaluationPlan({ ...plan(), mean_method: "raw-float64/2" }), refusal("eval_plan_invalid"));
});

test("legacy fixed seals and exact held-out score verification preserve the released mean", async () => {
  const w = await workspace();
  const legacy = plan({ reward_bounds: [-1e16, 0] });
  const registered = await registerEvaluationPlan(w.client, legacy);
  const rows = legacy.members.map(({ id }) => ({ id, candidate: -1, incumbent: -1e16 }));
  rows.sort((a, b) => a.id < b.id ? -1 : 1);
  await generation(w.client, legacy.candidate, { ...spec("rl-seed"), evaluation_plan: registered.comparison });
  const result = { comparison: registered.comparison, observations: rows };
  const id = `${registered.id}-result`;
  await w.client.create({ id, type: "Decision", title: "Historical evaluation", body: JSON.stringify(result), affectedVersion: hashJson(result) });
  const before = (await readCompleteLoopItem(w.client, id)).item;
  const legacyReport = (await readEvaluationDecision(w.client, legacy.candidate)).report!;
  assert.equal(legacyReport.candidate_mean, 0);
  assert.equal(legacyReport.verdict.decision, "promote");
  const held = score({ seed_set: registered.comparison, scale: 1e16, value: 0 });
  await enforceEvaluationPlan(w.client, legacy.candidate, held);
  await assert.rejects(enforceEvaluationPlan(w.client, legacy.candidate, { ...held, value: -1 }), refusal("eval_plan_evidence"));
  assert.deepEqual(await recordPlanEvaluation(w.client, legacy.candidate, rows), legacyReport);
  assert.deepEqual((await readCompleteLoopItem(w.client, id)).item, before);
});

test("a raw aggregate plan binds the corrected held-out score at registration", async () => {
  const w = await workspace();
  const legacy = plan({ reward_bounds: [-1e16, 0] });
  const p = { ...legacy, mean_method: "raw-float64/1" } as const;
  const registered = await registerEvaluationPlan(w.client, p);
  assert.notEqual(registered.comparison, evaluationComparison(legacy));
  await generation(w.client, p.candidate, { ...spec("rl-seed"), evaluation_plan: registered.comparison });
  const rows = p.members.map(({ id }) => ({ id, candidate: -1, incumbent: -1e16 }));
  const report = await recordPlanEvaluation(w.client, p.candidate, rows);
  assert.equal(report.candidate_mean, -1);
  assert.deepEqual((await readEvaluationDecision(w.client, p.candidate)).report, report);
  const held = score({ seed_set: registered.comparison, scale: 1e16, value: -1 });
  await enforceEvaluationPlan(w.client, p.candidate, held);
  await assert.rejects(enforceEvaluationPlan(w.client, p.candidate, { ...held, value: 0 }), refusal("eval_plan_evidence"));
});

test("real SDK plan reservation, single evaluation and promotion checks work without git", async () => {
  const w = await workspace(); const p = plan();
  const registered = await registerEvaluationPlan(w.client, p);
  assert.equal((await registerEvaluationPlan(w.client, p)).comparison, registered.comparison);
  await assert.rejects(registerEvaluationPlan(w.client, { ...p, population: "Changed" }), refusal("eval_plan_drift"));
  await generation(w.client, "rl-candidate", spec("rl-seed"));
  await assert.rejects(enforceEvaluationPlan(w.client, "rl-candidate", score()), refusal("eval_plan_missing"));
  const report = await recordPlanEvaluation(w.client, "rl-candidate", observations());
  assert.equal(report.verdict.decision, "promote");
  assert.deepEqual(await recordPlanEvaluation(w.client, "rl-candidate", [...observations()].reverse()), report);
  await assert.rejects(recordPlanEvaluation(w.client, "rl-candidate", observations().map((row) => ({ ...row, candidate: 0 }))), refusal("eval_plan_drift"));
  for (const patch of [{ objective: "other" }, { objective_version: "v2" }, { evaluation_context: "other" }, { direction: "minimize" as const }, { seed_set: "foreign" }, { scale: 2 }, { value: 0.5 }]) await assert.rejects(enforceEvaluationPlan(w.client, "rl-candidate", score(patch)), refusal("eval_plan_evidence"));
  await enforceEvaluationPlan(w.client, "rl-candidate", score());
  assert.equal(extractGenerationSpec(String((await readCompleteLoopItem(w.client, "rl-candidate")).item.body), "rl-candidate").promoted, false);
  assert.equal(await readEvaluationPlan(w.client, "absent"), null);
  await enforceEvaluationPlan(w.client, "legacy", score());
  await assert.rejects(recordPlanEvaluation(w.client, "absent", []), refusal("eval_plan_missing"));
  await assert.rejects(registerEvaluationPlan(w.client, plan({ candidate: "rl-seed", incumbent: "absent" })), refusal("eval_plan_late"));
  await assert.rejects(registerEvaluationPlan(w.client, plan({ candidate: "rl-new", incumbent: "absent" })), refusal("eval_plan_missing"));
  const alias = await registerEvaluationPlan(w.client, plan({ candidate: "short-id" }));
  assert.equal(alias.plan.candidate, "rl-short-id");
  assert.deepEqual(await readEvaluationPlan(w.client, "#SHORT-ID"), alias);
});

test("documented held-out scores copy the unrounded JSON mean and refuse rounded values", async () => {
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const guidance = readme.split("## Predeclared causal evaluation plans")[1].split("\n## ")[0];
  assert.match(guidance, /`seed_set`[\s\S]*comparison hash/);
  assert.match(guidance, /`scale`[\s\S]*reward-bound width/);
  assert.match(guidance, /`value`[\s\S]*exactly[\s\S]*`candidate_mean`/);
  assert.match(guidance, /unrounded[\s\S]*`--json`/);

  const w = await workspace();
  await registerEvaluationPlan(w.client, plan());
  await generation(w.client, "rl-candidate", spec("rl-seed"));
  const report = await recordPlanEvaluation(w.client, "rl-candidate", observations().map((row) => ({ ...row, candidate: 2 / 3 })));
  assert.equal(report.verdict.decision, "promote");
  const copied = JSON.parse(JSON.stringify(report)) as { candidate_mean: number };
  assert.equal(copied.candidate_mean, report.candidate_mean);
  await enforceEvaluationPlan(w.client, "rl-candidate", score({ value: copied.candidate_mean }));
  const rounded = Number(copied.candidate_mean.toFixed(3));
  assert.notEqual(rounded, report.candidate_mean);
  await assert.rejects(enforceEvaluationPlan(w.client, "rl-candidate", score({ value: rounded })), refusal("eval_plan_evidence"));
});

test("raw stored evidence and plan drift are rechecked on every promotion", async () => {
  const w = await workspace(); const registered = await registerEvaluationPlan(w.client, plan());
  await generation(w.client, "rl-candidate", spec("rl-seed")); await recordPlanEvaluation(w.client, "rl-candidate", observations());
  const resultId = `${registered.id}-result`; const stored = (await readCompleteLoopItem(w.client, resultId)).item;
  for (const patch of [{ body: "invalid JSON" }, { body: JSON.stringify({ comparison: "foreign", observations: observations() }) }, { affectedVersion: "foreign" }, { type: "Plan" }]) {
    await w.client.update(resultId, patch); await assert.rejects(enforceEvaluationPlan(w.client, "rl-candidate", score()), refusal("eval_plan_drift"));
    await w.client.update(resultId, { type: "Decision", body: String(stored.body), affectedVersion: String(stored.affected_version) });
  }
  const item = (await readCompleteLoopItem(w.client, registered.id)).item;
  for (const patch of [{ body: "invalid JSON" }, { affectedVersion: "foreign" }, { type: "Decision" }]) {
    await w.client.update(registered.id, patch); await assert.rejects(readEvaluationPlan(w.client, "rl-candidate"), refusal("eval_plan_drift"));
    await w.client.update(registered.id, { type: "Plan", body: String(item.body), affectedVersion: String(item.affected_version) });
  }
  const changed = { comparison: registered.comparison, observations: observations().map((row) => ({ ...row, candidate: 0 })) };
  await w.client.update(resultId, { body: JSON.stringify(changed), affectedVersion: hashJson(changed) });
  await assert.rejects(enforceEvaluationPlan(w.client, "rl-candidate", score({ value: 0 })), refusal("eval_plan_drift"));
  await assert.rejects(recordPlanEvaluation(w.client, "rl-candidate", observations()), refusal("eval_plan_drift"));
});

test("sealed evaluation promotion refuses favorable replacement with a recomputed hash", async () => {
  const w = await workspace(); const registered = await registerEvaluationPlan(w.client, plan());
  await generation(w.client, "rl-candidate", spec("rl-seed"));
  const rejected = observations().map((row) => ({ ...row, candidate: 0 }));
  assert.equal((await recordPlanEvaluation(w.client, "rl-candidate", rejected)).verdict.decision, "refuse");
  await assert.rejects(enforceEvaluationPlan(w.client, "rl-candidate", score({ value: 0 })), refusal("eval_plan_refused"));
  const replacement = { comparison: registered.comparison, observations: observations().map((row) => ({ ...row })).sort((a, b) => a.id < b.id ? -1 : 1) };
  assert.equal(evaluatePlan(plan(), replacement.observations).verdict.decision, "promote");
  await w.client.update(`${registered.id}-result`, { body: JSON.stringify(replacement), affectedVersion: hashJson(replacement) });
  await assert.rejects(enforceEvaluationPlan(w.client, "rl-candidate", score()), refusal("eval_plan_drift"));
});

test("sealed evaluation retries refuse favorable replacement with a recomputed hash", async () => {
  const w = await workspace(); const registered = await registerEvaluationPlan(w.client, plan());
  await generation(w.client, "rl-candidate", spec("rl-seed"));
  await recordPlanEvaluation(w.client, "rl-candidate", observations().map((row) => ({ ...row, candidate: 0 })));
  const replacement = { comparison: registered.comparison, observations: observations().map((row) => ({ ...row })).sort((a, b) => a.id < b.id ? -1 : 1) };
  await w.client.update(`${registered.id}-result`, { body: JSON.stringify(replacement), affectedVersion: hashJson(replacement) });
  await assert.rejects(recordPlanEvaluation(w.client, "rl-candidate", replacement.observations), refusal("eval_plan_drift"));
});

test("sealed predeclarations refuse a rewritten cohort and matching replacement result", async () => {
  const w = await workspace(); const independent = plan();
  const correlated = plan({ members: independent.members.map((row) => ({ ...row, unit: "one-project" })), stopping: { kind: "fixed", observations: 100, independent_units: 1 } });
  const registered = await registerEvaluationPlan(w.client, correlated);
  await generation(w.client, "rl-candidate", spec("rl-seed"));
  assert.equal((await recordPlanEvaluation(w.client, "rl-candidate", observations())).verdict.decision, "refuse");
  const comparison = evaluationComparison(independent);
  await w.client.update(registered.id, { body: JSON.stringify({ plan: independent, incumbent_version: independent.incumbent_version }), affectedVersion: hashJson({ comparison, incumbent_version: independent.incumbent_version }) });
  const replacement = { comparison, observations: observations().map((row) => ({ ...row })).sort((a, b) => a.id < b.id ? -1 : 1) };
  await w.client.update(`${registered.id}-result`, { body: JSON.stringify(replacement), affectedVersion: hashJson(replacement) });
  await assert.rejects(readEvaluationPlan(w.client, "rl-candidate"), refusal("eval_plan_drift"));
  await assert.rejects(registerEvaluationPlan(w.client, independent), refusal("eval_plan_drift"));
  await assert.rejects(enforceEvaluationPlan(w.client, "rl-candidate", score()), refusal("eval_plan_drift"));
});

test("sealed creation history is required while unrelated annotations remain allowed", async () => {
  const w = await workspace(); const registered = await registerEvaluationPlan(w.client, plan());
  await generation(w.client, "rl-candidate", spec("rl-seed"));
  const report = await recordPlanEvaluation(w.client, "rl-candidate", observations());
  const resultId = `${registered.id}-result`;
  const annotated = [registered.id, resultId, "rl-candidate", "rl-collection"];
  for (const id of annotated) await w.client.update(id, { title: "Annotation without changing sealed fields" });
  assert.deepEqual(await recordPlanEvaluation(w.client, "rl-candidate", observations()), report);
  await enforceEvaluationPlan(w.client, "rl-candidate", score());
  for (const id of annotated) {
    const path = join(w.pmRoot, "history", `${id}.jsonl`); const history = readFileSync(path);
    rmSync(path);
    await assert.rejects(enforceEvaluationPlan(w.client, "rl-candidate", score()), refusal("eval_plan_drift"));
    const entries = history.toString("utf8").trimEnd().split("\n");
    entries[0] = JSON.stringify({ ...JSON.parse(entries[0]) as Record<string, unknown>, after_hash: "0".repeat(64) });
    for (const corrupt of ["invalid history\n", entries.join("\n") + "\n"]) {
      writeFileSync(path, corrupt);
      await assert.rejects(enforceEvaluationPlan(w.client, "rl-candidate", score()));
    }
    writeFileSync(path, history);
    await enforceEvaluationPlan(w.client, "rl-candidate", score());
  }
});

test("sealed candidate provenance refuses a replacement checkpoint with a recomputed hash", async () => {
  const w = await workspace(); const registered = await registerEvaluationPlan(w.client, plan());
  const original = { ...spec("rl-seed"), evaluation_plan: registered.comparison };
  await generation(w.client, "rl-candidate", original);
  await recordPlanEvaluation(w.client, "rl-candidate", observations());
  const replacement = { ...original, base_checkpoint: "replacement-checkpoint", policy: "replacement-policy" };
  await w.client.update("rl-candidate", { body: `\`\`\`json\n${JSON.stringify(replacement)}\n\`\`\``, affectedVersion: hashJson(generationProvenance(replacement)) });
  await assert.rejects(enforceEvaluationPlan(w.client, "rl-candidate", score()), refusal("eval_plan_drift"));
});

test("sealed deleted reservations cannot become legacy by removing the candidate pin", async () => {
  const w = await workspace(); const registered = await registerEvaluationPlan(w.client, plan());
  await generation(w.client, "rl-candidate", { ...spec("rl-seed"), evaluation_plan: registered.comparison });
  await recordPlanEvaluation(w.client, "rl-candidate", observations().map((row) => ({ ...row, candidate: 0 })));
  await w.client.update("rl-candidate", { body: `\`\`\`json\n${JSON.stringify(spec("rl-seed"))}\n\`\`\``, affectedVersion: hashJson(generationProvenance(spec("rl-seed"))) });
  await w.client.delete(registered.id, { force: true });
  await assert.rejects(enforceEvaluationPlan(w.client, "rl-candidate", score()), refusal("eval_plan_missing"));
});

test("sealed deleted results cannot obtain another evaluation look", async () => {
  const w = await workspace(); const registered = await registerEvaluationPlan(w.client, plan());
  await generation(w.client, "rl-candidate", spec("rl-seed"));
  await recordPlanEvaluation(w.client, "rl-candidate", observations().map((row) => ({ ...row, candidate: 0 })));
  await w.client.delete(`${registered.id}-result`, { force: true });
  await assert.rejects(recordPlanEvaluation(w.client, "rl-candidate", observations()));
});

test("sealed creation timing refuses an early run with a rewritten current timestamp", async () => {
  const w = await workspace(); await w.client.create({ id: "rl-early-run", title: "Early collection", type: "Run" });
  await registerEvaluationPlan(w.client, plan());
  await generation(w.client, "rl-candidate", spec("rl-seed", ["rl-early-run"]));
  const path = join(w.pmRoot, "runs", "rl-early-run.toon"); const original = readFileSync(path, "utf8");
  const rewritten = original.replace(/^created_at: .*$/m, `created_at: "${new Date(Date.now() + 60_000).toISOString()}"`);
  assert.notEqual(rewritten, original);
  writeFileSync(path, rewritten);
  await assert.rejects(recordPlanEvaluation(w.client, "rl-candidate", observations()), refusal("eval_plan_late"));
});

test("original candidate sources must match the declared parent and unchanged incumbent", async () => {
  for (const invalid of ["parent", "incumbent"]) {
    const w = await workspace(); await registerEvaluationPlan(w.client, plan());
    await generation(w.client, "rl-candidate", spec(invalid === "parent" ? "rl-other" : "rl-seed"));
    if (invalid === "incumbent") {
      const replacement = { ...spec(), base_checkpoint: "replacement-incumbent" };
      await w.client.update("rl-seed", { body: `\`\`\`json\n${JSON.stringify(replacement)}\n\`\`\``, affectedVersion: hashJson(generationProvenance(replacement)) });
    }
    await assert.rejects(recordPlanEvaluation(w.client, "rl-candidate", observations()), refusal("eval_plan_drift"));
  }
});

test("orphaned generation comparison pins refuse without a plan or plan history", async () => {
  const w = await workspace();
  await generation(w.client, "rl-orphan", { ...spec("rl-seed"), evaluation_plan: "a".repeat(64) });
  await assert.rejects(enforceEvaluationPlan(w.client, "rl-orphan", score()), refusal("eval_plan_missing"));
});

test("late plans, early collection, changed parents and edited provenance never promote", async () => {
  const w = await workspace(); await w.client.create({ id: "rl-early-run", title: "Early collection", type: "Run" });
  await registerEvaluationPlan(w.client, plan()); const s = spec("rl-seed", ["rl-early-run"]); const item = await generation(w.client, "rl-candidate", s);
  await assert.rejects(recordPlanEvaluation(w.client, "rl-candidate", observations()), refusal("eval_plan_late"));
  for (const [value, hash] of [[spec("other"), true], [spec("rl-seed"), false]] as const) {
    await w.client.update("rl-candidate", { body: `\`\`\`json\n${JSON.stringify(value)}\n\`\`\``, affectedVersion: hash ? hashJson(generationProvenance(value)) : "foreign" });
    await assert.rejects(recordPlanEvaluation(w.client, "rl-candidate", observations()), refusal("eval_plan_drift"));
  }
  await w.client.update("rl-candidate", { body: String(item.body), affectedVersion: String(item.affected_version), type: "Task" });
  await assert.rejects(recordPlanEvaluation(w.client, "rl-candidate", observations()), refusal("eval_plan_drift"));
  await w.client.update("rl-candidate", { type: "Generation", body: `\`\`\`json\n${JSON.stringify(spec("rl-seed"))}\n\`\`\``, affectedVersion: hashJson(generationProvenance(spec("rl-seed"))) });
  await w.client.update("rl-seed", { affectedVersion: "changed" });
  await assert.rejects(recordPlanEvaluation(w.client, "rl-candidate", observations()), refusal("eval_plan_drift"));
});

test("concurrent declarations and identical result writers converge on one immutable record", async () => {
  const w = await workspace();
  const declarations = await Promise.allSettled(Array.from({ length: 3 }, () => registerEvaluationPlan(w.client, plan())));
  assert.ok(declarations.some((entry) => entry.status === "fulfilled"));
  await generation(w.client, "rl-candidate", spec("rl-seed"));
  const results = await Promise.allSettled(Array.from({ length: 3 }, () => recordPlanEvaluation(w.client, "rl-candidate", observations())));
  assert.ok(results.some((entry) => entry.status === "fulfilled")); await enforceEvaluationPlan(w.client, "rl-candidate", score());
});

test("CLI evaluation plan show normalizes short IDs before the candidate exists", async () => {
  for (const name of ["rl", "study"]) {
    const root = mkdtempSync(join(tmpdir(), "rl-show-plan-")); roots.push(root);
    const tracker = await init(name, { defaults: true, author: "evaluation-test", agentGuidance: "skip" }, { cwd: root, pmRoot: join(root, ".agents/pm") });
    const client = new PmClient({ pmRoot: tracker.path, cwd: root, author: "evaluation-test", noExtensions: true });
    const prefix = String((await client.config("project", "get", "id_prefix")).nested_setting!.value);
    assert.equal(prefix, `${name}-`);
    await client.schemaAddType("Generation", { folder: "generations", defaultStatus: "open" });
    await generation(client, `${prefix}seed`, spec());
    const p = plan({ candidate: `${prefix}candidate`, incumbent: `${prefix}seed` });
    await registerEvaluationPlan(client, p);
    const harness = await createExtensionTestHarness(extension, { name: "pm-rl", capabilities: ["commands", "hooks", "schema"] });
    const canonical = await harness.runCommand({ command: "rl eval plan show", pmRoot: tracker.path, args: [p.candidate] });
    const short = await harness.runCommand({ command: "rl eval plan show", pmRoot: tracker.path, args: ["candidate"] });
    assert.equal(canonical.handled, true); assert.equal(short.handled, true);
    assert.deepEqual(short.result, canonical.result);
    assert.equal((short.result as RlCommandResult).id, evaluationPlanId(p.candidate));
    await assert.rejects(client.get(p.candidate));
  }
});

test("CLI plan commands and actual promotion enforce the reservation with git absent from PATH", async () => {
  const w = await workspace(); const bin = identityPath(w.root);
  const previousPath = process.env.PATH; const previousCeiling = process.env.GIT_CEILING_DIRECTORIES;
  process.env.PATH = bin; process.env.GIT_CEILING_DIRECTORIES = dirname(w.root);
  try {
    const harness = await createExtensionTestHarness(extension, { name: "pm-rl", capabilities: ["commands", "hooks", "schema"] });
    /** Route through the host command surface, using bounded files and real SDK storage. */
    async function command(name: string, args: string[] = [], options: Record<string, string> = {}): Promise<RlCommandResult> {
      const run = await harness.runCommand({ command: name, pmRoot: w.pmRoot, args, options }); assert.equal(run.handled, true); return run.result as RlCommandResult;
    }
    await assert.rejects(command("rl eval plan show", ["missing"]), refusal("eval_plan_missing"));
    const planFile = join(w.root, "plan.json"); writeFileSync(planFile, JSON.stringify(plan()));
    const registered = await command("rl eval plan register", [], { file: planFile }); assert.ok(registered.id);
    const shown = await command("rl eval plan show", ["rl-candidate"]); assert.equal(shown.details?.comparison, evaluationComparison(plan()));
    // Collection and the candidate are created only after predeclaration.
    const envFile = join(w.root, "env.json"); writeFileSync(envFile, JSON.stringify({ name: "Training", version: "1", task_suite: ["train"], reward_specification: { reward: 1 } }));
    const environment = (await command("rl env register", [], { file: envFile })).id!;
    await command("rl run start", ["collection"], { environment, algorithm: "bandit" });
    await command("rl generation register", ["rl-candidate"], { baseCheckpoint: "candidate-policy", parent: "rl-seed", policy: "policy", collectionRuns: "collection", environment });
    const approval = await w.client.create({ id: "approval", title: "Bounded promotion approval", type: "Decision", body: '```json\n{"permitted_promotions":1}\n```' });
    const scoresFile = join(w.root, "scores.json"); writeFileSync(scoresFile, JSON.stringify({ proxy_score: score({ evaluation_context: "proxy" }), held_out_score: score() }));
    const options = { approval: String(approval.item.id), scores: scoresFile, evidence: "Fixed predeclared evaluation" };
    await assert.rejects(command("rl generation promote", ["rl-candidate"], options), refusal("eval_plan_missing"));
    const rowsFile = join(w.root, "rows.json"); writeFileSync(rowsFile, JSON.stringify(observations()));
    const evaluated = await command("rl eval plan evaluate", ["rl-candidate"], { file: rowsFile }); assert.equal(evaluated.details?.independent_units, 100);
    assert.ok(JSON.stringify(evaluated).length < 1500);
    assert.equal(extractGenerationSpec(String((await readCompleteLoopItem(w.client, "rl-candidate")).item.body), "candidate").evaluation_plan, evaluationComparison(plan()));
    const generationView = await command("rl generation show", ["rl-candidate"]); assert.equal(generationView.details?.evaluation_plan, evaluationComparison(plan()));
    const promoted = await command("rl generation promote", ["rl-candidate"], options); assert.equal(promoted.details?.budget_consumed, 1);
    assert.equal(extractGenerationSpec(String((await readCompleteLoopItem(w.client, "rl-candidate")).item.body), "rl-candidate").promoted, true);
    const planPath = join(w.pmRoot, "plans", `${registered.id}.toon`); const original = readFileSync(planPath); rmSync(planPath);
    await assert.rejects(enforceEvaluationPlan(w.client, "rl-candidate", score()), refusal("eval_plan_missing")); writeFileSync(planPath, original);
  } finally {
    if (previousPath === undefined) delete process.env.PATH; else process.env.PATH = previousPath;
    if (previousCeiling === undefined) delete process.env.GIT_CEILING_DIRECTORIES; else process.env.GIT_CEILING_DIRECTORIES = previousCeiling;
  }
});

test("unreadable stores, invalid incumbents and divergent concurrent writes fail closed", async () => {
  const w = await workspace();
  const broken = join(w.pmRoot, "plans", `${evaluationPlanId("rl-broken")}.toon`); mkdirSync(join(w.pmRoot, "plans"), { recursive: true });
  writeFileSync(broken, "[not valid TOON\n");
  await assert.rejects(readEvaluationPlan(w.client, "rl-broken")); rmSync(broken);
  await w.client.create({ id: "rl-task", type: "Task", title: "Wrong incumbent type" });
  await assert.rejects(registerEvaluationPlan(w.client, plan({ incumbent: "rl-task" })), refusal("eval_plan_missing"));
  const aliased = await registerEvaluationPlan(w.client, plan({ candidate: "rl-aliased-incumbent", incumbent: "seed" }));
  assert.equal(aliased.plan.incumbent, "rl-seed");
  await w.client.create({ id: "rl-unversioned", type: "Generation", title: "Unversioned incumbent" });
  await assert.rejects(registerEvaluationPlan(w.client, plan({ incumbent: "rl-unversioned" })), refusal("eval_plan_missing"));
  await assert.rejects(registerEvaluationPlan(w.client, plan({ incumbent_version: "wrong" })), refusal("eval_plan_drift"));
  const seed = (await readCompleteLoopItem(w.client, "rl-seed")).item;
  await w.client.update("rl-seed", { body: `\`\`\`json\n${JSON.stringify({ ...spec(), policy: "changed" })}\n\`\`\`` });
  await assert.rejects(registerEvaluationPlan(w.client, plan()), refusal("eval_plan_drift"));
  await w.client.update("rl-seed", { body: String(seed.body) });
  const declarations = await Promise.allSettled([registerEvaluationPlan(w.client, plan()), registerEvaluationPlan(w.client, plan({ selection: "Changed cohort rule" }))]);
  assert.equal(declarations.filter((entry) => entry.status === "fulfilled").length, 1);
  const registered = (await readEvaluationPlan(w.client, "rl-candidate"))!;
  await generation(w.client, "rl-candidate", spec("rl-seed"));
  const results = await Promise.allSettled([recordPlanEvaluation(w.client, "rl-candidate", observations()), recordPlanEvaluation(w.client, "rl-candidate", observations().map((row) => ({ ...row, candidate: 0.9 })))]);
  assert.equal(results.filter((entry) => entry.status === "fulfilled").length, 1);
  const raw = JSON.parse(String((await readCompleteLoopItem(w.client, registered.id)).item.body)) as { plan: EvaluationPlan; incumbent_version: string };
  raw.incumbent_version = "foreign";
  await w.client.update(registered.id, { body: JSON.stringify(raw) });
  await assert.rejects(readEvaluationPlan(w.client, "rl-candidate"), refusal("eval_plan_drift"));
});

test("plan registration refuses a configured SDK prefix changing after canonical resolution", async () => {
  const w = await workspace(); const config = w.client.config.bind(w.client); let reads = 0;
  w.client.config = async (...args: Parameters<typeof w.client.config>) => {
    const result = await config(...args);
    if (args[1] === "get" && args[2] === "id_prefix" && ++reads === 1) await config("project", "set", "id_prefix", "other");
    return result;
  };
  try { await assert.rejects(registerEvaluationPlan(w.client, plan()), refusal("eval_plan_invalid")); }
  finally { await config("project", "set", "id_prefix", "rl"); }
});

test("fixed cohort labels retain distinct case and unchanged sealed SDK comparisons", async () => {
  const w = await workspace();
  const declaration = plan({ candidate: "rl-case-cohort", members: [{ id: "Member", unit: "Unit" }, { id: "member", unit: "unit" }], criterion: { confidence: 0.95, minSamples: 1, effectThreshold: 0 }, stopping: { kind: "fixed", observations: 2, independent_units: 2 } });
  const registered = await registerEvaluationPlan(w.client, declaration);
  assert.equal(registered.comparison, evaluationComparison(declaration));
  assert.deepEqual(registered.plan.members, declaration.members);
  await generation(w.client, declaration.candidate, { ...spec("rl-seed"), evaluation_plan: registered.comparison });
  const evaluated = await recordPlanEvaluation(w.client, declaration.candidate, observations(declaration));
  assert.equal(evaluated.observations, 2); assert.equal(evaluated.independent_units, 2);
  assert.equal((await readEvaluationPlan(w.client, declaration.candidate))!.comparison, registered.comparison);
});

test("native result peer writes reconcile success and refuse every incompatible winner after a local SDK failure", async () => {
  const w = await workspace();
  const peer = new PmClient({ cwd: w.root, pmRoot: w.pmRoot, author: "native-result-peer", noExtensions: true });
  const create = w.client.create.bind(w.client);
  for (const outcome of ["same", "absent", "foreign-type", "different-body", "different-version"] as const) {
    w.client.create = create;
    const p = plan({ candidate: `rl-native-${outcome}` });
    const registered = await registerEvaluationPlan(w.client, p);
    await generation(w.client, p.candidate, spec("rl-seed", [`${p.candidate}-collection`]));
    const input = observations(p);
    let attempts = 0; let nativeFailure: unknown;
    w.client.create = (async (options) => {
      assert.ok(options);
      attempts += 1;
      if (outcome !== "absent") await peer.create({ ...options,
        type: outcome === "foreign-type" ? "Task" : options.type,
        body: outcome === "different-body" ? JSON.stringify({ comparison: registered.comparison, observations: input.map((row) => ({ ...row, candidate: 0.9 })) }) : options.body,
        affectedVersion: outcome === "different-version" ? "foreign" : options.affectedVersion });
      // A real invalid-ID SDK refusal forces reconciliation even if identical creates become idempotent.
      try { return await create({ ...options, id: " " }); }
      catch (error) { nativeFailure = error; throw error; }
    }) as PmClient["create"];
    if (outcome === "same") {
      assert.deepEqual(await recordPlanEvaluation(w.client, p.candidate, input), evaluatePlan(p, input));
      const result = (await readCompleteLoopItem(peer, `${registered.id}-result`)).item;
      assert.deepEqual(result, (await readCompleteLoopItem(peer, result.id, "1")).item);
    } else await assert.rejects(recordPlanEvaluation(w.client, p.candidate, input), (error: unknown) => error === nativeFailure && isPmCliExpectedError(error));
    assert.equal(attempts, 1); assert.ok(isPmCliExpectedError(nativeFailure));
  }
});

test("fixed evaluation shares rejection's canonical lease and never advances sealed terminal evidence", async () => {
  const w = await workspace(); const p = plan(); await registerEvaluationPlan(w.client, p);
  await w.client.schemaAddType("Environment", { folder: "environments", defaultStatus: "open" });
  await w.client.create({ id: "rl-training-env", type: "Environment", title: "Training" });
  await generation(w.client, p.candidate, spec("rl-seed"));
  const peer = new PmClient({ cwd: w.root, pmRoot: w.pmRoot, author: "fixed-rejection-peer", noExtensions: true });
  const get = w.client.get.bind(w.client); let injected = false; let candidateReads = 0;
  const previousWait = process.env.PM_LOCK_WAIT_MS; process.env.PM_LOCK_WAIT_MS = "0";
  w.client.get = (async (...args) => {
    const result = await get(...args);
    if (!injected && args[0] === p.candidate && args[1]?.at === undefined && ++candidateReads === 2) {
      injected = true;
      await assert.rejects(recordRefusedPolicyCard(peer, "CaNdIdAtE", "Competing stop"), (error: unknown) => isPmCliExpectedError(error) && error.context.code === "lock_conflict");
      await assert.rejects(peer.update(p.candidate, { title: "Competing SDK write" }), (error: unknown) => isPmCliExpectedError(error) && error.context.code === "lock_conflict");
    }
    return result;
  }) as PmClient["get"];
  try { assert.deepEqual(await recordPlanEvaluation(w.client, p.candidate, observations(p)), evaluatePlan(p, observations(p))); }
  finally { Object.assign(w.client, { get }); if (previousWait === undefined) delete process.env.PM_LOCK_WAIT_MS; else process.env.PM_LOCK_WAIT_MS = previousWait; }
  assert.ok(injected);
  // A separate candidate is rejected before its first result. Its empty result slot
  // must stay empty, and the sealed rejection must remain immediately readable.
  const stopped = plan({ candidate: "rl-stopped" }); await registerEvaluationPlan(w.client, stopped);
  await generation(w.client, stopped.candidate, spec("rl-seed", ["rl-stopped-collection"]));
  assert.equal(await recordRefusedPolicyCard(peer, stopped.candidate, "Stop before evaluation"), "refused");
  await assert.rejects(recordPlanEvaluation(w.client, stopped.candidate, observations(stopped)), refusal("eval_plan_stopping"));
  assert.equal((await peer.listAllComplete({ includeBody: false })).items.some((item) => item.id === `${stopped.candidate}-evaluation-plan-result`), false);
  assert.equal((await readEvaluationDecision(peer, stopped.candidate)).report, null);
});

test("generation comparison pins survive parsing and reject malformed or changed plan identities", async () => {
  for (const value of [null, "", "wrong", 7]) assert.throws(() => extractGenerationSpec(`\`\`\`json\n${JSON.stringify({ ...spec(), evaluation_plan: value })}\n\`\`\``, "Generation"), (error: unknown) => isPmCliExpectedError(error) && error.context.code === "invalid_evaluation_plan");
  const w = await workspace(); await registerEvaluationPlan(w.client, plan());
  await generation(w.client, "rl-candidate", { ...spec("rl-seed"), evaluation_plan: "a".repeat(64) });
  await assert.rejects(recordPlanEvaluation(w.client, "rl-candidate", observations()), refusal("eval_plan_drift"));
});


test("generation JSON fences retain exact delimiters and first-match behavior", () => {
  const value = spec(); const json = JSON.stringify(value);
  for (const body of ["", "```JSON\n" + json + "\n```", "```json\r\n" + json + "\r\n```", "```json\n\n```", "```json\n" + json]) {
    assert.throws(() => extractGenerationSpec(body, "Generation"), (error: unknown) => isPmCliExpectedError(error) && error.context.code === "generation_missing_spec");
  }
  const fence = "```json\n" + json + "\n```";
  for (const body of [fence, "prefix\n" + fence + "\nsuffix", fence + "\n```json\ninvalid\n```", "```text\nignore\n```\n" + fence]) assert.deepEqual(extractGenerationSpec(body, "Generation"), value);
});

test("generation JSON fence scan bounds 100k repeated unclosed openers", () => {
  const script = `
    import assert from "node:assert/strict";
    import { isPmCliExpectedError } from "@unbrained/pm-cli/sdk/runtime";
    import { extractGenerationSpec } from "./index.ts";
    import { proofTime } from "./test/support/proof-budget.ts";
    const input = ${JSON.stringify("```json\nx")}.repeat(100_000);
    const start = performance.now();
    assert.throws(() => extractGenerationSpec(input, "Generation"),
      (error) => isPmCliExpectedError(error) && error.context.code === "generation_missing_spec");
    assert.ok(performance.now() - start < proofTime(2_000), "100k openers must scan within the profile's time budget");
    console.log("100k linear scan passed");
  `;
  assert.match(runTimedProof(["--input-type=module", "-e", script], 20_000), /100k linear scan passed/);
});


test("hashed evidence uses UTF-8 byte order for mixed-form and Unicode native IDs", async () => {
  const w = await workspace();
  const ids = ["rl-z", "rl-é", "rl-a_1", "rl-a-1"];
  const native = (await w.client.create({ id: "rl-source", type: "Decision", title: "Evidence ordering" })).item;
  const items = ids.map(id => ({ ...native, id }));
  const expected = ["rl-a-1", "rl-a_1", "rl-z", "rl-é"];
  const evidence = evaluationEvidence("a".repeat(64), items);
  assert.deepEqual(evidence.inputs.map(item => item.id), expected);
  assert.equal(evaluationEvidence("a".repeat(64), [...items].reverse()).digest, evidence.digest);
});

test("fixed declaration and result publication refuse native create ABA without erasing peer history", async () => {
  for (const domain of ["plan", "result"]) {
    const w = await workspace(); const peer = new PmClient({ pmRoot: w.pmRoot, cwd: w.root, author: "ordinary-peer", noExtensions: true });
    if (domain === "result") { await registerEvaluationPlan(w.client, plan()); await generation(w.client, "rl-candidate", spec("rl-seed")); }
    const create = w.client.create.bind(w.client); let injected = false; let path = ""; let history = ""; let expected: readonly string[] = [];
    w.client.create = (async (options) => {
      const result = await create(options);
      if (!injected) {
        injected = true; const body = String((await readCompleteLoopItem(peer, result.item.id)).item.body);
        await peer.update(result.item.id, { body: "Peer evidence" }); await peer.update(result.item.id, { body });
        path = join(w.pmRoot, domain === "plan" ? "plans" : "decisions", `${result.item.id}.toon`); history = join(w.pmRoot, "history", `${result.item.id}.jsonl`);
        expected = [readFileSync(path, "utf8"), readFileSync(history, "utf8")];
      }
      return result;
    }) as PmClient["create"];
    const publish = () => domain === "plan" ? registerEvaluationPlan(w.client, plan()) : recordPlanEvaluation(w.client, "rl-candidate", observations());
    await assert.rejects(publish(), (error: unknown) => isPmCliExpectedError(error) && error.context.code === "loop_write_conflict");
    assert.ok(injected); assert.deepEqual([readFileSync(path, "utf8"), readFileSync(history, "utf8")], expected);
    await publish(); // A new invocation may adopt the now-stable, valid native record.
    assert.deepEqual([readFileSync(path, "utf8"), readFileSync(history, "utf8")], expected);
  }
});


test("block coverage: sparse native Run snapshots retain absent optional evidence", async () => {
  const w = await workspace(); await w.client.create({ id: "rl-empty-run", type: "Run", title: "Sparse released Run" });
  const complete = await readCompleteLoopItem(w.client, "rl-empty-run");
  const projected = await readCompleteLoopItem(w.client, "rl-empty-run", undefined, "id,type,body,affected_version,created_at,environment,component");
  assert.equal(projected.item.environment, undefined); assert.equal(projected.item.notes, undefined);
  assert.equal(decisionSnapshotDigest(projected.item), decisionSnapshotDigest(complete.item));
});

test("block coverage: a prospective wrong native identity refuses before candidate publication", async () => {
  const w = await workspace(); const registered = await registerEvaluationPlan(w.client, plan());
  const other = await generation(w.client, "rl-other-prospective", { ...spec("rl-seed"), evaluation_plan: registered.comparison });
  await assert.rejects(readEvaluationDecision(w.client, registered.plan.candidate, true, other), refusal("eval_plan_drift"));
  assert.equal((await w.client.listAllComplete({ includeBody: false })).items.some(item => item.id === registered.plan.candidate), false);
});

test("block coverage: reordered retained inputs identify the canonical candidate on refusal", async () => {
  const w = await workspace(); const registered = await registerEvaluationPlan(w.client, plan());
  const current = { ...spec("rl-seed"), evaluation_plan: registered.comparison };
  await generation(w.client, registered.plan.candidate, current);
  const graph = (await readEvaluationDecision(w.client, registered.plan.candidate)).evidence!;
  assert.ok(graph.inputs.length > 1);
  const body = { format: graph.format, comparison: graph.comparison, inputs: [...graph.inputs].reverse() };
  const reordered = parseEvaluationEvidence({ ...body, digest: hashJson(body as unknown as JsonValue) });
  const text = `\`\`\`json\n${JSON.stringify({ ...current, evaluation_evidence: reordered })}\n\`\`\``;
  await w.client.update(registered.plan.candidate, { body: text });
  const history = readFileSync(join(w.pmRoot, "history", `${registered.plan.candidate}.jsonl`));
  await assert.rejects(readEvaluationDecision(w.client, registered.plan.candidate), (error: unknown) => isPmCliExpectedError(error) && error.exitCode === 4 && error.context.code === "eval_plan_drift" && error.context.item_id === registered.plan.candidate);
  assert.equal((await readCompleteLoopItem(w.client, registered.plan.candidate)).item.body, text);
  assert.deepEqual(readFileSync(join(w.pmRoot, "history", `${registered.plan.candidate}.jsonl`)), history);
});

test("block coverage: versionless completed receipts and native read failures retain typed refusals", async () => {
  const w = await workspace(); const id = "rl-legacy-completion";
  const source = await w.client.create({ id: "rl-versionless-input", title: "Legacy decision source", body: "original" });
  const graph = evaluationEvidence(hashJson("legacy comparison"), [source.item]);
  const result = { samples: 1 }; const original = { format: "pm-rl/loop-step/1", input: hashJson("legacy request"), state: "complete", result, digest: hashJson(result), decision_evidence: graph };
  await w.client.create({ id, type: "Decision", title: "Legacy completed receipt", body: JSON.stringify(original) });
  const alteredBody = { format: graph.format, comparison: graph.comparison, inputs: graph.inputs.map(ref => ({ ...ref, digest: hashJson("different input") })) };
  const altered = { ...original, decision_evidence: parseEvaluationEvidence({ ...alteredBody, digest: hashJson(alteredBody as unknown as JsonValue) }) };
  await assert.rejects(verifyCompletedDecisionReceipt(w.client, id, altered), (error: unknown) => isPmCliExpectedError(error) && error.exitCode === 4 && error.context.code === "loop_step_drift" && String(error.context.required).includes(`${source.item.id}@unversioned`));
  const file = join(w.pmRoot, "decisions", `${id}.toon`), malformed = "metadata: [\nmalformed native receipt\n";
  writeFileSync(file, malformed);
  await assert.rejects(verifyCompletedDecisionReceipt(w.client, id, original), (error: unknown) => isPmCliExpectedError(error) && error.exitCode === 1 && error.context.code === "item_document_invalid");
  assert.equal(readFileSync(file, "utf8"), malformed);
});
