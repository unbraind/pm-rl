# pm-rl

**Reinforcement-learning programme management, on the pm SDK.** Production slices provide
content-addressed environments and benchmarks, attributable run and evaluation lifecycles,
fail-closed leaderboards, recursive-improvement lineage gates, transitive invalidation, and run
comparison. Run metrics live in merge-safe notes and are proven to union losslessly when two real
Git branches append independently. Sweeps expand into independent child-run arms and sim-to-real
transfer reports the per-metric gap series across a run's checkpoints — both fully implemented,
with no hidden or partial commands. The persisted recursive loop (`pm rl loop run`) executes a
bounded collect → train → evaluate → promote-or-reject cycle over the built-in deterministic
bandit or a calibration head over a frozen System One decision model, records every generation as tracker items and merge-safe history, and stops itself on its
own hard bounds. Interrupted executions resume from persisted generations; `loop status` reconstructs their state.

`pm-rl` is published on npm. The [npm package page](https://www.npmjs.com/package/pm-rl)
lists the current version and release history.

## Install and activate

Use the `@unbrained/pm-cli` host SDK `>=2026.11.8` and Node.js `>=22.18.0`.
Run activation commands from an initialized pm project (`pm init`).
With a compatible host already installed, activate directly from the registry:

```sh
pm package install npm:pm-rl
pm rl --help
```

To install both packages as local dependencies, then activate the extension,
choose npm or Bun:

```sh
npm install "@unbrained/pm-cli@>=2026.11.8" pm-rl
npx --no-install pm package install ./node_modules/pm-rl

bun add "@unbrained/pm-cli@>=2026.11.8" pm-rl
bunx --bun --no-install pm package install ./node_modules/pm-rl
```

To run the host without adding it as a project dependency, use npx or bunx:

```sh
npx --package "@unbrained/pm-cli@>=2026.11.8" pm package install npm:pm-rl
bunx --bun --package "@unbrained/pm-cli@>=2026.11.8" pm package install npm:pm-rl
```

`pm-rl` exports an SDK and has no standalone executable. Run npx or bunx
against the pm host. Installing the npm package alone does not activate it.

## Quick start

After activation, run commands through the pm host:

```bash
pm rl env register --file environments/grid-v3.json
pm rl benchmark register --file benchmarks/safety-v1.json
pm rl eval record --run run-ppo-7 --benchmark benchmark-safety-v1-... --checkpoint sha256:... --score 0.91 --passed true
pm rl leaderboard benchmark-safety-v1-...
```

To run the built-in recursive loop, use the local npm or Bun dependency
installation above so the examples are available under `node_modules/pm-rl`.
Create a Decision containing the promotion allowance, then run the packaged example:

```bash
printf '%s\n' '```json' '{"permitted_promotions":3}' '```' > approval.md
pm create Decision "Allow three bandit promotions" --id demo-approval --body-file approval.md
pm rl loop run demo-loop --file node_modules/pm-rl/examples/loop-bandit.json --approval demo-approval --json
pm rl loop status demo-loop --json
pm rl loop resume demo-loop --approval demo-approval --json
```

A new loop records its approval Decision in the seed before it collects the
first sample. If collection is interrupted, pass that same Decision to
`run` or `resume`. Its short and fully qualified SDK IDs are interchangeable.
A different Decision returns `loop_approval_mismatch` before a trainer starts.
To use a separate budget, start a new loop ID.

For a local build, run `npm run build` and `npm pack` in this repository, then
install the resulting tarball in the consumer project with
`npm install ../artifacts/pm-rl-VERSION.tgz`, substituting its location and version.
Initialize a fresh consumer with `pm init rl --defaults`, then activate with
`pm package install ./node_modules/pm-rl --project`. The seed Generation retains the whole
configuration and a terminal report in its comment history; each attempted
generation retains its collection metrics, checkpoint weights and evaluation
results. Budget and generation limits stop before another batch is collected.
Promotion requires both a strictly higher exact held-out expected reward and a
Hoeffding-bounded sampled improvement. A tie or regression preserves the last
promoted checkpoint, even when noisy samples favor the candidate.

The typed SDK entry point is `runRlLoop(client, { pmRoot, author }, { id, config,
approval, signal? })`, exported from `pm-rl`. Repeating an id resumes it; use unique ids for independent runs. `resumeRlLoop(client, coordinates, { id, approval, signal? })` loads the stored programme, and `rlLoopStatus(client, id)` performs a read-only reconstruction. `onPhase(phase, generation)` observes durable phase boundaries for telemetry and interruption drills.
Its `RlLoopReport` names every attempted generation and the terminal condition.
Repeated held-out selection is adaptive validation; use an independent final
benchmark for unbiased performance claims.

For decision-model training, select `"trainer": "systemone"` and provide a
`decision_model` with `base_url`, `model` and `timeout_ms`, choice `questions`,
disjoint labelled PM items in `training`/`evaluation`, and the bounds described in
[the adapter contract](docs/durable-systemone-validation.md). No new runtime dependency is required.
The packaged `examples/loop-systemone.json` supplies a complete two-generation
configuration for the same synthetic demonstration. Run `npm run test:live:systemone`
locally for two real `tev1:4b` generations. Override
`SYSTEMONE_BASE_URL` and `SYSTEMONE_MODEL` for another TypeSafe-compatible service.
CI uses real in-process HTTP servers and never calls Ollama.

---

## Why this exists

`project management = context management`. An RL programme is one of the most context-heavy
things an agent can run: dozens of environments, hundreds of runs, sweeps whose individual
trials mean nothing without a baseline, and benchmark scores that are worthless without the
exact environment version, seed and checkpoint behind them.

Today that context lives in a dashboard, a folder of JSON, and shell history. None of it is
reviewable, none of it merge-safe, and none of it available to the agent that has to decide
what to train next. The number an agent most needs — *is this result still valid after I
changed the reward spec* — is not written down anywhere.

pm-rl makes the programme itself a tracker.

## Why pm is the right substrate, and not just a place to put labels

Two properties do the real work, and neither is incidental.

**Metric logging is append-only, and so are pm notes.** A training run emits a monotonically
growing series of events. `pm rl run log` validates the complete input, packs canonical NDJSON
into compressed segments of at most 48 KiB decoded data and 65 KiB serialized note text, and
appends the segments as one atomic mutation. pm's field-aware merge drivers preserve every
accepted branch occurrence when branches merge.
The reader remains compatible with the original one-event `pm-rl/1` notes. The package test
suite creates two real Git branches, appends the same measurement on each, merges them, and
reads both occurrences back through the public command.

Event identity is the accepted note occurrence, not the metric payload. Two identical
measurements may be legitimate and remain distinct; `run log` therefore has at-least-once
semantics and never guesses that equal payloads are retries. A producer that cannot tolerate a
duplicate must resume from its own acknowledged input boundary rather than replay an uncertain
batch.

The corollary is a hard design rule: **metrics go to history, never to an item's body.** A body
is a scalar field, and two sides changing a scalar is a real conflict. A series written to the
body would conflict on every concurrent write. A series written to history never does.

**Runs are a dependency graph, and pm already has one.** A run depends on an environment
version and a base checkpoint; an eval result depends on a run and a benchmark version; a
transfer measurement depends on two environments. `pm update --dep` models that and `pm graph`
queries it — so *"which results are invalidated if I change this reward spec"* is a reachability
query the host can already answer, not a feature to build.

## What it tracks

| type | holds | key constraint |
| --- | --- | --- |
| **Environment** | task suite, action/observation space, reward specification and version | Content-addressed; registration is idempotent and every use verifies that the stored body still matches its identity |
| **Run** | algorithm, hyperparameters, base checkpoint, environment reference, determinism receipt | Metric series lives in the item's **history**, never its body |
| **Sweep** | search space, selection rule; children are runs | Arms are independent items, so two agents can run two arms on two branches |
| **Benchmark** | tasks, scoring function, pass criteria, version | May declare a contamination edge to an environment whose task suite it overlaps |
| **EvalResult** | one checkpoint scored against one benchmark version | Depends on both, so provenance is complete |
| **Transfer** | the measured per-metric gap between a source environment and a target one for one checkpoint | Depends on **both** environments — the sim-to-real gap becomes tracked data, not folklore |
| **Generation** | base checkpoint, the policy that collected the training data, those collection runs, and the training configuration | Its parent is the generation whose policy did the collecting, so lineage is an edge rather than a filename convention |
| **GateEpisode** | one judged candidate against a registered gate environment: content-addressed candidate-tree identity, per-gate results, extracted verdict, and its pull-request link | Content-addressed; replay resolves that exact artifact before re-deriving the verdict, so a moved verdict is caught, not trusted |
| **MergeOutcome** | whether one pull request actually merged | The real side of the sim-to-real gap: paired by pull-request link against gate episodes, with unpaired sides reported as coverage |

## Available commands

| command | what it does |
| --- | --- |
| `pm rl env register` / `list` / `show` | Declare and version environments and their reward specifications |
| `pm rl benchmark register` | Declare a content-addressed task suite, scoring function, pass criteria, score direction, and typed contamination edges |
| `pm rl eval record` | Record an immutable score/pass verdict whose typed edges and body trace to its checkpoint, source run, exact benchmark, environment, and reward specification |
| `pm rl leaderboard` | Rank one benchmark version deterministically after a complete-corpus graph read; refuse mixed environment versions and declared training/eval contamination |
| `pm rl run start` / `log` / `show` / `finish` | Snapshot exact environment and configuration provenance, append validated NDJSON metrics from a file or stdin, order the series by step, and refuse to finish an empty run |
| `pm rl generation register` / `show` | Record one policy generation of a recursive self-improvement lineage, parented to the generation it was trained from, carrying its base checkpoint and collection runs. Registration records provenance only; the scores, gap and promotion evidence stay null until `promote` populates them. A seed may declare a `--policy` that its children's collection runs must match; a seed with no declared policy skips the run-policy check, since there is no declared policy to violate |
| `pm rl generation promote` | Promote a candidate generation, but only after the contamination and approved-budget refusals below both pass |
| `pm rl lineage` | Print the generation chain with each hop's promotion evidence, its direction-aware proxy-to-held-out gap, and any invalidation, reported with a distinct reason per condition (edited, unreadable, no recorded identity, or absent) |
| `pm rl invalidate` | Given one environment or benchmark version, list every `Run`, `EvalResult` and `Transfer` transitively invalidated by changing it, each with the exact dependency path (`env-v1 → run-a → eval-a1`) by which the change reaches it. The walk is directional over the `dependencies` edges pm itself stores, so changing an environment version never reports another version's runs |
| `pm rl compare` | Diff two runs at the metric level over their common step range and report the hyperparameter, environment-version and reward-spec delta alongside, because a metric difference with no configuration difference beside it is not an explanation |
| `pm rl run verify` | Re-derive a run's determinism receipt — seed policy, library versions, device, environment item id — against a fresh one and refuse any drift naming every differing field, without mutating anything ([`pm-rl-dpug`](.agents/pm/features/pm-rl-dpug.toon)) |
| `pm rl sweep plan` / `status` | Expand a declared search space into one child Run per arm with the arm's hyperparameters recorded; report per-arm progress and a verdict only when the selection rule supports one ([`pm-rl-mqdb`](.agents/pm/features/pm-rl-mqdb.toon)) |
| `pm rl transfer record` / `gap` | Record one measured per-metric sim-to-real gap for one checkpoint, linked to both environment versions; report the gap series across a run's checkpoints in order, holding transfers whose environments went stale out of the series with reasons ([`pm-rl-06n6`](.agents/pm/features/pm-rl-06n6.toon)) |
| `pm rl episode env register` / `record` / `replay`, `pm rl outcome record`, `pm rl simreal gap` | The fleet's own mandatory gates as a content-addressed environment: episodes store a candidate-tree identity (git tree or patch hash), replay resolves that exact artifact before re-deriving the verdict, every episode links its pull request, and the sim-to-real gap is computed over the paired cohort with denominators stated and unpaired sides reported as coverage ([`pm-rl-0cqg`](.agents/pm/features/pm-rl-0cqg.toon)) |
| `pm rl loop run` | Execute or resume a bounded `bandit`, `systemone` or `lm` programme, preserving per-generation artifacts, logical sample accounting and transactional promotions. |
| `pm rl loop status <id>` | Reconstruct phases, consumed samples, checkpoints and terminal reason without writes. |
| `pm rl loop resume <id>` | Load the seed's persisted programme; requires the governing `--approval` Decision. `--force-takeover` audits explicit recovery of an ambiguous or stale controller lease. |

Interrupted Sweep publication retains every committed Run and Sweep. A failed
acknowledgement or verification returns `superseded` with a reconciliation remedy;
inspect current SDK state and choose a fresh id for a new plan. Process jobs use
the same retention policy: interrupted publication keeps held budget charged and
preserves the actual transition instead of reversing a peer's progress. Every process lifecycle write
checks its captured durable history revision under the SDK item lock, and journal
keys bind that revision and the full target digest. Publication failures propagate
through the executor without being reclassified as trainer failures or refunds.
A staging access failure on resume retains the running job's resource charges.
Only a job still proven unlaunched may release its reservation; subsequent jobs
remain subject to the consumed budget.

All commands listed above are implemented. [Recursive training execution](RECURSIVE_TRAINING.md)
documents the local process and Docker Compose adapters and remaining scheduler work.

Influence evidence already admitted into a loop survives compaction of its report history:
`run`, `resume` and `status` verify the persisted seed seal. New proposals still
require their historical report citation, and altered seed seals refuse.

## Implemented refusals

The first slice fails closed when context would otherwise become misleading:

1. **A mutated environment cannot start a run.** The command re-hashes the stored specification
   and requires its full hash and content-addressed id to agree, directing the caller to register
   changed behavior as a new version.
2. **An empty run cannot finish.** A terminal Run must contain at least one validated finite
   metric event, so “completed” cannot silently mean that the trainer produced no evidence.
3. **A contaminated candidate cannot be promoted.** Promotion walks provenance edges and refuses
   when the evaluation set is reachable from the candidate's training data, naming the exact path.
   It refuses rather than warns, because a warning on a self-improving loop is a warning nobody
   reads on the tenth generation. A promotion is also refused when the provenance graph is
   unreadable — a collection run that does not resolve leaves the contamination check unable to
   decide overlap, so the promotion is refused (`provenance_unreadable`) rather than treated as
   clean. The lineage view stays tolerant of an unresolvable run, because a degraded view is
   still useful; only a promotion decided on a degraded graph is refused. A parent chain that
   loops is refused the same way (`lineage_cycle`): the ancestry walk can never reach a seed, so it
   would return a TRUNCATED lineage and the contamination check would compare only the part it
   reached — an environment reachable past the repeat point would never be compared, and a
   contaminated candidate would pass a gate that reported nothing wrong. The view again stays
   tolerant and simply stops walking.
   The contamination verdict is decided **inside** the writer lock, over a fresh walk of the whole
   ancestry, so a peer that contaminates an ANCESTOR while this caller waits for the lock cannot
   leave a stale clean verdict behind — the leaf would be byte-identical, and comparing only the
   candidate would miss it. The pre-lock walk is kept as a fast refusal so an obviously
   contaminated candidate never takes the lock; the in-lock walk is the one that decides. The
   promoting write is rendered from the body read inside the lock, so a peer edit that the verdict
   does not depend on survives the promotion rather than being silently overwritten.
4. **The loop cannot advance past its approved budget.** Promotion counts the generations already
   promoted under an approval item and refuses beyond the permitted count, directing the caller to
   extend the approval. The count, **the approval's permitted count**, and the promotion write all
   run inside one workspace writer lock (`commitWorkspaceTransaction`). Both sides of the budget
   comparison are re-read there, not just the count: an approval narrowed while a caller waits
   would otherwise be compared against the capacity it had before, and the promotion would exceed
   the approval that actually governs it. Callers that **acquire** the lock serialize rather than
   one being rejected for contention. Acquiring the lock does not itself refuse: the holder
   re-reads both values and reports `budget_exceeded` only when that re-read finds no remaining
   capacity, which is a terminal condition a recursive loop must respect. A caller that exceeds the
   bounded acquisition wait reports `lock_conflict` instead, without ever re-reading. A Generation whose body is uncountable (no JSON fence or an
   unparseable spec) makes the budget undecidable and is refused (`budget_undecidable`) rather than
   skipped, because treating unreadable provenance as absent provenance inverts the contract. This
   is the property that keeps a recursive loop from running unattended further than a human
   authorized. The same lock makes **one generation promote at most once**: the already-promoted
   check is re-run inside the critical section, because the pre-lock check reads state every
   concurrent caller sees before any of them holds the lock, so all of them would pass it.
   The lock wait is **bounded**, not unlimited: a caller that cannot acquire it within 30 seconds
   fails with `lock_conflict` (exit 4), naming the current owner and how long it waited. That is a
   retryable outcome, so contention is bounded rather than eliminated — but it is reported as
   contention, never as a promotion that did not happen.
5. **Incomparable scores cannot form a gap.** The proxy and held-out scores must share the same
   objective, objective version, and optimization direction. Subtracting scores that name different
   objectives yields a number that is not a gap, and a `maximize` proxy against a `minimize` held-out
   score adds capabilities instead of measuring drift; both are refused (`incomparable_scores`),
   naming the differing fields. An objective that declares no positive comparable scale is refused at
   score parse time (`invalid_scale`) rather than compared: the gap is computed over normalized
   scales, so a missing scale means there is nothing to normalize against and the subtraction would
   produce a number whose units are undefined. A generation spec is also refused when its promotion
   evidence is
   inconsistent — promoted records must carry their approval, both scores, and their gap, and
   unpromoted records must carry none of them (`promoted_missing_evidence` / `unpromoted_with_evidence`),
   so two consumers never disagree about whether a record counts as promoted. The stored identities —
   `parent`, `approval`, and each `collection_runs` entry — are trimmed at the parse boundary, and a
   blank `approval` or a blank run id is refused (`empty_approval` / `empty_collection_run`), because
   all of them are compared by strict equality: a promoted record storing
   `"  approval-a  "` or `""` would satisfy the evidence invariant while matching no approval id, and
   so consume none of the budget it was promoted under.
6. **Runs from different environment versions cannot be compared.** `pm rl compare` refuses
   (`environment_version_mismatch`) when the two runs recorded different environment versions, naming both runs and
   both environment ids, because a metric difference across environment versions launders the version change into an
   apparent improvement. A run that records no environment at all is refused the same way
   (`run_environment_unrecorded`): comparability is undecidable, and a best-effort diff would answer a question that
   has exactly one answer. A Run whose body lacks the environment snapshot or configuration sections `rl run start`
   writes is refused (`run_body_unreadable`) rather than diffed against an invented empty configuration.
7. **Incomparable or contaminated evaluations cannot be ranked.** `pm rl leaderboard` certifies
   a complete, unbounded tracker inventory before filtering EvalResults. If even an unrelated
   item is unreadable, the command exits with code 1 and leaves stdout empty. With `--json`,
   stderr carries `list_source_incomplete`. In default TOON mode, stderr describes the
   incomplete read. For a complete inventory, the command refuses
   (`environment_version_mismatch`) when rows span more than one environment version and names every
   version, because cross-version scores do not share a measurement context. It also refuses
   (`benchmark_contaminated`) when the benchmark's immutable contamination graph names the training
   environment, including the suite name, version, benchmark id, and overlapping environment in the
   error. Every accepted row is re-verified against its typed Run and Benchmark edges and the
   current content identities of its environment and reward specification before ranking.

All exit non-zero. The gap-widening check needs at least two consecutive gaps, so
`pm rl lineage --gap-window` requires an integer of at least 2.

## Recursive self-improvement

`pm rl improver run` adds a second recursive level: a versioned proposal policy
learns search preferences from its own development outcome ledger. Each generation
proposes K bounded learner configurations, fits them through the reserved CPU
process trainer, and applies the existing learner promotion gate. The updated
improver must then find better **promoted** learners than its incumbent on separate
meta trackers with the same fit and optimizer budget. Every policy, proposal,
score and decision has a durable PM receipt; a real SIGKILL after an update resumes
without another launch of its settled jobs.

The real experiment uses chronological, class-balanced time-to-close and item-type
tasks on copied public tracker snapshots. Features use strictly earlier history;
future-history and type-label sentinels are covered by behavioral revert proofs.
The final audit trackers are opened after all three generations commit. Run
`npm run build` and `npm run test:live:improver` to reproduce the fixed CPU programme.
The [recursive improver contract](docs/recursive-improver.md) explains artifact
schemas, data boundaries, equal budgets, confidence units and recovery.

<!-- improver-measurement:start -->
The completed public-tracker run used **34 reserved fits and 8,704 SGD updates**
across three generations (K=1), with seed 42 and zero model tokens. Every score
below is a retained, gate-approved learner score; class balancing makes both
constant baselines 0.50.

| Generation | Time-to-close | Item type | Majority / retained seed | Meta score (95% tracker CI) | Improver promotion | Held-out constant candidates | Beat train majority |
| --- | ---: | ---: | ---: | --- | --- | ---: | ---: |
| 1 | 0.50 | 0.50 | 0.50 / 0.50 | 0.50 [0.00, 1.00] | refused | 0/10 | 10/10 |
| 2 | 0.50 | 0.50 | 0.50 / 0.50 | 0.50 [0.00, 1.00] | refused | 4/10 | 6/10 |
| 3 | 0.50 | 0.50 | 0.50 / 0.50 | 0.50 [0.00, 1.00] | refused | 5/10 | 7/10 |

The single review-fix repetition completed in **244.523 seconds** with the same
sealed dataset. Candidate counts include development and both meta searches.
Of 30 fitted candidates, **21 predicted both classes on held-out data** and **23
beat the 0.50 training majority**; each generation's
`any_candidate_beats_train_majority` is true. Candidate held-out accuracies range
from 0.375 to 0.667. The evidence records each candidate's exact class counts,
distinct prediction count and training scores, including rejected candidates.
Final audit has 2/4 constant candidates and 2/4 that beat training majority.

The measured 0.50 null therefore reflects **retention of the constant seed after
learner gate refusal**, plus an underpowered outer comparison. Some candidates
produce a constant held-out class, but uniform learner collapse or an inability
to fit training signal does not explain the result. Training gains and varied
predictions do not establish held-out or proposer improvement.

No learner or improver was promoted. The two meta trackers are below the
unchanged ten-sample minimum; each outer gain is 0 with conservative lower bound
-2.701813717997259. These wide intervals establish no improvement. Final audit
accuracy stays 0.50 for both targets (16 time-to-close and 24 item-type examples).
The complete dataset, artifact, resource and timing receipts are in
[the measured evidence](docs/improver-live-evidence.json).
<!-- improver-measurement:end -->

### Learner recipe search and provenance gates

`pm rl meta run` also searches the bounded recipe that trains each candidate.
The programme names a versioned content-addressed initial recipe; every inner
generation records its recipe digest. Seeded search can vary learning rate,
steps, batch, data selection, curriculum, temperature and reward-shaping weights
within declared domains. Optional local `tev1:4b` proposals use the existing
calibration adapter and fall back to seeded search when unavailable. One existing
Decision bounds the entire search and every inner process fit through atomic
reservations; the loop cannot enlarge that approval.

Recipe selection receives only exact-match meta-validation evidence from separate
public tracker repositories. Inner held-out data stays in its evaluator; the
proposer has no dataset capability. A proxy-only gain is refused by the existing
statistical gate. The final-test repositories are opened only after all recipe
promotions, and report the initial versus selected policy without influencing
selection. Reports include constant-majority baselines, predicted-label counts and
pairwise candidate disagreement, computed inside the evaluator. The current
tracker learner does not beat that baseline; the committed signal sanity case
proves that real gain can promote under the same gate. [The meta-recursive contract](docs/meta-recursive.md) documents the
data boundary, confidence assumptions, idempotent resume and measured real-data
acceptance. Start with [the bounded programme](examples/meta-trackers.json) and
`pm rl dataset build --from-trackers <first-directory> <more-directories...> --output <new-directory>`.

The [history-prefix learner](docs/history-prefix.md) adds `--task history-prefix`:
a bounded logistic classifier reads event counts/order, field changes, elapsed time,
author count and hashed first-title/description words. Its time-to-close target is
balanced on fit repositories (472 fast / 471 slow; median 47.356 seconds), with
regularisation, n-gram order, hashing width and learning rate searched over two meta
generations under the existing process budget and unchanged promotion gate. The
[public live receipt](docs/prefix-live-evidence.json) retains every fit and refusal,
majority baselines, prediction diversity and the final-test comparison. Five fits
change parameters, but none promotes; final-test remains 220/385, equal to its
majority baseline.

The current pm-rl runtime **executes, tracks and gates** a bounded numerical loop: a generation collects trajectories,
the built-in bandit trainer produces a successor, and the successor collects the next generation's
trajectories. `pm rl loop run` executes these steps with the built-in contextual
bandit, the frozen System One model with a fitted calibration head, or a tiny
causal transformer with trainable LoRA adapters (`trainer: "lm"`). The LM base
is regenerated by deterministic copy pretraining; REINFORCE updates real adapter
parameters from sampled sequence rewards. [LM adapter validation](docs/lm-adapter.md)
records a three-generation real CLI run, checkpoint hashes, held-out exact-match
improvement and regression refusal. SDK leases serialize controllers, persisted receipts support crash recovery, and real calibration parameters change across generations. [Durable adapter validation](docs/durable-systemone-validation.md) explains the shared worktree authority and endpoint boundary.
For endpoints with durable immutable receipts, set
`decision_model.receipt_protocol: "idempotency-v1"`. The controller persists a
run namespace, sends stable content-bound request IDs as `Idempotency-Key`, and
recovers the original decision and token usage after a lost response or hard
kill before the PM commit. Receipt IDs and physical inference counts are stored
with each metric event; terminal resume makes no requests. See the
[endpoint contract and crash proofs](docs/durable-systemone-validation.md#recoverable-external-decision-receipts).
Legacy endpoints retain their documented unresolved-request limitation.

For the CPU-only LM adapter, start with [examples/loop-lm.json](examples/loop-lm.json).
Its programme declares the task alphabet, disjoint training/evaluation strings,
model dimensions and fail-closed resource/licence limits:

```json
{
  "trainer": "lm",
  "task": "rotate",
  "alphabet": ["0", "1", "2", "3", "4"],
  "model": { "d_model": 16, "ffn": 32, "layers": 1, "rank": 4 },
  "limits": {
    "max_parameters": 4096, "max_checkpoint_bytes": 65536,
    "max_steps": 256, "max_wall_seconds": 60,
    "model_license": "MIT", "dataset_license": "MIT"
  }
}
```

This fragment highlights the model contract; use the full example for the
required datasets, optimizer settings, seed and loop bounds. Create an approval
Decision whose JSON body declares `{"permitted_promotions":4}`, then run:

```sh
pm rl loop run lm-demo --file node_modules/pm-rl/examples/loop-lm.json --approval lm-approval --json
```

The example has 2,912 total parameters (352 trainable), persists canonical
adapter artifacts below the selected tracker, and uses the promoted adapter
for successor collection. The declared optimizer limit includes pretraining;
the wall allowance applies to each CPU phase. [The adapter contract](docs/lm-adapter.md)
explains refusal codes, the sampled reward gate and the small measured accuracy gain.

Controller leases bind hostname, PID and process birth time. A dead same-host
identity recovers automatically when the probed birth time differs. Linux uses
boot time plus process-start ticks; Windows uses the OS process start timestamp.
macOS/BSD and other Unix probes have one-second precision: a PID reused within
that second may be indistinguishable and remain blocked. Verify that the original
controller has stopped and wait for the unrelated process to exit, then retry
resume; do not kill an unrelated process solely to clear a lease.
Different-host,
legacy or unreadable identities refuse with a tracker-relative lock path and the
exact recovery command. After checking that the previous controller has stopped,
use `pm rl loop resume <id> --approval <decision> --force-takeover` to recover an
ambiguous lease. The seed's PM history records the operator and previous holder,
with machine identities represented by digests. A matching live identity still
blocks, including indistinguishable same-second PID reuse. A live local PID with
unavailable birth-time probing or missing recorded identity also blocks forced
takeover. Restore OS probing and stop or exclude the holder before retrying;
`--force-takeover` cannot bypass `loop_identity_unavailable` when this controller
cannot determine its own birth time. Elapsed time never authorizes takeover.
Symlink aliases of one tracker
share the same launch-authority identity.

None of the four failures below is a training problem. Each one is a provenance problem — which is
to say a context problem — and each becomes answerable from the graph pm stores and merges, **once
the graph carries the right edges**. Reachability is not free: a parent edge from a generation to
its predecessor does not connect an environment revision to the generations that used it. So the
programme's foundation is an explicit graph contract — content-addressed identities for every
artifact a verdict depends on, and declared edges from each generation to its parent, its collection
runs, and the exact environment and reward-spec versions those runs used.

| what quietly breaks | why the score still rises | what pm-rl does about it |
| --- | --- | --- |
| The generating policy is not recorded | Trajectories are indistinguishable, so a regression cannot be attributed to the generation that caused it | A **Generation** names its base checkpoint, its collecting policy and its collection runs, and its parent edge points at the generation that produced its training data ([`pm-rl-81oc`](.agents/pm/features/pm-rl-81oc.toon)) |
| The held-out set becomes training data | The evaluation number improves while capability does not | Promotion is **refused**, not warned about, when the evaluation set is reachable from the candidate's training data, and the refusal names the connecting path ([`pm-rl-gyrj`](.agents/pm/decisions/pm-rl-gyrj.toon)) |
| The proxy and the real objective drift apart | The loop keeps improving *the number being optimized* | Both scores are attributed to the same standard — objective id, version and evaluation context — each objective declares a direction, and the **direction-aware** gap plus its trend along one selected ancestry is the reward-hacking signal ([`pm-rl-zav1`](.agents/pm/features/pm-rl-zav1.toon)) |
| The loop has no stopping point | Nothing distinguishes generation four from generation forty | Advancing past an **approved promotion budget** is refused, and the refusal names the approval item to extend — a tracked decision, never an environment variable ([`pm-rl-qix7`](.agents/pm/features/pm-rl-qix7.toon)) |

Two consequences fall out of modelling it this way rather than bolting on a dashboard. An
environment or reward-spec edit invalidates every downstream generation *transitively*, by reverse
traversal of the environment and reward-spec edges the graph contract requires. And
[`pm rl lineage`](.agents/pm/features/pm-rl-32a9.toon) renders one ancestry from the seed to
a named head with each hop's promotion evidence **and** its invalidation state — the column that
actually decides what to train next. A generation can have more than one promoted successor, so
gap trends are computed within a single ancestry and never across branches. Both selections are
supported: `pm rl lineage <id>` renders the one ancestry ending at that head, and `pm rl lineage`
with no id enumerates every head and renders each ancestry separately.

The first environment this targets is deliberately unglamorous: [the fleet's own mandatory
gates](.agents/pm/features/pm-rl-0cqg.toon). An agent proposes a diff to a pm package, and the
package's exact coverage thresholds, docstring coverage, acceptance scripts and review rounds
decide whether it passed. Those gates make an unusually good reward because they were built to be
uncheatable for an entirely different reason. Because the action is a diff rather than the base
commit, an episode records a content-addressed identity for the **candidate tree** itself, and
replay resolves that exact artifact before running the gates. The sim-to-real gap is then reported
over the **paired cohort** — candidates linked to a real pull request on both sides — with the
denominator stated; candidates present on only one side are reported separately as coverage rather
than folded into a rate.

`pm rl loop run` trains the bounded contextual-bandit policy, persists real checkpoint
updates and uses each promoted successor for the next collection batch. Its resource
bounds and provenance refusals apply to every generation. Durable continuation and calibration-head updates are implemented. The local process bandit adapter and atomic resource reservations are implemented. GPU scheduling remains under [`pm-rl-apvf`](.agents/pm/epics/pm-rl-apvf.toon), extending the programme specified
under [`pm-rl-yi7j`](.agents/pm/epics/pm-rl-yi7j.toon).

## Durable external process training

| Programme selection | Execution | Training input |
| --- | --- | --- |
| `trainer: "bandit"` | In-process numerical policy | Synthetic on-policy samples |
| `trainer: "systemone"` | Calibration head over a frozen decision model | Explicitly selected labelled items |
| `trainer: "lm"` | Bounded CPU LoRA update | Programme-declared sequences |
| Bandit with `adapter.kind: "process-bandit"` | Packaged local child process | Collected training batch |
| LM with `adapter.kind: "compose-lm"`, immutable `image`, `memory_bytes` and `cpus` | Networkless non-root Compose fit with kernel memory/CPU ceilings | Frozen weights, source tensors and collected rewards; held-out examples stay in the controller ([evidence](docs/lm-adapter.md#external-compose-trainer-2026-10-16)) |
| Bandit with `adapter.kind: "compose-bandit"` and immutable `adapter.image` | Isolated Docker Compose trainer | Same batch and receipt contract; only job staging is mounted |


Select `adapter: {"kind":"process-bandit","allowance":{"training_steps":1,"wall_ms":5000,"storage_bytes":65536,"compute_units":1000,"tokens":0}}`
in a bandit programme to run the real packaged TypeScript trainer as a child
process. The approved Decision must declare both `permitted_promotions` and an
aggregate `resource_budget` with those five resource dimensions. The controller
reserves atomically before launch, validates a staged checkpoint and completion
receipt, and settles resources once. Exit code zero alone cannot promote.

```sh
pm rl loop run process-demo --file node_modules/pm-rl/examples/loop-process.json --approval process-approval --json
pm rl loop status process-demo --json
pm rl loop resume process-demo --approval process-approval
```

Default output is compact; `--json` includes complete jobs, receipts and charges.
[The process contract and measured two-generation proof](docs/process-trainer.md)
include the approval example, NDJSON protocol, Compose configuration, crash recovery and cancellation
semantics. Checkpoints and failed-job evidence live in tracker-owned staging.

Prefix checkpoints now live in SHA-256 artifacts, with small staging references,
verified resume/replay, and reachability-based garbage collection. Hashing widths
through 64 retain the existing 4096-byte reservation. Widths above 64, up to 4096,
require an explicit larger storage approval; optimizer and promotion bounds are unchanged. See [checkpoint storage and measurements](docs/checkpoint-artifacts.md).
Checkpoint storage requires Linux with procfs descriptor access. On other platforms,
`pm rl improver run`, prefix `pm rl meta run` recipes and prefix process fits refuse with
`checkpoint_storage_unsupported` before they reserve a job, take a controller lease or write
a receipt. Existing checkpoint reads keep working.

For item-paired promotion against constant policies, use
`examples/loop-corpus-baseline.json`. Its bounded title-vector learner and
three-attempt public-corpus frontier are documented in
[the baseline evaluation](docs/baseline-frontier.md). The current real corpus
still favors the constant policy; all three candidates are refused.

For creation-time Issue routing, `examples/loop-intake-objective.json` selects
stochastic balanced accuracy, where every constant scores exactly 0.5. The
[intake objective report](docs/intake-objective.md) records the data diagnosis,
fixed keyword baseline, three real external fits, confidence intervals and
checkpoint digests. All three candidates lose to the heuristic; none promotes.

## Without git

Tracker environments, training on sealed datasets, evaluation, promotion,
checkpoint inspection/collection, resume and replay work in a plain-directory
tracker. Process execution requires the operating system's process identity tools.
The intake acceptance runner also reads creation histories, trains and replays
without Git; see its reproduction command in the intake report.
`pm rl corpus build` reads an explicitly selected tracker without Git and seals
a small title-length/closed-status task for the same durable controller:

```sh
pm rl corpus build --from-tracker source/.agents/pm \
  --file node_modules/pm-rl/examples/loop-corpus.json --output sealed.json
# Create an independent Decision allowing two promotions and the resource budget below.
pm rl loop run tracker-live --file sealed.json --approval corpus-approval --json
pm rl loop resume tracker-live --approval corpus-approval --json
```

For the shipped bounds, the approval's JSON is
`{"permitted_promotions":2,"resource_budget":{"training_steps":16,"wall_ms":10000,"storage_bytes":524288,"compute_units":2000,"tokens":0}}`.
The builder never modifies its source or overwrites an existing output. Input
groups stay in one partition; the seal is checked again on run and resume.
See [the corpus contract and measured result](docs/tracker-loop.md).

Building public-history datasets requires Git repositories and verified public
source commits. Release changelogs and GitHub provenance also require Git.

## Not in scope

- **Current execution boundary.** `run log` accepts NDJSON from an external trainer. Native
  bounded bandit and System One calibration-head training are implemented as `pm rl loop run`. Local process training is implemented with atomic reservations and validated staged receipts.
  GPU scheduling remains in [Recursive training execution](RECURSIVE_TRAINING.md).
- **No separate metric store.** The history stream *is* the store. Retained evidence necessarily
  grows with retained measurements. Each segment is capped at 48 KiB decoded and 65 KiB
  serialized. In the representative sustained integration workload—not as a universal
  compression ratio—10,000 events across 40 mutations occupy 99,526 history bytes for 736,650
  input bytes (13.51%).
- **No relationship to `pm eval`.** That core command measures pm's own search relevance
  (nDCG/MRR/precision/recall over a golden-query set). It shares a word and nothing else.

## Requirements

- Node.js ≥ 22.18, tested on 22 and 26
- `@unbrained/pm-cli` ≥ 2026.11.8. That release maps declared extension options to SDK keys
  for tracker selection and audited takeover ([pm-cli#1665](https://github.com/unbraind/pm-cli/issues/1665)).
- Works under `npm`/`npx` and `bun`/`bunx`
- No runtime dependencies beyond the Node standard library

## Development

```bash
npm ci
./node_modules/.bin/pm package install npm:pm-github@2026.10.4 --project
./node_modules/.bin/pm github import unbraind/pm-rl --state open --atomic --dry-run
./node_modules/.bin/pm github sync --repo unbraind/pm-rl --dry-run
npm run typecheck
npm run docstring       # hard 100% documented declarations
npm run coverage        # hard 100% statements / lines / branches / functions
npm run changelog:check
```

The tracked managed-extension manifest records `pm-github`, but its installed
code is ignored by Git. `npm ci` does not restore that project extension in a
fresh checkout, so install the pinned package before using `pm github`.
The import and sync commands above only preview changes. When you run them
manually, review issue bodies, provenance, and the proposed PM diff for private
data and duplicates before any import or push. The scheduled issue sync in
`.github/workflows/pm-github-sync.yml` instead runs the pinned pm-github
reusable workflow, whose automated privacy gate fails closed on suspicious
content; it then opens a pull request with the proposed tracker changes, and a
human reviews that pull request before it merges.

## License

MIT

## Real recursive training adapter

The package exports a small numerical foundation for the execution controller.
This example performs three real policy-gradient updates with disjoint synthetic
training and evaluation identities. Every accepted successor supplies the policy
used to collect the next generation's actions.

```typescript
import { runBanditProgramme } from "pm-rl";

const result = runBanditProgramme({
  training: [
    { id: "train-positive", feature: 1, rewards: [0, 1] },
    { id: "train-negative", feature: -1, rewards: [1, 0] },
  ],
  evaluation: [
    { id: "eval-positive", feature: 0.8, rewards: [0, 1] },
    { id: "eval-negative", feature: -0.8, rewards: [1, 0] },
  ],
  initialWeight: 0,
  seed: 42,
  generations: 3,
  samplesPerGeneration: 256,
  learningRate: 0.5,
  minimumImprovement: 0,
  maximumGap: 0.2,
  evaluationSamples: 40000,
  confidence: 0.95,
  minSamples: 10,
});
console.log(result.generations.map(({ source, candidate, evaluationScore, promoted }) => ({
  source: source.digest, weight: candidate.weight, evaluationScore, promoted,
})));
```

The API returns deterministic content-addressed checkpoint and collection receipts.
It stops at the first rejected candidate and retains the last accepted checkpoint.
It does not mutate a tracker, grant a budget, execute an LLM, or launch a hosted
job. Evaluation is an adaptive validation set; a separate final benchmark is
needed after repeated selection. See [the execution contract](RECURSIVE_TRAINING.md)
for the local process and Compose adapters; [the decision adapter](docs/durable-systemone-validation.md) documents the implemented frozen-model calibration trainer.

## Clock-independent evaluation lifecycle

For a new sequential design, set `"ordering":"causal/1"`, record its review with
`pm rl eval plan approve --file plan.json`, then register the Plan. Start each
collection with `pm rl run start ... --evaluation-candidate <candidate>` before
registering that candidate. Existing advance, resume and promotion paths verify
immutable causal birth witnesses instead of comparing wall clocks. The typed SDK
exports `approveEvaluationPlan` and `startRunCore` with `RunStartRequest`.
Candidate registration retries and preflight also verify the original checkpoint
envelope while accepting validated promotion bookkeeping.
Existing plans retain their original ordering and hashes; use a fresh candidate
to migrate. Fixed-sample behavior is unchanged.

The [migration and SDK contract](docs/evaluation-lifecycle.md) includes a real
public pm-rl tracker replay: 64 items, one repository correlation unit, clocks
moving backwards at every stage, unchanged source records, and a statistical
refusal rather than a promotion claim.

## Reviewed sequential evaluation boundaries

A reviewed sequential plan can stop collection early for sufficient benefit or
futility. Start with [the sequential example](examples/sequential-evaluation-plan.json).
Keep the existing plan format, population, objective, reward bounds and complete
member-to-unit mapping. Replace `stopping` with:

```json
{
  "kind": "sequential",
  "method": "hoeffding-alpha-spending/1",
  "observations": 100,
  "independent_units": 100,
  "unit_order": ["project-0", "project-1", "project-2"],
  "looks": [10, 25, 50, 100],
  "review": "rl-sequential-review"
}
```

The abbreviated `unit_order` above must contain **all** units exactly once in a
real plan. Looks are strictly increasing counts of complete independent units;
the final look equals `independent_units`. Freeze their order before outcomes
exist. At most 10,000 members and 64 looks are accepted. Arrays must be dense,
keys exact, rewards finite and inside the declared bounds. Sequential plans
are capped at 1 MiB; an additional worst-case checkpoint size check ensures
all declared observations fit the bounded tracker-record decoder. Existing `fixed`
plans and `evaluate` retain their single-look behavior. Online `shadow` plans
continue to use their existing fixed protocol; combining `shadow` with sequential
stopping is refused at the schema boundary.

Review the complete design first: `evaluationComparison(plan)` computes its
identity through the same strict SDK parser used by registration. Create a
Decision whose JSON body encodes `JSON.stringify({format:
"pm-rl/sequential-review/1", comparison: evaluationComparison(plan)})` and whose
canonical ID is `stopping.review`. This attributable review receipt attests to
the statistical design; it grants no policy promotion budget. Register the plan
before creating the candidate or **any** collection run. Plan, review, candidate,
incumbent and collection creation histories are checked through the SDK.
The review's creation must strictly precede plan creation, and the plan must
strictly precede every collection Run; all collection Runs must precede candidate
creation. This also
applies to correctly hashed plans created directly through the SDK.
Every cumulative look is bound to **all** collection Runs in the candidate's
sealed provenance and must follow those Runs and the candidate; later looks must
follow their predecessors. Collection Runs may be recorded in any order, but none
may be created after the candidate or any look. The resulting lifecycle is
review → Plan → all collection Runs → candidate → ordered looks → promotion. One validator checks SDK creation snapshots on reads, retries and promotion.
Legacy plans compare timestamps and timestamp-sorted creation events; causal
plans verify predecessor birth witnesses independently of those clocks. Pre-sealing a
correctly hashed checkpoint never makes it eligible for a later declaration.
Raw historical provenance hashes remain unchanged; subsequent reference comparisons
resolve SDK aliases to canonical item IDs for both fixed and sequential plans. Version-one controller names,
phase keys, approval inputs and completed receipt digests retain their original
spelling from certified SDK birth history. SDK-canonical identities coordinate
leases without renaming stored records. A valid terminal evaluation seal governs
recovery; earlier candidate cards remain history and cannot invalidate later
sealed Run evidence. Final evidence corruption still refuses with the record named.

Candidate registration validates its proposed Generation with the same decision
reader and lifecycle validator before allocating its item or history stream.
Invalid chronology leaves the candidate ID available for a corrected request.
New candidates also refuse previously sealed result, look or shadow evidence,
including deleted seals; the shared decision-slot schedule is fenced through
creation. Existing fixed-plan reads keep their persisted ordering contract.
Dependent shadow receipts, controller seeds, sweep encodings and resource
reservations are also checked before their first publication. Promotion checks
current capacity and evidence under the SDK workspace lease before its single
atomic item write. Deterministic refusals preserve authoritative tracker bytes;
SDK read indexes, usage observations and renewable locks remain derived state.

```bash
pm rl eval plan register --file examples/sequential-evaluation-plan.json --json
# Create the collection run and candidate after the plan is sealed.
# Each file includes every member in the first declared complete unit prefix.
pm rl eval plan advance rl-sequential-candidate --file look-10.json --json
pm rl eval plan resume rl-sequential-candidate --json
pm rl eval plan advance rl-sequential-candidate --file look-25.json
```

`advance` takes cumulative paired observations, never caller-supplied counts.
It seals exactly the next look. `resume` revalidates the saved chain without
adding observations. Retrying an identical old look returns the **latest**
checkpoint, preserving every accepted observation exactly once. Reordered rows,
JSON whitespace and CRLF are harmless; changed old outcomes, gaps, edits,
deletions and looks after a terminal stop refuse. Immutable checkpoint identities
bind the comparison, slot and previous checkpoint revision. Every retry reads
current target evidence; there is no replay of a frozen mutation journal.
SDK token-owned leases serialize package writers; native item locks protect
current provenance against ordinary SDK mutations. Advance holds the candidate
and Plan leases while discovering source identities, then reads its candidate,
rejection state, reviewed rule, complete checkpoint chain and verdict again under
the expanded source leases. Discovery values never decide a write. Retries also
lease their existing target checkpoint; the SDK owns a new target's atomic create.
A concurrent sealed rejection either wins before acquisition and prevents the
next look, or contends on the same candidate lease. Manual and recursive promotion,
including recovery of the close boundary, retain leases over every live evidence
revision through the terminal write. Changed evidence refuses with
`loop_write_conflict` before any new approval consumption. Foreign checkpoint records
are skipped with a reason and left intact. No Git repository or executable is
needed, and source trackers are never modified by evaluation.
An already-promoted manual retry revalidates the evaluation before repairing
publication; changed checkpoint or review evidence refuses that repair.

Both TOON and JSON reports stay independent of cohort size. `sequential` reports
`state` (`continue`, `sufficient`, `futile`, `exhausted`), `look`, `error_bound`
and normalized paired-improvement bounds `lower`/`upper` in `[-1, 1]`.
`continue` means collect **only** the next declared look; other states end this
plan. `sufficient` is the only state admissible to the existing promotion gate,
which still checks score bindings, contamination and explicit promotion approval.
Typed `eval_plan_invalid`, `eval_plan_evidence`, `eval_plan_stopping`,
`eval_plan_drift`, `eval_plan_missing`, `eval_plan_late` and `eval_plan_refused`
errors retain conflict exits and remedies. A foreign slot produces a typed
`status: skipped` result with a fresh-candidate remedy.

The statistical protocol uses [Hoeffding's bounded-variable inequality](https://doi.org/10.1080/01621459.1963.10500830).
Within-unit means count once, with equal unit weights. Normalize paired rewards
to `[0,1]`, so oriented unit differences lie in `[-1,1]`. With `K` frozen looks
and `alpha = 1 - confidence`, the simultaneous half-width at `n` units is
`sqrt(2 * log(2*K/alpha) / n)`: two-sided failure at one look is at most
`alpha/K`; a union bound controls any incorrect sufficient/futile boundary by
`alpha` across the entire plan. Compare the interval to the normalized
`effectThreshold` only after `minSamples`. Crossing the lower bound stops for
sufficiency, the upper bound for futility; otherwise the final look exhausts the
plan. Units must be independent and representative of the same target effect;
the receipt cannot establish those assumptions. A stopped empirical mean is
descriptive and can be biased; the simultaneous test controls decision error,
not an unbiased point estimate or error across multiple candidate plans.
One public repository remains one correlation unit in the real-data validation.

## Predeclared causal evaluation plans

Declare the target population, selection rule, member-to-correlation-unit mapping,
exact observation and independent-unit counts, objective, bounded reward scale,
criterion and fixed stopping rule **before creating a candidate or its collection
runs**. The plan also pins the incumbent generation's provenance hash. The
[example plan](examples/evaluation-plan.json) and [paired observations](examples/evaluation-observations.json)
form a powered synthetic positive control:

```bash
pm init rl --defaults
pm rl generation register rl-seed --base-checkpoint checkpoint
pm rl eval plan register --file examples/evaluation-plan.json
pm rl eval plan show rl-candidate --json
# Create the collection run and register rl-candidate with parent rl-seed.
pm rl eval plan evaluate rl-candidate --file examples/evaluation-observations.json --json
# Supply matching held-out scores to the existing generation promotion command.
pm rl generation promote rl-candidate --approval rl-approval --scores scores.json --evidence "Predeclared paired comparison"
```

Use full canonical generation IDs and the incumbent's `spec_hash` from registration
as `incumbent_version`. Copy and adjust the example for your tracker before declaring
it. TOON is the default; `--json` returns the same compact summary: comparison hash,
observation/unit counts, equal-unit means, statistical verdict and remedy. Cohorts
and raw observations remain in the Plan and result Decision, available through
complete item reads (`pm get <plan-id> --depth standard --output-limit unbounded
--output-budget unbounded`). Output size does not grow with cohort size. For promotion,
set the held-out score's `seed_set` to the registered comparison hash, `scale`
to the declared reward-bound width, and `value` to exactly equal the report's
`candidate_mean`. Copy that mean unrounded from the `--json` output, since TOON
may format numbers differently. All three fields are checked against the frozen
plan and sealed evidence; rounding the mean causes an `eval_plan_evidence` refusal.

Each member supplies one candidate and incumbent outcome. The evaluator first
averages within each declared correlation unit, then weights units equally and
uses the **number of units** in the existing Hoeffding promotion gate. A hundred
related items in one project cannot count as a hundred independent samples.
Rewards are centered on the declared lower bound and rescaled to `[0, 1]` before
averaging and computing confidence bounds; the effect threshold is divided by
the declared reward width. This keeps large common offsets and subnormal scales
from erasing uncertainty. Ties never promote. Reported `candidate_mean` and
`incumbent_mean` retain the declared reward units; the statistical `verdict`
bounds, epsilons, margin and reason use the normalized units.
Unknown members, duplicates, supplied aggregate counts, changed objective/scale,
missing observations, extra observations and undeclared adaptive stopping are refused. Up to
10,000 members are supported. This fixed-stop format allows one sealed paired
look per plan, including a statistical refusal; retrying identical evidence is
idempotent. Changing a population, grouping, stopping size, criterion or incumbent
provenance changes comparison identity and requires a fresh plan/candidate.
Plan reads, evaluation retries and promotions compare sealed fields against the
SDK's verified version-one history snapshot. Replacing observations or a plan
and recomputing its hash is refused with `eval_plan_drift`. Missing, corrupt or
compacted-away original history also refuses; unrelated annotations remain allowed.
Candidate provenance is checked against its creation snapshot, while legacy creation
order uses the original candidate and collection-run timestamps. Deleting a plan
and removing the candidate's pin cannot discard a reservation retained in history.
This relies on the SDK's append-only history: privileged rewriting of the original
history itself is outside this enforcement boundary.

### Prevent a regression in any downstream workflow

Set `"max_unit_regression": 0` on a fixed evaluation plan before registering it.
Use a workflow as the correlation unit and assign each benchmark observation to
its workflow in `members`. This lets an agent try a change to its PM workflow
while keeping a single failing downstream workflow visible at promotion time.

For each complete unit, the evaluator averages the paired candidate and
incumbent differences and signs the result so that improvement is positive.
Every unit must stay within the declared loss in original reward units.
Equality passes. The decision uses exact decimal arithmetic even when the
displayed mean rounds to the limit. The `unit_guard` report identifies the
worst unit (ties use the smallest unit label), that unit's displayed candidate
and incumbent means, its paired improvement, the limit and the number of
violations. The numeric improvement stays finite. If its rounding would hide
a breach or overflow, `exact_improvement` gives the signed fraction in reward
units. A breach produces `eval_unit_regression`, and the promotion refusal
includes the unit, both scores, the paired improvement, the bound and the remedy.

```
Evaluation plan refused (eval_unit_regression). Record rl-guarded-evaluation-plan.
Correlation unit workflow-1 regressed beyond its declared bound: candidate mean 0,
incumbent mean 1, bound 0, 1 unit(s) in breach. Paired improvement -1.
Seal the design and any required review before registering a new plan,
then create a fresh candidate and collection;
retain the exact declared cohort, provenance and reviewed stopping protocol.
```

If an explicit protected cohort also fails, its existing refusal takes
precedence and both diagnostics are available.

To use the guard, predeclare a plan for each candidate. The comparison digest
binds its unit assignments and regression limit. The promotion transaction
replays the evidence for any registered plan. All promotions require the
existing independent approval Decision, lineage and budget checks. Missing
observations refuse evaluation. Sequential plans refuse this option. The
fixed-plan limit remains 10,000 members. This empirical guard tests the
declared units. Individual losses can still average out *within* a unit.

**Measured example.** Seed 42 selected one regressing workflow among 32, with
two synthetic observations per workflow. The candidate scored 0.96875 overall
and the incumbent scored 0.03125. On `workflow-1`, the incumbent scored 1 and
the candidate scored 0. The same masking holds under `"direction":
"minimize"` with both scores mirrored.

| Fixed plan | Evaluation verdict | Plan tokens | Report tokens |
| --- | --- | ---: | ---: |
| Aggregate only | Promote | 1,053 | 216 |
| One protected cohort per workflow (32 cohorts) | Refuse | 2,084 | 1,462 |
| `max_unit_regression: 0` | Refuse, 1 violation | 1,061 | 329 |

The two equivalent protections differ by 2,156 tokens (60.8%). The compact
refusal message itself is 92 tokens (430 bytes), against 2,215 tokens for
reading the sealed plan plus all 64 raw observations to find the masked loss
by hand (95.85% saved).
Counts use the pinned `js-tiktoken` `o200k_base` tokenizer on each complete,
minified JSON plan and SDK report. These are serialized context sizes. The
replay makes zero inference calls, and the three guard refusals leave the
single approved promotion allowance for the one passing candidate.

Reproduce the whole measurement with one command:
`node test/unit-guard-measure.ts`. It builds and packs this package,
installs that exact archive into a fresh non-git scratch tracker, replays the
seeded study through the SDK (`registerEvaluationPlan`,
`recordPlanEvaluation`, `enforceEvaluationPlan`) and through the real
`pm rl eval plan register/evaluate` and `pm rl generation promote` commands
(JSON and TOON), then prints the masking evidence and every token count as
one JSON object. The raw three-plan comparison also stays available with
`node test/fixtures/unit-guard-study.ts`. To use the guard in the CLI, add the field to the JSON supplied to
`pm rl eval plan register --file plan.json`, collect the predeclared
observations, then run `pm rl eval plan evaluate <candidate> --file observations.json`.
The normal `pm rl generation promote` command enforces the recorded verdict.
Supply a held-out score bound to the plan comparison and exact measured mean.
Built-in trainers emit their own seed-set and score receipts. The in-process
bandit can also require a fixed downstream panel automatically with
`downstream_panel` in its loop configuration. See the complete
[workflow-panel example](examples/loop-bandit-panel.json) and the
[loop panel contract](RECURSIVE_TRAINING.md#fixed-downstream-workflow-panel).
The loop checks the panel only after its primary held-out gate passes. It
requires every declared workflow's paired mean to stay within the bound and
keeps the existing promotion approval. The panel covers the cases you declare
and repeated exposure to its verdict can bias a long-running loop.

### Protected task cohorts

Add `protected_cohorts` to the plan **before registration** to require minimum
evidence and empirical nonregression for selected task slices. For example:

```json
"protected_cohorts": [
  { "id": "critical-tasks", "members": ["item-0", "item-1"],
    "min_units": 2, "max_regression": 0.05 }
]
```

Use the [complete example](examples/evaluation-plan-protected.json) with
`pm rl eval plan register --file plan.json`, then collect the declared evidence
and run `pm rl eval plan evaluate rl-candidate --file observations.json --json`.
The typed SDK exports `ProtectedCohort`, `CohortReport`, `CohortRefusal` and the
existing `registerEvaluationPlan`, `evaluatePlan`, `recordPlanEvaluation` and
`enforceEvaluationPlan` functions from `pm-rl`.

Membership, minimum independent-unit counts and inclusive regression limits are
part of the sealed comparison hash. Changing them requires a fresh plan and
candidate. Within each protected slice, outcomes are averaged within the original
correlation units and those units receive equal weight. Repeated observations in
one unit cannot satisfy `min_units`. Cohorts may overlap; every selected cohort
must pass. Up to 32 cohorts of at most 10,000 declared members are supported;
cohort identifiers are at most 128 characters. These cardinalities also share a
**16 MiB UTF-8 budget for the complete stored reservation**, including its wrapper
and JSON escaping; their Cartesian product is not guaranteed to fit. Both pure
SDK validation and registration refuse `json_record_limit` before persistence.
Reduce membership or encoded label bytes and declare a fresh plan/candidate.
The sealed observation envelope has the same byte budget, checked by preview and
recording alike. See [the producer/reader bounds audit](docs/json-record-bounds.md).
Minimums are integers from 1 to
10,000; limits are finite numbers from zero to the reward-bound width.

`max_regression` uses the original reward units and the plan's optimization
direction. Equality passes: the signed empirical improvement must be at least
`-max_regression`. Decisions use exact rational means of the canonical decimal
JSON scores and counts. Display values remain floating point. This is an empirical
guard with an explicitly declared evidence floor; it adds no per-cohort confidence
claim or assumption that the declared units are truly independent.

TOON and JSON reports add bounded `cohorts` summaries and `aggregate_verdict`.
The final `verdict` refuses on `eval_cohort_samples` or `eval_cohort_regression`
even when the aggregate verdict promotes. Each cohort summary gives observation
and unit counts, its minimum, signed improvement, limit and refusal code. A
refusal includes a remedy to declare a fresh candidate and plan. Raw rows and
membership remain in SDK-readable records, so output grows with the bounded
number of protected cohorts rather than task count.

The existing generation promotion transaction rechecks these sealed results
alongside its independent provenance, leakage, shadow-consent and budget checks.
Passing a cohort never waives another check. Plans without `protected_cohorts`
retain their previous serialization, comparison identity and statistical gate.
Registration and evidence writers share a fenced SDK lease, re-read current
records on retries and use native immutable creates; unrelated annotations and
relationships are preserved. These commands work in plain-directory trackers
without Git. See the [public tracker replay](docs/worst-cohort-evidence.json) for
measured descriptive validation.

`rl generation register` pins an existing plan in generation provenance. Both
manual and controller promotions re-read the plan and sealed outcomes inside the
existing promotion transaction; missing plans, comparison drift, changed parents,
late predeclarations, mismatched held-out scores and refused bounds stop promotion
with stable `eval_plan_*` codes and a remedy. The original contamination and
approval-budget checks still apply. Existing unplanned workflows retain their
legacy behavior and carry no predeclared causal-evaluation claim. A reserved
candidate remains gated even if its caller omits plan flags; a generation pin
also makes a deleted plan a refusal.

The typed SDK exports `EvaluationPlan`, `EvaluationObservation`,
`EvaluationPlanReport`, `EvaluationPlanRefusal`, `parseEvaluationPlan`,
`evaluationComparison`, `registerEvaluationPlan`, `readEvaluationPlan`,
`evaluatePlan`, `recordPlanEvaluation` and `enforceEvaluationPlan`. Tracker methods
accept a real `PmClient`; `evaluatePlan` is pure. Plans and results use core Plan
and Decision records; this does not replace pm-jev's decision-model calibration
or the separate powered-corpus dataset work.

For new plans, set `"mean_method": "raw-float64/1"` to report
`candidate_mean` and `incumbent_mean` in original reward units. The method
averages the raw binary64 observations within each unit, weights the units
equally, and rounds each final mean once to binary64. Use the reported
`candidate_mean` as the held-out score. The declared method enters the
comparison hash, including the hash reviewed before sequential registration.
Plans that omit it replay their original mean formula and continue to verify
their sealed scores and shadow reports. Fixed promotion bounds and sequential
stopping bounds still use the existing normalized statistics.

Independence between declared units, truthful cohort membership, outcome
measurement and appropriate target-population selection remain experiment-design
assumptions. Paired policy replay alone does not establish a randomized causal
effect in a deployed population. The gate enforces the declared design and a
conservative bound; it cannot detect semantic correlations hidden from the plan
or prevent external peeking. Repeated experiments require their own selection or
multiplicity analysis. [Public tracker validation](docs/evaluation-plan-evidence.json)
records aggregate replay measurements and the unchanged read-only source digest.
The acceptance runner takes a read-only public tracker copy, an output report,
the public source commit and a packed package archive:
`node test/evaluation-plan.acceptance.ts <tracker-copy> <report.json> <commit> <package.tgz>`.
It installs the archive into a plain scratch tracker and runs the real JSON/TOON
CLI with Git absent from `PATH`. Run all three packed public replays with
`bash test/public-evaluation-acceptance.sh`, the same command used by the Node 26
CI release checks. It archives a pinned public commit and checks that the source
tracker remains read-only and byte-identical through the replays.

## Without git

Tracker-based environments, runs, evaluations, predeclared plans, shadow
observation/comparison, generation promotion and lineage work in plain directories without Git. Public-history
dataset/improver builders and Git-tree episode replay need Git provenance. Plan
registration, evaluation and promotion are tested with Git absent from `PATH` and
an explicit discovery ceiling.
Training-slice measurement, report replay and proposal feedback also work without Git.

## Shadow policy deployment

Observe a candidate beside the active policy on explicitly consented, minimized inputs with `pm rl shadow register`, `observe` and `compare`, or the typed SDK equivalents. Candidate lookup failures preserve the active decision; both arms consume the reserved budget. The comparison receipt feeds the existing predeclared evaluation and generation promotion gate, so online switching requires validated outcomes and the existing approval. No candidate receives mutation or tool authority.

See [the consent, budget and promotion contract](docs/shadow-policy.md) and [registration example](examples/shadow-policy.json). Policies currently use bounded declarative lookup tables. Registration, reload and promotion share cohort/budget validation; live and loaded receipts share action, reward and disagreement validation. Typed refusals identify the receipt and invalid field.

## Portable policy explanation cards

Export a minimized explanation before moving a learned policy to another agent or backend:

```sh
pm rl policy-card export rl-programme-g1 --json
pm rl policy-card export rl-programme-g1
pm rl policy-card replay --file card.json --json
pm rl policy-card adopt --file card.json --json
```

Save the JSON result's unwrapped `details` as `card.json`. Cards contain scope and policy digests, allowed explanation actions, numeric limits, regression diagnostics and exact replayable evidence references. They omit training examples, policy parameters and credentials. Adoption checks the complete ancestry to the root, including every retained card and its evidence. Policy identity binds content-addressed artifacts plus configuration; unfitted proposals use a separate proposal digest. Transient read errors remain retryable and leave the programme resumable. Missing provenance blocks adoption checks; a card grants no execution authority. Recursive candidates, proposals and promotion outcomes retain cards automatically, so later improvers can inspect earlier wins and losses. These commands work without Git. See the [SDK, format, refusals and public-copy evidence](docs/policy-cards.md).

### Complete decision evidence

Generation cards embed the exact SDK input graph returned by the
promotion evaluator: reviewed Plan, review Decision, every look, cohort data,
collection Runs and generation provenance. Completed-step cards embed the frozen
manifest from their execution receipt. Promotion and completed-step receipts
seal their inputs. Promotion evidence validates current records; completed steps
and their cards replay the immutable SDK-history snapshots consumed at execution,
remaining valid after later promotions. Damaged snapshots and removed/rehashed
dependencies refuse with the offending record in `context.item_id` and its
snapshot coordinate in the error remedy. Sequential command output
adds a compact `evidence_digest`; `readEvaluationDecision` exposes the full graph.
Legacy cards and fixed report identities remain readable. See the
[SDK example, graph contract and regression evidence](docs/decision-evidence.md).

Cards keep their 4096-byte limit and complete citations. When an inline manifest
would exceed that limit, a typed `pm-rl/evaluation-evidence-ref/1` hash link binds
the full manifest resolved from the cited receipt or shared decision reader.
Replay verifies the same inputs and refuses omitted citations or altered roots.

### Identifier and state-path boundaries

Version-1 readers preserve the published label language and comparison hashes.
Cohort members such as `case 1`, units such as `session:1`, descriptive contexts,
checkpoint/policy labels and stored reference padding remain readable and
evaluable. These labels are data, not filesystem components. Parsers default to
`"read"`; pass the typed `ValidationMode` value `"write"` to validate a new
declaration. Registration applies that policy only after confirming that a new
record is needed, so a retry of an existing legacy declaration remains valid.
New item definitions retain their 200-byte limit; existing SDK references and
native leaves use the SDK's filename contract within the 255-byte component
limit. SDK canonicalization remains authoritative. New promotion journal names
hash the canonical target ID and include a fresh nonce, avoiding long filenames.
An unsupported legacy value refuses only the requested SDK/filesystem operation,
with a typed code, the value and a remedy; its record remains readable/exportable.
See the [published-writer fixture and compatibility proof](test/fixtures/README-compatibility.md).

SDK and CLI references pass shared operation validation before SDK use.
New identifiers pass the strict `identifier` schema. Native item aliases are
resolved by the SDK, including configured prefixes;
creation retains the SDK's alphabet and item-id rules. Package identifiers use
Unicode letters/numbers/combining marks, dots, underscores and hyphens, bounded to
200 UTF-8 bytes. A leading `#` is an SDK item-reference alias. `.`, `..`, empty or
padded values, whitespace, separators, NUL, percent encoding and drive/absolute
paths refuse on new declarations and state components; they are never silently
sanitized. Existing SDK reference aliases use the SDK normalizer. Human prose,
explicit input/output directory roots retain their separate contracts. Score
contexts also admit exact `sha256:` plus 64 lowercase hex digits (optionally
SDK-prefixed); this schema variant never admits a digest as a path component or
native item identifier. New checkpoint/policy labels use the single-token
pattern and 200-byte bound, with an optional literal `sha256:` prefix; they refuse
padding and traversal before storage. Legacy labels retain their read language.
Checkpoint filenames require an exact unprefixed
`sha256:` digest with 64 lowercase hex digits before extracting its filename.
File components use the same schema with a 255-byte filename limit.
Unicode package lease/component names work; native item creation remains subject
to the SDK's own rules.

`statePath` constructs package-owned checkpoints, artifact and ledger files,
trainer staging, datasets and temporary filenames, and preflights SDK lock and
cleanup-gate paths under an
explicit nonempty NUL-free root of at most 4096 UTF-8 bytes. It resolves the
result, checks confinement, and rejects a symlinked root, any symlinked
directory between the root and the leaf, and symlinked leaves (including
dangling links). Links above the explicit root are permitted. Git metadata discovery
and explicit filesystem locations establish roots; they are never identifier
components. pm-rl's own reads and writes use these confined state boundaries;
delayed effects and cleanup recheck their paths. The SDK lock checks tested
with **2026.11.2** ([pm-cli#1647](https://github.com/unbraind/pm-cli/issues/1647)) confine lock
acquisition at its directory validation boundaries: a pre-existing symlinked
`locks` directory refuses with `lock_path_unsafe` and leaves no outside lock.
pm-rl maps that SDK refusal to `rl_state_path_invalid` with exit code **2**.
The original substitution at SDK `mkdir` also refuses without leaving a lock.
A later directory replacement at the exclusive lock-file open is detected,
but SDK 2026.11.2 leaves the empty lock file it created outside the tracker
([pm-cli#1652](https://github.com/unbraind/pm-cli/issues/1652)). The file holds
no lock contents. This is not an atomic no-outside-write guarantee; the broader
[pm-rl-confined-sdk-locks](.agents/pm/tasks/pm-rl-confined-sdk-locks.toon)
acceptance remains open. The native regressions and this limit are pinned in
`test/sdk-lock-confinement.test.ts`.
State refusals have
codes `rl_identifier_invalid` or `rl_state_path_invalid` and a `required` remedy:
use the documented identifier or restore ordinary state directories. Shorten
identifiers further when their derived item/filename would exceed these bounds.

After strict validation, identifier-derived keys use the SDK's canonical identity.
`canonicalIdentifier` delegates case and shorthand resolution to
`normalizeRawItemId`; native references use `normalizeItemId` with the configured
prefix. Logical programme names retain their prefix-free namespace after SDK
resolution, so `Race`, `race`, `#RACE` and the configured prefixed spelling share
controller leases, reservations, receipts and input digests. Literal filenames
and content-addressed bytes retain their own domains. Whitespace still refuses
before resolution. Unicode equivalence follows the installed SDK; this package
does not add its own NFC/NFD folding.
Original stored provenance seals are verified before canonical semantic
projection. Cohort member and correlation-unit labels are case-sensitive opaque
data, bounded by the same 200-byte single-token pattern; they are never SDK item
or filesystem keys. This preserves distinct frozen units such as `Unit` and
`unit`, including in existing fixed-sample plans.

SDK callers preparing a review can use `await resolveEvaluationPlan(client, input)`
before `evaluationComparison(plan)`. This resolves candidate, incumbent and review
references before computing the comparison hash that the Decision must review.
Registration and read/resume use those same canonical references.

Every package event, stream, timer and signal handler uses `controllerCallback`.
Its entire body, including path construction, is guarded; rejected promises are
observed. Trainer failures stop the owned child, await its close, conservatively
settle the reservation once and persist a terminal job before releasing its fence.
Thrown values such as `null` and `undefined` remain failures even after a
successful child close; they cannot materialize an eligible policy.
Heartbeat failures retain a terminal audit and release owned claims; cleanup
still revalidates ownership and waits for all pending heartbeats before releasing
the lease. Typed `process_callback_failed` errors include a recovery remedy.
Ordinary unsuccessful trainer exits retain the `trainer_failure` outcome and
existing bounded retry policy, with a typed error and diagnostics remedy.
Native stop failures use six bounded attempts with backoff, followed by exact
birth-identity recovery when available. Failed attempts do not latch cleanup.
If the owned child still cannot be stopped, `process_stop_failed` conservatively
settles the reservation and releases leases. Published runner identities remain
available for recovery. If `runner.json` was not published, the owning controller
retains the original `ChildProcess` handle and stays alive. SDK integrations retry
`stopRetainedTrainer(error)` from `dist/process.js` with the original failure in
that same controller before exiting; copied PID diagnostics confer no stop authority. Verify the exact
runner is gone before beginning a fresh programme. The terminal record does not
claim that an unkillable child was reaped.

Evaluation dependencies are validated before acquiring even the outer lease and
use SDK-normalized item identities for their native locks. Lock release delegates
to the SDK's token check inside its cleanup lease; a successor's lock is retained.
Recovery expires only the observed open inode/token and delegates stale removal
to that native protocol. Those token checks protect ownership, not SDK pathname
confinement: acquisition remains dependent on pm-cli#1647 as documented above.
A symlinked state tree must be repaired before retrying.
The seeded security property exercises 500 sequences on a standalone tracker,
with external tree-hash tripwires, the reported expired review-lock traversal,
valid prefixes and Unicode component names, invalid identifier forms, symlinked
roots/directories/leaves/cleanup gates, and a peer replacing a lease.

Every workflow job granted write permissions, including CodeQL, Dependabot and
reusable workflow calls, requires the exact repository `unbraind/pm-rl`.

## Measured training-slice influence

Run `pm rl influence run --file examples/training-influence.json` for explicitly budgeted omission/reweighting fits with exact seeded checkpoints. `pm rl influence show <report> --json` returns a compact packet of per-evaluation associations, explicit omissions and no ranking. `pm rl influence propose <report> --file next-programme.json --output evidenced-programme.json` carries certified measured evidence into the next recursive proposal; normal evaluation and promotion gates still apply. See the [SDK, bounds, remedies and concurrency contract](docs/training-influence.md).

## Bounded proposal programs

`pm rl proposer validate --file examples/proposer-program.json` validates a sealed
proposal algorithm before effects. Run the bounded evolution in an explicitly initialized scratch tracker:

```sh
pm --pm-path <scratch-tracker> rl proposer run <id> --file <config.json> \
  --dataset <sealed-improver-data> --approval <decision>
```

This evolves exact-count scoring expressions, feature construction and curricula in isolated processes.
Equal optimizer/inference budgets, predeclared inner/outer gates and protected
cohorts govern promotion; a failed final audit restores the prior program while
retaining evidence. TOON and JSON output contains compact decisions and identities.
See [the SDK, grammar, limits and example](docs/proposer-programs.md).

Without git: validation, execution and replay work in plain trackers with sealed
datasets. Only the existing public-history dataset builder requires committed Git
provenance. No git executable is required by the proposer path.

## Power-qualified proposer transfer

Promotion of a proposer requires a passed tracker-transfer evaluation.
A new `rl proposer run` requires a prospective transfer declaration; an underpowered
run may complete while retaining the prior proposer.
If the declared minimum cannot fit the 10,000-task meta or audit compartment cap,
execution refuses with `transfer_underpowered` before reservations or fits and
reports the required corpus size. Configuration validation and historical replay
continue to accept that declaration.
Operators declare the transfer MDE (`effect`), family `alpha` and desired
per-task `power` in the configuration before scoring. A native evaluation plan
seals those choices and the generation-derived number of looks. The original
study used effect 0.10, margin 0.01, alpha 0.05 and power 0.80. Paired differences use equal-weight
tracker means; Bonferroni covers both tasks and all planned generations plus the
final audit. Each adaptive generation receives fresh meta trackers. The existing
inner, outer, protected-cohort and resource gates remain necessary.

```sh
scratch=$(mktemp -d)
# Initialize/install pm-rl and record the resource approval in this scratch tracker.
pm --pm-path "$scratch/.agents/pm" rl proposer run transfer-study --file examples/proposer-program.json \
  --dataset sealed-public-corpus --approval resource-decision --json
pm --pm-path "$scratch/.agents/pm" rl proposer transfer replay EVALUATION_SHA256 --json
```

Live runs write their native records into an explicit scratch tracker, outside
the package checkout. The [real diagnostic receipt](docs/proposer-transfer-receipt.json)
rebuilds those records from pinned public sources; see the
[replay command](docs/proposer-transfer.md#real-public-diagnostic).
Replay within the scratch tracker needs only native PM Decisions: a small root pins ordered, bounded
content-addressed shards for the manifest and projected chronological tasks;
exact split digests, a prospective plan, paired observations and the evaluation are stored
through SDK fields and append-only history. It requires neither dataset files
nor source checkouts. `affected_version` is the content address and `component`
is `proposer-transfer`. Creation-time words remain numeric hashes; raw source
comments, titles, authors and paths are excluded.

The public acceptance froze 31 public MIT source pins, yielding 19 development,
16 meta and 11 audit tasks. Its conservative power calculation requires **3,062
independent trackers per task at each look** for two looks (one generation plus audit).
The historical library-default two-generation configuration declares three looks and requires **3,218 independent trackers per task at each look**.
The shipped JSON example instead predeclares effect 0.50: three looks require 109 trackers per task at each look, 436 meta tasks and 218 audit tasks, within the cap. Alpha and power are unchanged.
See the [look-count table](docs/proposer-transfer.md#choosing-and-sealing-a-prospective-design). Both sizes are far beyond this fleet. A resource-bounded diagnostic
uses three trackers with both tasks per compartment, selected by repository hash
and seed before scores, without changing any gate. Meta: pm-context, pm-ops,
pm-graph. Audit: pm-linear, pm-vcs, pm-starter. Development: pm-beads,
pm-gantt-chart, pm-csv. The native result item records the real measurements.
This is an underpowered diagnostic, **not a powered demonstration of no transfer**.
See [the statistical design and evidence](docs/proposer-transfer.md).

The completed diagnostic ran one generation in 576.235 seconds: 30 fits, 1,920
optimizer updates, zero inference tokens, zero promotions. Both tasks had paired
effect 0.00 with simultaneous CI [-1.00, 1.00] on meta and audit, with three
trackers per task and a prospective power lower bound of 0.00. The decision was
`transfer_underpowered`; the original proposer remained retained. The audit
therefore compares the retained baseline with itself. These data establish
neither improvement nor absence of transfer.
GitHub issue sync uses `changelog:automation` to run the same full generation
policy that the package changelog check verifies. Reusable workflow defaults
therefore cannot add a different pending-release policy to this caller.
