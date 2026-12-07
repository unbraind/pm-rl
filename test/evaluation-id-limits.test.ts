/** Admission limits apply to complete new reservations, including SDK prefix and outcome suffixes. */
import assert from "node:assert/strict";
import { readFileSync, rmSync } from "node:fs";
import { test } from "node:test";
import { EXIT_CODE, isPmCliExpectedError } from "@unbrained/pm-cli/sdk/runtime";
import { approveEvaluationPlan, createCausalEvaluationArtifact } from "../evaluation-lifecycle.ts";
import { evaluationComparison, evaluationPlanId, parseEvaluationPlan, registerEvaluationPlan, resolveEvaluationPlan, validateEvaluationIdentities, type EvaluationPlan } from "../evaluation-plan.ts";
import { encodeBoundedJson } from "../tracker-record.ts";
import { causalWorkspace } from "./fixtures/causal-evaluation.ts";
import { trackerDigest } from "./fixtures/replay-order.ts";

const sequential = JSON.parse(readFileSync(new URL("../examples/evaluation-plan-causal.json", import.meta.url), "utf8")) as EvaluationPlan;

/** Match the public identifier refusal independently of its rendered message. */
function oversized(error: unknown): boolean {
  return isPmCliExpectedError(error) && error.exitCode === EXIT_CODE.USAGE && error.context.code === "rl_identifier_invalid";
}

test("generated Plan IDs count UTF-8 bytes after appending the suffix on writes", () => {
  const candidate = "é".repeat(92);
  assert.equal(Buffer.byteLength(evaluationPlanId(candidate, "write")), 200);
  assert.equal(Buffer.byteLength(evaluationPlanId(candidate + "x")), 201);
  assert.throws(() => evaluationPlanId(candidate + "x", "write"), oversized);
});

test("declarations reserve the longest numbered look, fixed result and shadow observation", () => {
  assert.ok(sequential.stopping.kind === "sequential");
  const { ordering, ...timestamp } = sequential;
  const stopping = { ...sequential.stopping, looks: [1, 2, 3, 4, 5, 6, 7, 8, 9, sequential.stopping.independent_units] };
  const fixed = { ...timestamp, stopping: { kind: "fixed" as const, observations: stopping.observations, independent_units: stopping.independent_units } };
  const cases = [
    { plan: { ...timestamp, ordering, stopping }, suffix: "-evaluation-plan-look-10" },
    { plan: { ...timestamp, stopping }, suffix: "-evaluation-plan-look-10" },
    { plan: fixed, suffix: "-evaluation-plan-result" },
    { plan: { ...fixed, shadow: "shadow" }, suffix: "-evaluation-plan-shadow-" + "0".repeat(64) },
  ];
  for (const { plan, suffix } of cases) {
    const candidate = "x".repeat(200 - suffix.length);
    assert.equal(parseEvaluationPlan({ ...plan, candidate }, "write").candidate, candidate);
    const tooLong = { ...plan, candidate: candidate + "x" };
    assert.equal(parseEvaluationPlan(tooLong).candidate, tooLong.candidate);
    assert.doesNotThrow(() => validateEvaluationIdentities(tooLong));
    assert.throws(() => parseEvaluationPlan(tooLong, "write"), oversized, suffix);
  }
});

test("approval and registration reject a prefix-expanded outcome before writing native history", async (t) => {
  const cwd = process.cwd();
  const w = await causalWorkspace();
  t.after(() => { process.chdir(cwd); rmSync(w.root, { recursive: true, force: true }); });
  const raw = "a".repeat(200 - "-evaluation-plan-look-1".length - "rl-".length);
  const allowed = { ...w.plan, candidate: raw };
  const invalid = { ...allowed, candidate: raw + "a" };
  assert.equal(parseEvaluationPlan(invalid, "write").candidate, invalid.candidate);
  assert.equal((await resolveEvaluationPlan(w.client, allowed, "write")).candidate, "rl-" + raw);
  const before = trackerDigest(w.pmRoot);
  await assert.rejects(resolveEvaluationPlan(w.client, invalid, "write"), oversized);
  await assert.rejects(approveEvaluationPlan(w.client, invalid), oversized);
  await assert.rejects(registerEvaluationPlan(w.client, invalid), oversized);
  const { ordering: _ordering, ...fixed } = invalid;
  await assert.rejects(registerEvaluationPlan(w.client, { ...fixed, stopping: { kind: "fixed", observations: fixed.members.length, independent_units: fixed.members.length } }), oversized);
  assert.equal(trackerDigest(w.pmRoot), before);
  await approveEvaluationPlan(w.client, allowed);
  assert.equal((await registerEvaluationPlan(w.client, allowed)).id, "rl-" + raw + "-evaluation-plan");
});

test("an existing causal review with an oversized reservation can be verified and retried", async (t) => {
  const cwd = process.cwd();
  const w = await causalWorkspace();
  t.after(() => { process.chdir(cwd); rmSync(w.root, { recursive: true, force: true }); });
  const plan = { ...w.plan, candidate: "rl-" + "a".repeat(175) };
  assert.ok(plan.stopping.kind === "sequential");
  const id = plan.stopping.review, comparison = evaluationComparison(plan);
  await createCausalEvaluationArtifact(w.client, plan, { id, type: "Decision", title: "Reviewed causal evaluation design", body: encodeBoundedJson({ format: "pm-rl/sequential-review/1", comparison }) }, [{ id, stage: 0 }]);
  const before = trackerDigest(w.pmRoot);
  assert.deepEqual(await approveEvaluationPlan(w.client, plan), { id, comparison });
  await assert.rejects(registerEvaluationPlan(w.client, plan), oversized);
  assert.equal(trackerDigest(w.pmRoot), before);
});
