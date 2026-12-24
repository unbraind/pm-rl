import { banditProbability, validatedBanditDatasets, type BanditCheckpoint, type BanditDatasets, type BanditExample, type BanditGeneration } from "./bandit.ts";
import { parseEvaluationPlan, type EvaluationObservation, type EvaluationPlanReport } from "./evaluation-plan.ts";
import { hashJson, type JsonValue } from "./index.ts";
import { asJsonObject, expectedFail } from "./refuse.ts";

/** Identifies the fixed plan whose aggregate gate is supplied by the loop's primary evaluator. @internal */
export const LOOP_PANEL_SELECTION = "all-loop-panel-cases";

/** One policy-independent, fixed downstream design. @internal */
export interface LoopPanel {
  readonly design: { readonly cases: readonly (BanditExample & { readonly unit: string })[]; readonly samples: number; readonly max_unit_regression: number };
  readonly digest: string;
}

/** Retain the downstream verdict alongside the independent primary score. @internal */
export interface LoopPanelReceipt {
  readonly plan_digest: string;
  readonly comparison_digest: string | null;
  readonly candidate_mean: number | null;
  readonly samples: number;
  readonly code: "eval_unit_regression" | "loop_panel_budget" | null;
  readonly reason: string | null;
}

/** Compare the policy inputs and rewards independently of case labels. */
function caseContent(example: BanditExample): string {
  return hashJson({ feature: example.feature, features: example.features === undefined ? null : [...example.features], rewards: [...example.rewards] });
}

/** Validate a fixed panel and reuse the bandit's bound and dimensional checks. @internal */
export function parseLoopPanel(raw: unknown, datasets: BanditDatasets): LoopPanel {
  const designFields = asJsonObject(raw, "Downstream panel", "loop_panel_invalid");
  const { cases, samples, max_unit_regression } = designFields;
  if (Object.keys(designFields).length !== 3 || !Array.isArray(cases) || cases.length === 0 || samples !== cases.length || typeof max_unit_regression !== "number") {
    expectedFail("A downstream panel requires cases, one fixed sample per pair, and an explicit max_unit_regression.", "loop_panel_invalid");
  }
  const knownIds = new Set([...datasets.training, ...datasets.evaluation].map((row) => row.id.trim()));
  const knownCases = new Set([...datasets.training, ...datasets.evaluation].map(caseContent));
  const rows = cases.map((entry) => {
    const row = asJsonObject(entry, "Downstream panel case", "loop_panel_invalid");
    const { id, feature, features, rewards, unit } = row;
    return { id, unit, feature, rewards, ...(features === undefined ? {} : { features }) } as BanditExample & { unit: string };
  });
  if (rows.some((row) => typeof row.id === "string" && knownIds.has(row.id.trim()))) {
    expectedFail("Downstream panel cases reuse a collection or primary held-out identity.", "loop_panel_contamination");
  }
  let validated: BanditDatasets;
  try {
    const reference = { ...datasets.training[0], id: "panel dimension reference", balance: undefined };
    validated = validatedBanditDatasets({ training: [reference], evaluation: rows });
  } catch (error) {
    expectedFail(`Invalid downstream bandit cases: ${String(error)}`, "loop_panel_invalid");
  }
  const units = new Map(rows.map(({ id, unit }) => [id, unit]));
  const design = { cases: [...validated.evaluation].sort((a, b) => a.id < b.id ? -1 : Number(a.id > b.id)).map((row) => ({ ...row, unit: units.get(row.id)! })), samples, max_unit_regression };
  if (design.cases.some((row) => knownCases.has(caseContent(row)))) {
    expectedFail("Downstream panel cases overlap the collection or primary held-out data.", "loop_panel_contamination");
  }
  const panel = { design, digest: hashJson(design as unknown as JsonValue) };
  loopPanelPlan(panel, "candidate", "incumbent", "pending");
  return panel;
}

/** Instantiate the same fixed design for each candidate and its current incumbent. @internal */
export function loopPanelPlan(panel: LoopPanel, candidate: string, incumbent: string, incumbentVersion: string) {
  const { cases, samples, max_unit_regression } = panel.design;
  return parseEvaluationPlan({
    format: "pm-rl/evaluation-plan/1", candidate, incumbent, incumbent_version: incumbentVersion,
    population: panel.digest, selection: LOOP_PANEL_SELECTION, correlation_unit: "workflow",
    members: cases.map(({ id, unit }) => ({ id, unit })), objective: "expected_reward", objective_version: "pm-rl/bandit/1",
    evaluation_context: `sha256:${panel.digest}`, direction: "maximize", reward_bounds: [0, 1],
    criterion: { confidence: 0.95, minSamples: 1, effectThreshold: 0 },
    stopping: { kind: "fixed", observations: samples, independent_units: new Set(cases.map(({ unit }) => unit)).size },
    max_unit_regression,
  }, "write");
}

/** Pair exact rewards for both policies on every declared case. @internal */
export function loopPanelObservations(panel: LoopPanel, receipt: BanditGeneration): EvaluationObservation[] {
  return panel.design.cases.map((row) => ({ id: row.id, incumbent: panelReward(receipt.source, row), candidate: panelReward(receipt.candidate, row) }));
}

/** Weight the reward difference so a policy-independent reward stays exact. */
function panelReward(policy: BanditCheckpoint, row: BanditExample): number {
  const [zero, one] = row.rewards;
  const probability = banditProbability(policy, row);
  return zero <= one ? zero + (one - zero) * probability : one + (zero - one) * (1 - probability);
}

/** Keep the existing per-unit guard's outcome and both evidence identities. @internal */
export function loopPanelReceipt(planDigest: string, report: EvaluationPlanReport): LoopPanelReceipt {
  const reason = report.verdict.decision === "refuse" && report.verdict.code === "eval_unit_regression" ? report.verdict.reason : null;
  return { plan_digest: planDigest, comparison_digest: report.comparison, candidate_mean: report.candidate_mean, samples: report.observations,
    code: reason === null ? null : "eval_unit_regression", reason };
}
