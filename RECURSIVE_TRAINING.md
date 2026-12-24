# Recursive training execution

Status: the persisted bounded loop is implemented as `pm rl loop run` ([`pm-rl-hjg1`](.agents/pm/features/pm-rl-hjg1.toon)): one command executes collect → train → evaluate → compare against the promoted baseline → promote or reject over the built-in deterministic contextual bandit, records every generation as real tracker items (a collection Run with per-sample metric notes, a Generation item with the derived configuration and full provenance, refusal reasons as item history), promotes only through the existing transactional contamination- and budget-checked gate, derives the next generation's learning rate and evaluation episode count deterministically from the previous evaluation results, and terminates on its own hard bounds — generation limit, total sample budget, unchanged checkpoint, training-to-evaluation gap above `maximum_gap`, statistical gate refusal, or an exhausted approved promotion budget. Durable continuation is implemented in [pm-rl-od32](.agents/pm/features/pm-rl-od32.toon): SDK controller leases, shared worktree launch authority, persisted replay, status/resume commands and signal recovery. [pm-rl-qhz2](.agents/pm/features/pm-rl-qhz2.toon) adds real per-question temperature/bias gradient updates over a frozen System One model; [pm-rl-ip21](.agents/pm/features/pm-rl-ip21.toon) records CPU-only live tev1 generations with retained canonical checkpoints, per-query PM receipts and a 15-minute whole-run deadline. See [the measured adapter contract](docs/durable-systemone-validation.md). [pm-rl-upe0](.agents/pm/features/pm-rl-upe0.toon) adds a real bounded TypeScript causal LM with frozen copy-pretrained weights, REINFORCE LoRA updates, canonical disk checkpoints and verified successor collection. [LM validation](docs/lm-adapter.md) records three real CLI generations and held-out improvement; criterion 2 is met for this CPU adapter. Opted-in remote endpoint receipts recover the HTTP-to-PM commit window in [pm-rl-9nlg](.agents/pm/issues/pm-rl-9nlg.toon). [pm-rl-shgm](.agents/pm/features/pm-rl-shgm.toon) implements the durable local process bandit adapter, staged crash-safe completion receipts and atomic approved resource reservations. [Process validation](docs/process-trainer.md) records two external generations. [pm-rl-mjo5](.agents/pm/tasks/pm-rl-mjo5.toon) adds Docker Compose execution of the same process contract, with real container death, cancellation, contention and two-generation successor drills.

## Fixed downstream workflow panel

The [complete bandit configuration](examples/loop-bandit-panel.json) declares
two fixed cases for two workflows. With the package installed, run it against
an approval Decision whose body contains a fenced `json` block with
`{"permitted_promotions":2}`.

```sh
pm rl loop run workflow-demo --file node_modules/pm-rl/examples/loop-bandit-panel.json --approval workflow-approval --json
pm rl loop resume workflow-demo --approval workflow-approval --json
```

Give each case a unique `id`, a workflow `unit`, and the usual bandit feature
and action rewards. Vector policies also require matching `features`. The
loop rejects any case that shares an identity or feature-and-reward content
with collection or primary held-out data. Set `samples` to the exact number
of cases and give an explicit `max_unit_regression` in reward units. A bound
of zero permits equality for every workflow.

Before collection, the loop declares a fixed comparison against the current
incumbent. After a primary pass it computes one pair of expected rewards per
case and rounds each reward once to 12 decimal places. The existing exact
per-workflow guard checks that no workflow mean loses
more than the bound. The primary held-out gate still decides whether the
candidate has sufficient evidence of improvement. The downstream verdict
does not feed the next generation's configuration.

Each assessed pair counts once against `budget` and `samples_consumed`, even
when the panel refuses. Here each complete generation uses 256 collection
samples plus two pairs. The approval Decision accounts for each successful
promotion once. A primary refusal uses zero panel pairs. Insufficient
remaining budget stops with `downstream_panel_refused` and
`downstream_panel.code: "loop_panel_budget"`. A workflow loss beyond the
bound records `eval_unit_regression`. The primary score and seed-set digest
remain in the Generation. The durable panel phase separately records the
design digest, generation-specific comparison digest and candidate mean.
Promotion rebuilds the exact design from the certified loop seed and replays
the primary score. Its decision evidence cites the training, primary evaluation
and downstream phase receipts. Decision reads, policy cards and recovery
refuse a missing or changed receipt with `loop_panel_drift`. Status and resume
charge an unfinished panel's published result only after the loop starts that
phase and verifies the exact replayed observations within budget.

This panel measures only the declared workflows. Losses can average out
within a workflow. Reusing the same panel across generations can expose its
verdict to adaptive selection. Use fresh independent cases for a separate
confirmation of transfer. Process, LM and System One trainers refuse
`downstream_panel` with `loop_panel_unsupported_trainer`.

## Budget authority at the first collection

The controller writes the canonical SDK Decision ID to
`training_config.governing_approval` when it registers a new seed, under the
programme lease. An interrupted first collection can therefore resume against
its original allowance even before there is a trainer reservation or promotion.
Run and resume compare the current binding with the seed’s creation revision.
Editing or removing the binding returns `loop_seed_drift`. Presenting another
Decision returns `loop_approval_mismatch`, even when both Decisions declare
identical limits. A short ID and its canonical form spend the same allowance
and produce the same durable promotion receipt. Seeds created before this field
retain their original identity and historical reservation and promotion checks.

| Existing execution step | Implementation | Real test |
| --- | --- | --- |
| Collect from the accepted parent and carry its checkpoint into the next generation | `index.ts` (`executeLoopProgramme`, `verifyLoopRun`), `loop.ts` | `test/process-loop.test.ts` checks the successor Run against the promoted checkpoint |
| Train outside the controller and validate staged checkpoint bytes | `process.ts` (`executeProcessTrainer`, `validateProcessCompletion`), `compose.ts` | `test/compose.test.ts`, `test/lm-compose.test.ts` |
| Reserve resource limits once and recover interrupted work | `process.ts` (`reserveProcessJob`), `index.ts` (`durableLoopStep`) | `test/process-loop.test.ts` exercises contention, SIGKILL and cancellation |
| Evaluate held-out outcomes and decide promotion | `loop.ts` (`loopPromotionScores`), `promotion.ts` (`decidePromotion`), `index.ts` (transactional promotion) | `test/promotion.test.ts`, `test/process-loop.test.ts` cover statistical, gap and budget refusals |

When comparing recorded checkpoints with `pm rl leaderboard`, a rank requires a
complete tracker inventory. An unreadable item causes the command to exit 1
with no rows, even when a valid held-out EvalResult is still readable.

Three independent bounded runs used the public `unbraind/pm-ops` tracker at
`eba7d5262fd75e67afce0caad29dae7dc7dfbaeb` and `examples/loop-corpus.json`.
Each stopped after its first collection, refused a second Decision with zero
reservations, and resumed with the original Decision. Each promoted generation
one and collected generation two using that exact checkpoint. In the first
two runs the second fit hit `process_limit_exceeded`, retained its failed job,
and charged the reserved eight updates and 5,000 ms.

The third run completed both generations with the same bounds. It stopped at
the generation limit after 512 collection samples. A further resume verified
both jobs and checkpoint identities without spending again.

| Generation | Promoted checkpoint SHA-256 | Sampled held-out mean | Updates charged | Wall time charged |
| --- | --- | ---: | ---: | ---: |
| 1 | `2df645949b852625c2acdc20bf5232620cac8c87d1ab1f8f85c4221da14ac605` | 0.597650 | 8 | 2,421 ms |
| 2 | `3e31b06286e99d6b3d73486216f98f0c6d519228cac4bcbefc56f4945c292863` | 0.685825 | 8 | 1,576 ms |

The durable source digest matched before and after all three runs. The fixture
has 105 training and 41 held-out items, including 36 closed held-out items.
The always-closed baseline scores 36/41. These scores measure progress over the
seed on this finite corpus. [Corpus and evaluation details](docs/tracker-loop.md).

## Durable local continuation

Real tracker snapshots can now enter the same controller through
`pm rl corpus build`, including in a plain directory without Git. The builder
seals projected inputs and held-out membership; run/resume revalidate the seal
before collection. [The contract and measured result](docs/tracker-loop.md)
distinguish finite-corpus policy improvement from useful predictive skill.

Every generation has stable PM Decision keys `<loop>-g<N>-step-collect`,
`-step-train`, `-step-evaluate`, and `-step-promote`. Each records `running` before
work and commits a content-digested `complete` receipt bound to the programme,
source checkpoint, generation and derived configuration. Resume adopts completed
receipts; unfinished collection appends only its missing metric suffix. The LM
fit commits its actual adapter tensors before checkpoint materialization and
held-out evaluation, so a kill after the fit receipt can recover the artifact
without fitting again. The seed retains the frozen base weights; status and
resume restore them without repeating pretraining. Older loop records retain their
original replay verification path.

A completed promotion receipt whose generation was subsequently reverted is
refused as drift; resume preserves the records for explicit reconciliation.

The SDK controller lease lasts 60 seconds, renews at phase entry and exit, and heartbeats every 20 seconds while idle between phases.
The SDK phase mutex serializes a step's effects and receipt with takeover; a live
controller executing a phase retains that mutex through the commit. A contender
receives the holder and expiry. Expired idle leases and demonstrably dead local
holders can be taken over. A displaced controller's token is fenced before every
write and before claim release, including when both controllers use the same
author. Lease renewal publishes atomic JSON, and abandoned phase mutex recovery
expires the dead holder's open inode for the SDK's own stale-lock cleanup.

SIGINT, SIGTERM or an AbortSignal stop at the next durable step boundary and
append a cancellation comment to the seed. `pm rl loop resume <loop> --approval
<decision>` continues unfinished steps using the persisted configuration. Work
killed before a completion receipt is durable may execute again; completed steps
are adopted once. The synthetic tiny-LM process drills cover SIGKILL inside metric
and fit writes, a committed fit before materialization, committed evaluation,
a promotion body committed before item close, simultaneous lease contenders,
expired live-holder fencing and SIGTERM during
collection. These local receipts do not provide remote endpoint idempotency.

## The next production slice

A persisted programme names its initial policy checkpoint, training and evaluation datasets, environment and reward revisions, trainer adapter, seed, and an approved resource-budget Decision. Every artifact has a content digest. The evaluator's held-out dataset remains inaccessible to collection and training. Each promoted successor supplies the policy for the next collection cycle, so a successful demonstration must change a real checkpoint and use it in the next generation.

The local process adapter now runs the real TypeScript bandit trainer out of process. The Docker Compose adapter uses the same execution contract, reservations and staged receipt validator. Trainer-specific numerical kernels may be external dependencies, but process execution, provenance, validation and state transitions belong to pm-rl. A local process adapter is the first durable target; a remote scheduler is a later adapter with the same contract.

The implemented loop bounds generations, collection samples and approved promotions. The process adapter additionally bounds training steps, elapsed time, staging storage and adapter-reported compute or token use. It cannot create a larger budget Decision itself. Before each external training phase, the controller atomically reserves the required allowance with the SDK workspace transaction coordinator; replay reuses the same reservation and terminal outcomes settle it. Cancellation, exhausted resources, invalid evidence and failed evaluation must stop progression. A higher proxy reward alone never authorizes promotion.

## Durable execution contract

Each job follows `planned → running → materialized → evaluated → promoted`, with explicit `failed`, `cancelled` and `invalidated` terminal states. Its identity binds the programme, generation, input checkpoint, dataset digests, environment, reward and training configuration. A replay with identical inputs resumes that identity; it does not create another training run or charge the same reservation twice.

The controller acquires an owner-bound lease before launching work. A second agent may observe it but cannot launch the same job. Checkpoints and metrics first land in a job-owned staging directory. After digest and schema validation, a workspace transaction records the artifact receipt, phase outcome, resource consumption and next eligible action together. A crash between staging and commit must be recoverable without losing a valid checkpoint or promoting it twice. Conflicting configuration changes create a new job identity and invalidate affected successors.

Adapters report structured progress and completion evidence over a documented stream. Exit code zero is insufficient: the receipt must include a readable checkpoint, content identity, training configuration, source policy, dataset lineage and measured resource use. The controller checks actual process identity when stopping a job, retains failed-job evidence, and never runs arbitrary commands from imported untrusted PM text.

## Evidence required for durable continuation and LLM trainers

`pm rl loop run` is already registered and tested for bounded in-process bandit training. The following criteria apply to the remaining durable process adapters and LLM training work.

1. **Met for local process and Compose adapters:** two real external bandit generations and successor collection are recorded in [process validation](docs/process-trainer.md). A real small local policy is trained for at least two generations. Generation two collects with generation one's newly trained checkpoint. The experiment records before/after weights or checkpoint hashes and a held-out objective; a simulated process that emits a prewritten metric does not satisfy this criterion.
2. **Met:** a bounded LLM adapter demonstrates collection, a real parameter update, held-out evaluation and successor use. Model and dataset licenses, checkpoint size and resource limits are declared in the programme before execution. See [the measured LM adapter](docs/lm-adapter.md) and [pm-rl-upe0](.agents/pm/features/pm-rl-upe0.toon). The external Docker Compose LM trainer now executes two real recursive generations with successor collection, crash recovery, cancellation, resource refusal and contention evidence in [External Compose trainer, 2026-10-16](docs/lm-adapter.md#external-compose-trainer-2026-10-16), tracked by [pm-rl-whrd](.agents/pm/features/pm-rl-whrd.toon).
3. **Met for local process and Compose execution:** real controller contention proves one launch and one reservation; independently approved worktree jobs preserve their metrics and lineage on merge. Two controllers contend for one job: exactly one process launches and exactly one budget reservation is charged. Concurrent unrelated jobs keep their metrics and lineage when branches merge in either direction.
4. **Met for local process and Compose adapters:** real SIGKILL after staged completion and before its receipt commit recovers without retraining or double charge; planning/evaluation/promotion crashes and mid-fit SIGTERM retain evidence. Crash and cancellation drills cover every transition, including a complete checkpoint without a committed receipt. Restart is idempotent and does not overwrite prior artifacts.
5. **Met for local process and Compose adapters:** dataset overlap, reward/environment drift, excessive gap, missing/corrupt receipts, invalid checkpoints and exceeded resource allowances refuse progression; failed candidates never collect the next generation. Contamination, a training-to-evaluation gap above `maximum_gap`, stale reward or environment identity, corrupt checkpoints, missing metrics and exceeded resource limits prevent promotion. A failed candidate cannot become the next collection policy.
6. Unit, real-process integration, CLI acceptance, replay, performance and failure-path tests cover every authored source file at exact statement/line/branch/function thresholds. The docstring gate covers the declared source surface, and the scope inventory names anything it excludes.
7. **Met: Meta-recursive recipe improvement.** `pm rl meta run` names and evolves
   a content-addressed bounded recipe, records its digest in every inner
   generation, and executes bounded inner loops under one pre-approved Decision
   with atomic reservations. Recipe promotion uses the existing statistical gate
   on repository-isolated meta-validation evidence. Inner held-out examples stay
   in their evaluator; final-test repositories are opened after selection. Public
   MIT histories retain repository and commit provenance; hosted data, pm-web and
   pm-gpt are excluded. [The contract](docs/meta-recursive.md),
   [public live evidence](docs/meta-live-evidence.json) and
   [pm-rl-meta](.agents/pm/features/pm-rl-meta.toon) retain the implementation and
   receipts. Live acceptance on the corrected source executes two meta-generations
   with two candidates each over 25 repositories and 1,767 examples. All four
   candidates score 107/214, gain 0, lower gain bound -0.21778781183411927; none
   promotes. Final-test before/after is 198/385. The completed-majority baselines
   are 211/214 on meta-validation and 384/385 on final-test: **the current learner
   does not beat the majority baseline on real trackers**. Every candidate predicts
   both labels (108 completed, 106 cancelled); all six candidate pairs disagree
   on 0/214 examples because their accepted checkpoint is the zero-weight seed.
   [pm-rl-prefix](.agents/pm/features/pm-rl-prefix.toon) tracks a learner that reads
   the history prefix. A committed known-signal fixture promotes through the same
   0.95-confidence, ten-sample, 0.01-effect gate: gain 0.0686, lower bound
   0.036740389785077876, and final-test 5093/10000 to 5806/10000. This is a sanity
   result, not real-tracker improvement. No gate or real feature was weakened.
   [Complete source verification](https://github.com/unbraind/pm-rl/actions/runs/39139389795)
   passes the exact npm command on Node 22 and 26 and the Bun command on Node 26:
   628/628 each, zero failures/skips, all four coverage metrics 100% across all
   35 declared sources and 295 documented declarations. Physical crash, shared
   budget, conditional promotion and resource-refusal regressions pass; twenty-five
   behaviour-only reverts fail with tests retained and restored code passes.
   The review round fixes canonical receipt identity, bounded programme ids and
   README command syntax; the physical OOM test waits for real daemon evidence
   before its failed supervisor exits. Limits and promotion thresholds are unchanged.
   The next review adds supported audited outer-lease recovery and atomic inner
   promotion headroom. Budget exhaustion cannot become recipe evidence; the
   complete meta suite passes 23/23 and five new behavioral reverts fail.
   An additional regression verifies retained capacity before unfinished phases
   execute, even after a completed programme receipt; missing or damaged evidence
   refuses without launching a fit or silently reserving capacity again.
   The next review protects unconsumed meta headroom at the shared promotion gate,
   including concurrent ordinary loops. Operational or unclassified promotion
   refusals cannot become recipe evidence on replay. Mixed-case excluded remotes
   refuse before metadata/history reads, and the package ships the linked sanity
   receipt. Four additional behavioral reverts fail; restored regressions pass 4/4.
   Live receipts and promotion thresholds remain unchanged. Approval references
   resolve to canonical SDK Decision identities for shared accounting and new
   promotions; existing alias records count against the same budget, and
   unreadable identities refuse. Issue #85 retains pinned-SDK alias regressions
   and their behavior-only revert proofs. The alias persistence proof forces an
   alias caller to win; raw-ID persistence fails the retained assertion. Complete
   source verification passes 628/628 in all three release variants, and direct
   isolated lineage acceptance passes 51/51. Disagreement peers are unique by
   recipe digest and checkpoint; regenerated synthetic evidence preserves every
   learning score and verdict. Completed historical receipts remain unchanged.

8. **History-prefix learner: implemented; improvement not established.**
   [pm-rl-prefix](.agents/pm/features/pm-rl-prefix.toon) adds a bounded logistic
   learner over event counts/order, field changes, elapsed-time buckets, author
   count and hashed first-title/description words. Four targets are measured only
   on fit repositories; the selected time-to-close median is 47356 ms, with
   472 fast / 471 slow labels (50.053% majority). Repository roles and source
   commits remain those of the original sealed public corpus: 943 fit items,
   225 inner-held-out, 214 meta-validation and 385 final-test. All five actual
   process fits change parameters under the existing reservations. The best
   candidate inner gain is 0.053333333333333344, lower confidence bound
   -0.1277468687654159; no fit clears the unchanged gate. Two meta-generations
   retain the seed: each outer gain is 0 with lower bound -0.21778781183411927.
   Meta-validation matches its majority baseline, 140/214; final-test before and
   after match its majority baseline, 220/385. Retained policies predict only
   `slow`, and no recipe promotes. Exact paired tests against both fixed constant
   classifiers find no final-test advantage (maximum one-sided p-value 1).
   [Method, screening distributions and limits](docs/history-prefix.md) and
   [the public receipt](docs/prefix-live-evidence.json) retain candidate parameter
   changes, inner diversity, explicit refusals, process use and per-example source
   repository/commit digests. Ten behavioural reverts fail with tests retained;
   restored code passes. The packed CLI exercises the same evaluator and gates.
   This is an honest null for recursive improvement, not a learned-policy win.


## Data boundary and capacity

Training workspaces and checkpoints belong to an explicitly selected local project and host-mounted artifact directory. Hosted pm-web, pm-gpt and remote MCP user data are not training inputs merely because they share this host. Cross-project reads require the selected project's authorization, and public package fixtures contain only synthetic or redistributable data.

Capacity claims require measured concurrent programmes, jobs and active clients, plus latency distributions, memory, queue depth, restart behavior and event-loss accounting. A shared directory or a passing health endpoint cannot establish a thousand-user collaboration guarantee.

## Implemented numerical foundation

[`pm-rl-s44k`](.agents/pm/features/pm-rl-s44k.toon) provides a small real TypeScript
policy-gradient adapter through `runBanditProgramme`. Its logistic two-action policy
collects actual actions and observed rewards, applies one batch REINFORCE update,
evaluates the candidate, and uses only a promoted checkpoint to collect the next
batch. The implementation follows the score-function policy-gradient update
covered by [Sutton and Barto](https://www.incompleteideas.net/book/bookdraft2018mar21.pdf).
The numerical adapter is deliberately limited to bounded scalar observations and
synthetic contextual bandits; it is not an LLM parameter-update demonstration.

The deterministic seed, explicitly serialized programme configuration, dataset
identities, actual checkpoint weights and collection receipts make replay
inspectable. Collection cycles through the training examples in declared order;
actions are sampled from the source policy. The trainer receives only the reward
of the sampled action. Exact expected rewards over the examples reject regressions
and measure the training-to-evaluation gap. The promotion gate also samples each
policy for the declared `evaluation_samples` episode count on separate deterministic
held-out streams; collection uses its own seed domain.

The adapter rejects duplicate example identities, invalid numerical bounds,
unchanged checkpoints, insufficient evaluation improvement and excessive
training/evaluation gaps. It allows at most 100 generations, 100,000 total collected
actions, and 10,000 examples per dataset. A rejected candidate remains in the
receipt but never replaces the last accepted checkpoint. There is no PM budget
reservation or PM generation promotion implied by this in-memory result.

Evaluation examples never enter the gradient. Repeated promotion decisions do
use their scores, so this is an adaptive validation set: reserve a separate final
benchmark for unbiased performance claims. Unique example IDs cannot establish
semantic dataset independence or detect differently named duplicate content.

`pm rl loop run` already persists collection Runs, Generation artifacts and refusal
history, and calls the transactional provenance-aware PM promotion gate against an
approved promotion budget. The implemented controller adds owner-bound SDK leases and idempotent
continuation after durable phase boundaries and cancellation. The System One
adapter changes calibration-head parameters and uses promoted heads for successor
collection. The local process adapter implements isolated child execution and atomic approved
resource reservations. Compose isolation and remote scheduling remain under the
execution criteria above. Immutable remote request receipts are supported through the opted-in contract in [the adapter validation document](docs/durable-systemone-validation.md#recoverable-external-decision-receipts).
