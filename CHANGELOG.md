# Changelog

## 2027.1.2 - 2027-01-02

### Dependencies

- Bump minimatch from 11.0.10 to 11.0.33 ([#309](https://github.com/unbraind/pm-rl/pull/309))

## 2027.1.1 - 2027-01-01

### Fixed

- Loops and promotions record pm-rl although the project has a default author ([pm-rl-project-author](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-project-author.toon))

### Other

- Make the pm-rl README runnable from a fresh project ([pm-rl-readme-walk-1231](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-readme-walk-1231.toon))

### Dependencies

- Bump jscpd ([#306](https://github.com/unbraind/pm-rl/pull/306))

## 2026.12.31 - 2026-12-31

### Dependencies

- Bump the pm-toolchain group with 3 updates ([#304](https://github.com/unbraind/pm-rl/pull/304))

## 2026.12.30 - 2026-12-30

### Dependencies

- Bump the pm-toolchain group with 3 updates ([#302](https://github.com/unbraind/pm-rl/pull/302))

## 2026.12.29 - 2026-12-29

### Dependencies

- Bump the pm-toolchain group with 3 updates ([#300](https://github.com/unbraind/pm-rl/pull/300))

## 2026.12.28 - 2026-12-28

### Other

- Describe the declarations that the docstring check did not see ([pm-rl-docstrings-after-interfaces](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-docstrings-after-interfaces.toon))

## 2026.12.27 - 2026-12-27

### Other

- Give the full test run three hours ([pm-rl-deep-time-limit](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-deep-time-limit.toon))

## 2026.12.26 - 2026-12-26

### Fixed

- Two processes that reserve and advance training jobs can deadlock ([pm-rl-checkpoint-hang](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-checkpoint-hang.toon))
- A stepped system clock lets a second controller take over a live training loop ([pm-rl-clock-step-identity](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-clock-step-identity.toon))
- Trainers garble names whose characters are split between two input chunks ([pm-rl-83bq](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-83bq.toon))
- Changelog automation test starts no telemetry ([pm-rl-changelog-fixture-telemetry](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-changelog-fixture-telemetry.toon))

## 2026.12.25 - 2026-12-25

### Added

- Bind the recursive programme budget Decision before collection ([pm-rl-seed-budget-authority](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-seed-budget-authority.toon)) (recorded late, declared release v2026.11.19)
- Refuse a recursive promotion when any declared workflow unit regresses ([pm-rl-unit-guard](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-unit-guard.toon)) (recorded late, declared release v2026.11.28)

### Fixed

- Allow SDK imports from valid Node stdin entrypoints ([pm-rl-stdin](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-stdin.toon)) (recorded late, declared release v2026.07.31)
- Use configured terminal status roles when projecting improver history ([pm-rl-history-status-roles](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-history-status-roles.toon)) (recorded late, declared release v2026.11.14)

### Other

- Adopt current pm-cli extension option contract and toolchain ([pm-rl-toolchain-1114b](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-toolchain-1114b.toon)) (recorded late, declared release v2026.11.19)
- Adopt pm-cli 2026.11.24 host-aligned SDK behaviour ([pm-rl-sdk-1122](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-sdk-1122.toon)) (recorded late, declared release v2026.11.25)
- Preserve aggregate evaluation mean precision near extreme reward endpoints ([pm-rl-aggregate-mean-precision](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-aggregate-mean-precision.toon)) (recorded late, declared release v2026.11.19)
- Repair the standalone evaluation acceptance fixtures ([pm-rl-eval-acceptance-fixtures](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-eval-acceptance-fixtures.toon)) (recorded late, declared release v2026.11.19)
- Use the unbrained commit identity ([pm-rl-identity-unbrained](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-identity-unbrained.toon)) (recorded late, declared release v2026.11.19)
- Verify mutation-free SDK current reads for provenance audits ([pm-rl-readusage](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-readusage.toon)) (recorded late, declared release v2026.07.31)
- Verify pm-rl lock confinement with pm-cli 2026.12.24 ([pm-rl-sdk-locks-1224](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-sdk-locks-1224.toon))
- Normalize custom lifecycle roles in the separate history-prefix dataset builder ([pm-rl-prefix-status-roles](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-prefix-status-roles.toon))
- Bind a separate downstream evaluation panel to built-in trainer receipts ([pm-rl-loop-panel](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-loop-panel.toon))

### Dependencies

- Bump the pm-toolchain group with 2 updates ([#285](https://github.com/unbraind/pm-rl/pull/285))

## 2026.12.24 - 2026-12-24

### Other

- Adopt the released reusable Daily Release caller ([pm-rl-release-caller-rollout](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-release-caller-rollout.toon))

## 2026.12.23 - 2026-12-23

### Dependencies

- Bump @babel/core ([#278](https://github.com/unbraind/pm-rl/pull/278))
- Bump the pm-toolchain group with 2 updates ([#277](https://github.com/unbraind/pm-rl/pull/277))

## 2026.12.22 - 2026-12-22

### Fixed

- Accept the pinned release day in the changelog script tests ([pm-rl-release-date-pin-test](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-release-date-pin-test.toon))
- README still says the published package is unreleased ([pm-rl-published-readme-235](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-published-readme-235.toon))
- Port packed evidence host launchers and output path checks to Windows ([pm-rl-muhi](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-muhi.toon))
- Handle the Windows npm pack shim in other acceptance and evidence scripts ([pm-rl-github-eecd7460423f-218](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-github-eecd7460423f-218.toon))
- Unmet spec criteria: leaderboard proof for incomplete tracker reads ([pm-rl-github-eecd7460423f-203](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-github-eecd7460423f-203.toon))
- Make the packed LM CLI proof budget follow the test profile ([pm-rl-github-eecd7460423f-202](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-github-eecd7460423f-202.toon))
- Follow-up to \#153: write limit for generated plan and look IDs, portable replay digest paths ([pm-rl-github-eecd7460423f-168](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-github-eecd7460423f-168.toon))
- Follow-up to \#148: reject a transfer replay receipt with no evaluations ([pm-rl-github-eecd7460423f-167](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-github-eecd7460423f-167.toon))

### Removed

- Remove the five-line clones that jscpd 5.4.4 now counts ([pm-rl-zozm](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-zozm.toon))

### Closed

- Closed: Daily gated issue sync is failing ([pm-rl-github-eecd7460423f-210](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-github-eecd7460423f-210.toon))
- Closed: Release timeout retains an approval warning after CI was successfully approved ([pm-rl-github-eecd7460423f-140](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-github-eecd7460423f-140.toon))

### Dependencies

- Bump the dependencies group across 1 directory with 4 updates ([#272](https://github.com/unbraind/pm-rl/pull/272))
- Bump pm-ops ([#274](https://github.com/unbraind/pm-rl/pull/274))

## 2026.12.21 - 2026-12-21

### Dependencies

- Bump the pm-toolchain group with 3 updates ([#271](https://github.com/unbraind/pm-rl/pull/271))

## 2026.12.20 - 2026-12-20

### Dependencies

- Bump the pm-github-workflows group with 2 updates ([#268](https://github.com/unbraind/pm-rl/pull/268))
- Bump unbraind/pm-ops/.github/workflows/daily-release.yml ([#269](https://github.com/unbraind/pm-rl/pull/269))
- Bump the codeql-action group with 2 updates ([#267](https://github.com/unbraind/pm-rl/pull/267))

## 2026.12.19 - 2026-12-19

### Dependencies

- Bump the codeql-action group across 1 directory with 2 updates ([#209](https://github.com/unbraind/pm-rl/pull/209))
- Bump the pm-github-workflows group with 2 updates ([#244](https://github.com/unbraind/pm-rl/pull/244))

## 2026.12.18 - 2026-12-18

### Dependencies

- Bump the pm-toolchain group with 3 updates ([#264](https://github.com/unbraind/pm-rl/pull/264))
- Bump the pm-toolchain group with 2 updates ([#262](https://github.com/unbraind/pm-rl/pull/262))

## 2026.12.17 - 2026-12-17

### Dependencies

- Bump pm-ops ([#260](https://github.com/unbraind/pm-rl/pull/260))

## 2026.12.16 - 2026-12-16

### Dependencies

- Bump the dependencies group across 1 directory with 3 updates ([#258](https://github.com/unbraind/pm-rl/pull/258))
- Bump the pm-toolchain group with 2 updates ([#257](https://github.com/unbraind/pm-rl/pull/257))

## 2026.12.15 - 2026-12-15

### Dependencies

- Bump @types/node ([#255](https://github.com/unbraind/pm-rl/pull/255))

## 2026.12.14 - 2026-12-14

### Other

- Restore the first npm release tag and changelog section ([pm-rl-first-release-tag-1213](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-first-release-tag-1213.toon))
- Move the Daily Release caller to PM Ops 2026.12.12 so unpublished candidates can retire ([pm-rl-hjtt](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-hjtt.toon))
- Keep changelog:check in the form release preparation writes ([pm-rl-8rzc](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-8rzc.toon))

## 2026.12.12 - 2026-12-12

### Fixed

- Node 26.13.1: 'LM real fit publishes canonical tensors...' fails with process_limit_exceeded (blocks release PR \#242 and main CI Deep) ([pm-rl-github-eecd7460423f-243](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-github-eecd7460423f-243.toon))
- Toolchain/pin bump PR fails: pm-ops publish attestation ([pm-rl-dec-toolchain](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-dec-toolchain.toon))

### Dependencies

- Bump the pm-toolchain group across 1 directory with 3 updates ([#222](https://github.com/unbraind/pm-rl/pull/222))

## 2026.12.8 - 2026-12-08

### Dependencies

- Bump cross-spawn from 7.0.6 to 7.1.2 ([#233](https://github.com/unbraind/pm-rl/pull/233))
- Bump unbraind/pm-ops/.github/workflows/daily-release.yml from 2026.11.14 to 2026.11.27 ([#230](https://github.com/unbraind/pm-rl/pull/230))
- Bump the dependencies group across 1 directory with 5 updates ([#231](https://github.com/unbraind/pm-rl/pull/231))
- Bump the pm-github-workflows group with 2 updates ([#229](https://github.com/unbraind/pm-rl/pull/229))
- Bump actions/download-artifact from 7 to 8 ([#197](https://github.com/unbraind/pm-rl/pull/197))
- Bump actions/upload-artifact from 6 to 7 ([#195](https://github.com/unbraind/pm-rl/pull/195))

## 2026.11.30 - 2026-12-02

No changes.

## 2026.11.28 - 2026-11-28

No changes.

## 2026.11.26 - 2026-11-26

No changes.

## 2026.11.25 - 2026-11-25

No changes.

## 2026.11.19 - 2026-11-21

No changes.

## 2026.11.14 - 2026-11-17

### Added

- Evolve bounded proposal strategies across recursive generations ([pm-rl-proposer-program](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-proposer-program.toon))
- Migrate evaluation lifecycle APIs to a clock-independent ordering contract ([pm-rl-lifecycle](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-lifecycle.toon))
- Stop predeclared evaluations safely at sequential boundaries ([pm-rl-sequential](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-sequential.toon))
- Measure evaluation sensitivity to declared training slices ([pm-rl-measured-influence](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-measured-influence.toon))
- Refuse promotion when a protected task cohort regresses ([pm-rl-worstcohort](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-worstcohort.toon))
- Explain learned policy suitability with portable replayable cards ([pm-rl-policycards](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-policycards.toon))
- Observe candidate policies safely before deployment ([pm-rl-shadow](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-shadow.toon))
- Enforce predeclared causal evaluation plans at promotion ([pm-rl-evalplans](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-evalplans.toon))
- Add Docker Compose execution for the durable process trainer contract ([pm-rl-mjo5](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-mjo5.toon))
- Train the bounded LM in external Compose jobs across recursive generations ([pm-rl-whrd](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-whrd.toon))
- Improve bounded training recipes over public tracker histories ([pm-rl-meta](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-meta.toon))
- Promote improver policies from their own outcome ledger ([pm-rl-rsi](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-rsi.toon))
- Lift the prefix learner's capacity bound: content-addressed checkpoint artifacts instead of the 4096-byte staging record ([pm-rl-a2zp](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-a2zp.toon))
- Train a history-prefix learner on the public tracker environment ([pm-rl-prefix](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-prefix.toon))
- Durable external process trainers with atomic resource reservations ([pm-rl-shgm](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-shgm.toon))
- System One decision-model calibration adapter for the recursive loop ([pm-rl-qhz2](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-qhz2.toon))
- Live acceptance: two tev1:4b generations through npm run test:live ([pm-rl-ip21](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-ip21.toon))
- Durable loop continuation: idempotent resume, controller lease, cancellation drills ([pm-rl-od32](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-od32.toon))
- Bounded LM trainer adapter for the recursive loop ([pm-rl-upe0](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-upe0.toon))
- Persisted bounded recursive self-improvement loop (pm rl loop run) ([pm-rl-hjg1](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-hjg1.toon))
- Execute deterministic bandit policy updates across promoted generations ([pm-rl-s44k](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-s44k.toon))
- Fail-closed statistically bounded promotion gate for the recursive loop ([pm-rl-gr7j](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-gr7j.toon))
- Environment registration and versioning, immutable once referenced ([pm-rl-et5b](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-et5b.toon))
- Sim-to-real transfer measurement and gap reporting ([pm-rl-06n6](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-06n6.toon))
- Sweep planning: expand a search space into independent child runs ([pm-rl-mqdb](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-mqdb.toon))
- Determinism receipts, and re-deriving them on demand ([pm-rl-dpug](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-dpug.toon))
- The fleet's own mandatory gates as the first sim-to-RL environment ([pm-rl-0cqg](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-0cqg.toon))
- Benchmarks and eval results with complete provenance ([pm-rl-tl1x](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-tl1x.toon))
- Leaderboard, and the two refusals it derives from the graph ([pm-rl-nzxt](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-nzxt.toon))
- pm rl compare: a metric diff with the config delta that explains it ([pm-rl-taj8](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-taj8.toon))
- pm rl invalidate: transitive result invalidation over the pm graph ([pm-rl-keet](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-keet.toon))
- pm rl lineage: the generation chain with each hop's promotion evidence and the invalidation frontier ([pm-rl-32a9](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-32a9.toon))
- The proxy-to-held-out gap is the reward-hacking signal, measured per generation and trended across the chain ([pm-rl-zav1](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-zav1.toon))
- An approved generation budget the loop cannot advance past on its own ([pm-rl-qix7](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-qix7.toon))
- Generation lineage: a policy generation is an item whose parent is the generation that produced its training data ([pm-rl-81oc](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-81oc.toon))
- Absorb pm 2026.8.7 merge and SDK contracts ([pm-rl-soik](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-soik.toon))
- Run lifecycle ingests NDJSON in bounded pm-rl/2 segments, reads pm-rl/1, and measures sustained storage ([pm-rl-dyho](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-dyho.toon))

### Changed

- Repair the legacy training receipt check for the pm-toolchain update ([pm-rl-kq4f](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-kq4f.toon))
- Adopt pm-github 2026.10.16: default-branch-safe gated sync and daily gated closeout PRs ([pm-rl-yb4q](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-yb4q.toon))
- Enable pm-github issue sync in the pm-rl tracker ([pm-rl-1bpz](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-1bpz.toon))

### Fixed

- changelog:full and changelog:check use different projections ([pm-rl-mxe0](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-mxe0.toon))
- Bound concurrent checkpoint fixture contention without losing promotions ([pm-rl-0x9x](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-0x9x.toon))
- Daily release fails lint on installed extension builds that the live suites write under .agents/pm/runtime ([pm-rl-d3be](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-d3be.toon))
- Recover external decision receipts across the HTTP-to-PM commit window for idempotency-v1 endpoints ([pm-rl-9nlg](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-9nlg.toon))
- Enforce the configured statement coverage threshold in the package gate ([pm-rl-xiks](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-xiks.toon))
- Allow dependabot\[bot\] through the git identity audit ([pm-rl-niml](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-niml.toon))
- This repository has never produced a static analysis, because it runs no CodeQL workflow ([pm-rl-romb](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-romb.toon))
- pm-rl received no dependency updates at all, because it had no Dependabot configuration ([pm-rl-bjl7](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-bjl7.toon))
- The release workflow falls back to an unattested npm publish and exits zero ([pm-rl-t43i](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-t43i.toon))
- Decoding stdin chunk by chunk corrupts a multi-byte character split across a chunk boundary ([pm-rl-irmn](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-irmn.toon))
- Coverage gate diverges on the runner: readFileSync(0) on stdin throws EAGAIN locally but returns empty on the CI pipe ([pm-rl-avwn](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-avwn.toon))
- Remove ignored manifest metadata and adopt pm CLI/SDK 2026.8.20 ([pm-rl-tvo2](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-tvo2.toon))
- The tolerant lineage walk tolerated an unreadable body but not an unresolvable ancestor ([pm-rl-1f1h](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-1f1h.toon))
- Review round 15: a pre-lock budget seeded the receipt, and four traversal and parsing defects ([pm-rl-g3k0](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-g3k0.toon))
- A promoted generation could store a padded or blank approval identity, consuming none of the budget it was promoted under ([pm-rl-rayz](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-rayz.toon))
- Promotion budget reservation is a read-then-write race, so concurrent promotions can exceed the approved budget ([pm-rl-cnc0](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-cnc0.toon))
- A registered seed cannot parent any candidate, and the tests hide it by writing outside the command surface ([pm-rl-qdxu](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-qdxu.toon))
- Two promotion-path checks fail open on unreadable provenance ([pm-rl-izu1](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-izu1.toon))
- Three parse and arithmetic checks accept records the module is supposed to refuse ([pm-rl-dzqc](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-dzqc.toon))
- Invalidation does not propagate to descendants, and the test asserting that it does has no descendant ([pm-rl-6fb5](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-6fb5.toon))
- isEnvironmentInvalidated reports an edit for an environment that is absent, and the fence regex is duplicated five times ([pm-rl-o9dr](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-o9dr.toon))
- The budget-exhaustion path and the sorted-run traversal were both asserted vacuously ([pm-rl-82qw](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-82qw.toon))
- asString returns the untrimmed value, so a padded identity bypasses the contamination gate ([pm-rl-k5xd](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-k5xd.toon))
- Fix release publish-before-protected-main-push ordering ([pm-rl-wlj0](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-wlj0.toon))
- The shared script launcher skipped every gate it guarded when a path could not be resolved ([pm-rl-swa0](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-swa0.toon))
- Resolve CodeRabbit PR 7 review findings across the release gates ([pm-rl-3tdy](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-3tdy.toon))
- Release gate omits operational scripts, full-history identities, lint, and duplication ([pm-rl-zcqf](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-zcqf.toon))
- Make fallback-author coverage assert actual PM client wiring ([pm-rl-q7xw](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-q7xw.toon))
- Gate durable PM project health in CI on pm CLI 2026.8.6 ([pm-rl-e0vc](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-e0vc.toon))
- pm CLI 2026.8.6 exposes untested fallback-author branches under the exact coverage gate ([pm-rl-tqym](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-tqym.toon))

### Security

- Consume the canonical attestation gate instead of carrying a copy of it ([pm-rl-dy0w](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-dy0w.toon))

### Other

- Adapt generation spec reads to pm toolchain 2026.11.6 ([pm-rl-toolchain-1110](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-toolchain-1110.toon))
- Evaluate proposer transfer on a statistically powered tracker corpus ([pm-rl-rsipower](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-rsipower.toon))
- Keep the HTTP receipt crash drill within its unchanged timeout ([pm-rl-bi4v](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-bi4v.toon))
- Reconcile inherited release-test expectations with native refusal contracts ([pm-rl-meta-gate](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-meta-gate.toon))
- Reconcile the empty-author transaction contract with native SDK behavior ([pm-rl-empty-author](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-empty-author.toon))
- Triage the three later review threads outside the seven-finding round ([pm-rl-review107later](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-review107later.toon))
- Extract the published compatibility oracle from the sequential evaluation PR ([pm-rl-oracle](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-oracle.toon))
- Release readiness behind PM_RELEASE_APPROVED ([pm-rl-release-gate](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-release-gate.toon))
- Make the 2026.10.23 pm toolchain bump pass: SDK create fixtures spread an unsupported hash field ([pm-rl-tc1023](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-tc1023.toon))
- Adopt SDK native controller locks and transaction recovery ([pm-rl-sdk-adoption-1025](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-sdk-adoption-1025.toon))
- Gate recursive proposals with paired held-out baseline evidence ([pm-rl-baseline](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-baseline.toon))
- Certify pm-rl on PM CLI/SDK 2026.10.4 and consolidate pending dependency updates ([pm-rl-hncb](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-hncb.toon))
- Auto-merge green Dependabot updates and group the pm toolchain into one daily PR ([pm-rl-3q1e](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-3q1e.toon))
- Certify pm CLI 2026.9.23 and adopt the guarded pm-ops merge-driver launcher ([pm-rl-nerp](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-nerp.toon))
- Certify pm CLI 2026.9.17 ([pm-rl-jlom](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-jlom.toon))
- pm-rl: an RL programme as tracked project data ([pm-rl-e20d](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/epics/pm-rl-e20d.toon))
- Certify pm CLI 2026.9.12 and the pm-ops 2026.9.11 auditor ([pm-rl-9e9f](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-9e9f.toon))
- Certify pm CLI 2026.9.10 and pick up the canonical auditor fixes the lockfile was holding back ([pm-rl-unhg](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-unhg.toon))
- Pin pm toolchain 2026.9.5 and refuse reminting reserved sweep identities ([pm-rl-q5ym](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-q5ym.toon))
- Converge the pinned pm-cli on 2026.8.31 and repair history hashes ([pm-rl-cfqp](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-cfqp.toon))
- Run the publish-attestation gate in release:check ([pm-rl-t9b1](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-t9b1.toon))
- Resolve CodeRabbit round-6 review findings on PR 16 ([pm-rl-wrwi](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-wrwi.toon))
- Resolve CodeRabbit round-3 review threads on PR 16 ([pm-rl-imux](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-imux.toon))
- Recursive self-improvement: a training loop whose every generation is tracked, gated, and invalidatable ([pm-rl-yi7j](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/epics/pm-rl-yi7j.toon))
- Refuse to rank the incomparable rather than warn about it ([pm-rl-p401](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/decisions/pm-rl-p401.toon))
- Promotion refuses on contamination rather than warning about it ([pm-rl-gyrj](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/decisions/pm-rl-gyrj.toon))
- Mark stale in_progress items as blocked to clear stale_in_progress health warning ([pm-rl-d3ve](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-d3ve.toon))
- The changelog heading records the day it was generated, so the gate fails every following day ([pm-rl-yxhe](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-yxhe.toon))
- Metric series live in item history, never in an item body ([pm-rl-mpd9](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/decisions/pm-rl-mpd9.toon))
- 100/100/100 coverage and full docstring coverage for pm-rl ([pm-rl-fpon](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-fpon.toon))

### Closed

- Closed: Native transfer manifest cannot fit the minimum powered corpus ([pm-rl-github-eecd7460423f-149](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-github-eecd7460423f-149.toon))
- Closed: Concurrent checkpoint promotion test hit a 30s lock conflict in release CI ([pm-rl-github-eecd7460423f-152](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-github-eecd7460423f-152.toon))
- Closed: Approval ID aliases bypass retained meta promotion headroom ([pm-rl-github-eecd7460423f-85](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-github-eecd7460423f-85.toon))
- Closed: Resolve CodeRabbit round-2 findings on PR 16 ([pm-rl-weum](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-weum.toon))
- Closed: Converge changelog generation and verification on replace mode ([pm-rl-yjqx](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-yjqx.toon))
- Closed: Release bot identity was absent from the allowlist, so the first release would break the audit permanently ([pm-rl-rgt4](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-rgt4.toon))

### Dependencies

- Bump eslint ([#183](https://github.com/unbraind/pm-rl/pull/183))
- Bump the dependencies group with 2 updates ([#181](https://github.com/unbraind/pm-rl/pull/181))
- Bump jscpd ([#166](https://github.com/unbraind/pm-rl/pull/166))
- Bump the pm-toolchain group across 1 directory with 3 updates ([#162](https://github.com/unbraind/pm-rl/pull/162))
- Bump unbraind/pm-github/.github/workflows/pm-github-closeout.yml ([#156](https://github.com/unbraind/pm-rl/pull/156))
- Bump unbraind/pm-github/.github/workflows/pm-github-sync.yml ([#157](https://github.com/unbraind/pm-rl/pull/157))
- Bump the codeql-action group across 1 directory with 2 updates ([#155](https://github.com/unbraind/pm-rl/pull/155))
- Bump the pm-toolchain group with 2 updates ([#150](https://github.com/unbraind/pm-rl/pull/150))
- Bump @babel/core ([#146](https://github.com/unbraind/pm-rl/pull/146))
- Bump pm-changelog ([#143](https://github.com/unbraind/pm-rl/pull/143))
- Bump pm-ops ([#138](https://github.com/unbraind/pm-rl/pull/138))
- Bump the dependencies group across 1 directory with 3 updates ([#135](https://github.com/unbraind/pm-rl/pull/135))
- Bump the pm-toolchain group with 3 updates ([#133](https://github.com/unbraind/pm-rl/pull/133))
- Bump unbraind/pm-github/.github/workflows/pm-github-sync.yml ([#129](https://github.com/unbraind/pm-rl/pull/129))
- Bump unbraind/pm-github/.github/workflows/pm-github-closeout.yml ([#128](https://github.com/unbraind/pm-rl/pull/128))
- Bump the pm-toolchain group across 1 directory with 3 updates ([#125](https://github.com/unbraind/pm-rl/pull/125))
- Bump @unbrained/pm-cli ([#121](https://github.com/unbraind/pm-rl/pull/121))
- Bump the pm-toolchain group across 1 directory with 3 updates ([#114](https://github.com/unbraind/pm-rl/pull/114))
- Bump @babel/core ([#115](https://github.com/unbraind/pm-rl/pull/115))
- Bump the pm-toolchain group across 1 directory with 3 updates ([#110](https://github.com/unbraind/pm-rl/pull/110))
- Bump jscpd ([#111](https://github.com/unbraind/pm-rl/pull/111))
- Bump unbraind/pm-github/.github/workflows/pm-github-closeout.yml ([#102](https://github.com/unbraind/pm-rl/pull/102))
- Bump unbraind/pm-github/.github/workflows/pm-github-sync.yml ([#103](https://github.com/unbraind/pm-rl/pull/103))
- Bump the codeql-action group with 2 updates ([#101](https://github.com/unbraind/pm-rl/pull/101))
- Bump the pm-toolchain group across 1 directory with 3 updates ([#93](https://github.com/unbraind/pm-rl/pull/93))
- Bump eslint ([#91](https://github.com/unbraind/pm-rl/pull/91))
- Bump the pm-toolchain group with 2 updates ([#90](https://github.com/unbraind/pm-rl/pull/90))
- Bump the pm-toolchain group with 3 updates ([#87](https://github.com/unbraind/pm-rl/pull/87))
- Bump the codeql-action group with 2 updates ([#83](https://github.com/unbraind/pm-rl/pull/83))
- Bump pm-changelog ([#82](https://github.com/unbraind/pm-rl/pull/82))
- Bump the pm-toolchain group with 2 updates ([#78](https://github.com/unbraind/pm-rl/pull/78))
- Bump @unbrained/pm-cli ([#73](https://github.com/unbraind/pm-rl/pull/73))
- Bump the dependencies group with 4 updates ([#72](https://github.com/unbraind/pm-rl/pull/72))
- Bump the pm-toolchain group across 1 directory with 3 updates ([#67](https://github.com/unbraind/pm-rl/pull/67))
- Bump the codeql-action group across 1 directory with 2 updates ([#53](https://github.com/unbraind/pm-rl/pull/53))
- Bump @babel/eslint-parser from 8.0.1 to 8.0.6 ([#45](https://github.com/unbraind/pm-rl/pull/45))
- Bump @babel/core from 8.0.1 to 8.0.6 ([#46](https://github.com/unbraind/pm-rl/pull/46))
- Bump jscpd from 5.2.0 to 5.3.0 ([#47](https://github.com/unbraind/pm-rl/pull/47))
- Bump @types/node from 26.5.1 to 26.6.1 ([#48](https://github.com/unbraind/pm-rl/pull/48))
- Bump eslint from 10.9.1 to 10.10.0 ([#37](https://github.com/unbraind/pm-rl/pull/37))
- Bump jscpd from 5.1.1 to 5.2.0 ([#39](https://github.com/unbraind/pm-rl/pull/39))
- Bump pm-changelog from 2026.9.6 to 2026.9.9 ([#40](https://github.com/unbraind/pm-rl/pull/40))
- Bump @types/node from 26.4.1 to 26.5.1 ([#38](https://github.com/unbraind/pm-rl/pull/38))
- Bump the codeql-action group with 2 updates ([#41](https://github.com/unbraind/pm-rl/pull/41))
- Bump @types/node from 26.4.0 to 26.4.1 ([#27](https://github.com/unbraind/pm-rl/pull/27))
- Bump jscpd from 5.0.16 to 5.1.1 ([#28](https://github.com/unbraind/pm-rl/pull/28))
- Bump @types/node from 26.2.0 to 26.4.0 ([#24](https://github.com/unbraind/pm-rl/pull/24))
- Bump eslint from 10.8.1 to 10.9.1 ([#23](https://github.com/unbraind/pm-rl/pull/23))
- Bump pm-changelog from 2026.8.17 to 2026.8.22 ([#22](https://github.com/unbraind/pm-rl/pull/22))

## 2026.7.31 - 2026-07-31

### Added

- Environment registration and versioning, immutable once referenced ([pm-rl-et5b](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-et5b.toon))
- Run lifecycle ingests NDJSON in bounded pm-rl/2 segments, reads pm-rl/1, and measures sustained storage ([pm-rl-dyho](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-dyho.toon))
- Explain learned policy suitability with portable replayable cards ([pm-rl-policycards](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-policycards.toon))
- Observe candidate policies safely before deployment ([pm-rl-shadow](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-shadow.toon))
- Enforce predeclared causal evaluation plans at promotion ([pm-rl-evalplans](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-evalplans.toon))
- Add Docker Compose execution for the durable process trainer contract ([pm-rl-mjo5](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-mjo5.toon))
- Train the bounded LM in external Compose jobs across recursive generations ([pm-rl-whrd](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-whrd.toon))
- Improve bounded training recipes over public tracker histories ([pm-rl-meta](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-meta.toon))
- Promote improver policies from their own outcome ledger ([pm-rl-rsi](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-rsi.toon))
- Lift the prefix learner's capacity bound: content-addressed checkpoint artifacts instead of the 4096-byte staging record ([pm-rl-a2zp](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-a2zp.toon))
- Train a history-prefix learner on the public tracker environment ([pm-rl-prefix](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-prefix.toon))
- Durable external process trainers with atomic resource reservations ([pm-rl-shgm](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-shgm.toon))
- System One decision-model calibration adapter for the recursive loop ([pm-rl-qhz2](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-qhz2.toon))
- Live acceptance: two tev1:4b generations through npm run test:live ([pm-rl-ip21](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-ip21.toon))
- Durable loop continuation: idempotent resume, controller lease, cancellation drills ([pm-rl-od32](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-od32.toon))
- Bounded LM trainer adapter for the recursive loop ([pm-rl-upe0](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-upe0.toon))
- Persisted bounded recursive self-improvement loop (pm rl loop run) ([pm-rl-hjg1](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-hjg1.toon))
- Execute deterministic bandit policy updates across promoted generations ([pm-rl-s44k](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-s44k.toon))
- Fail-closed statistically bounded promotion gate for the recursive loop ([pm-rl-gr7j](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-gr7j.toon))
- Sim-to-real transfer measurement and gap reporting ([pm-rl-06n6](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-06n6.toon))
- Sweep planning: expand a search space into independent child runs ([pm-rl-mqdb](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-mqdb.toon))
- Determinism receipts, and re-deriving them on demand ([pm-rl-dpug](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-dpug.toon))
- The fleet's own mandatory gates as the first sim-to-RL environment ([pm-rl-0cqg](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-0cqg.toon))
- Benchmarks and eval results with complete provenance ([pm-rl-tl1x](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-tl1x.toon))
- Leaderboard, and the two refusals it derives from the graph ([pm-rl-nzxt](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-nzxt.toon))
- pm rl compare: a metric diff with the config delta that explains it ([pm-rl-taj8](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-taj8.toon))
- pm rl invalidate: transitive result invalidation over the pm graph ([pm-rl-keet](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-keet.toon))
- pm rl lineage: the generation chain with each hop's promotion evidence and the invalidation frontier ([pm-rl-32a9](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-32a9.toon))
- The proxy-to-held-out gap is the reward-hacking signal, measured per generation and trended across the chain ([pm-rl-zav1](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-zav1.toon))
- An approved generation budget the loop cannot advance past on its own ([pm-rl-qix7](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-qix7.toon))
- Generation lineage: a policy generation is an item whose parent is the generation that produced its training data ([pm-rl-81oc](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-81oc.toon))
- Absorb pm 2026.8.7 merge and SDK contracts ([pm-rl-soik](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/features/pm-rl-soik.toon))

### Changed

- Adopt pm-github 2026.10.16: default-branch-safe gated sync and daily gated closeout PRs ([pm-rl-yb4q](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-yb4q.toon))
- Enable pm-github issue sync in the pm-rl tracker ([pm-rl-1bpz](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-1bpz.toon))

### Fixed

- Recover external decision receipts across the HTTP-to-PM commit window for idempotency-v1 endpoints ([pm-rl-9nlg](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-9nlg.toon))
- Enforce the configured statement coverage threshold in the package gate ([pm-rl-xiks](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-xiks.toon))
- Allow dependabot\[bot\] through the git identity audit ([pm-rl-niml](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-niml.toon))
- This repository has never produced a static analysis, because it runs no CodeQL workflow ([pm-rl-romb](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-romb.toon))
- pm-rl received no dependency updates at all, because it had no Dependabot configuration ([pm-rl-bjl7](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-bjl7.toon))
- The release workflow falls back to an unattested npm publish and exits zero ([pm-rl-t43i](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-t43i.toon))
- Decoding stdin chunk by chunk corrupts a multi-byte character split across a chunk boundary ([pm-rl-irmn](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-irmn.toon))
- Coverage gate diverges on the runner: readFileSync(0) on stdin throws EAGAIN locally but returns empty on the CI pipe ([pm-rl-avwn](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-avwn.toon))
- Resolve CodeRabbit round-2 findings on PR 16 ([pm-rl-weum](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-weum.toon))
- Remove ignored manifest metadata and adopt pm CLI/SDK 2026.8.20 ([pm-rl-tvo2](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-tvo2.toon))
- The tolerant lineage walk tolerated an unreadable body but not an unresolvable ancestor ([pm-rl-1f1h](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-1f1h.toon))
- Review round 15: a pre-lock budget seeded the receipt, and four traversal and parsing defects ([pm-rl-g3k0](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-g3k0.toon))
- A promoted generation could store a padded or blank approval identity, consuming none of the budget it was promoted under ([pm-rl-rayz](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-rayz.toon))
- Promotion budget reservation is a read-then-write race, so concurrent promotions can exceed the approved budget ([pm-rl-cnc0](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-cnc0.toon))
- A registered seed cannot parent any candidate, and the tests hide it by writing outside the command surface ([pm-rl-qdxu](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-qdxu.toon))
- Two promotion-path checks fail open on unreadable provenance ([pm-rl-izu1](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-izu1.toon))
- Three parse and arithmetic checks accept records the module is supposed to refuse ([pm-rl-dzqc](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-dzqc.toon))
- Invalidation does not propagate to descendants, and the test asserting that it does has no descendant ([pm-rl-6fb5](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-6fb5.toon))
- isEnvironmentInvalidated reports an edit for an environment that is absent, and the fence regex is duplicated five times ([pm-rl-o9dr](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-o9dr.toon))
- The budget-exhaustion path and the sorted-run traversal were both asserted vacuously ([pm-rl-82qw](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-82qw.toon))
- asString returns the untrimmed value, so a padded identity bypasses the contamination gate ([pm-rl-k5xd](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-k5xd.toon))
- Fix release publish-before-protected-main-push ordering ([pm-rl-wlj0](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-wlj0.toon))
- The shared script launcher skipped every gate it guarded when a path could not be resolved ([pm-rl-swa0](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-swa0.toon))
- Converge changelog generation and verification on replace mode ([pm-rl-yjqx](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-yjqx.toon))
- Resolve CodeRabbit PR 7 review findings across the release gates ([pm-rl-3tdy](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-3tdy.toon))
- Release bot identity was absent from the allowlist, so the first release would break the audit permanently ([pm-rl-rgt4](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-rgt4.toon))
- Release gate omits operational scripts, full-history identities, lint, and duplication ([pm-rl-zcqf](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-zcqf.toon))
- Make fallback-author coverage assert actual PM client wiring ([pm-rl-q7xw](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-q7xw.toon))
- Gate durable PM project health in CI on pm CLI 2026.8.6 ([pm-rl-e0vc](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-e0vc.toon))
- changelog:full and changelog:check use different projections ([pm-rl-mxe0](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-mxe0.toon))
- pm CLI 2026.8.6 exposes untested fallback-author branches under the exact coverage gate ([pm-rl-tqym](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/issues/pm-rl-tqym.toon))

### Security

- Consume the canonical attestation gate instead of carrying a copy of it ([pm-rl-dy0w](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-dy0w.toon))

### Other

- Metric series live in item history, never in an item body ([pm-rl-mpd9](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/decisions/pm-rl-mpd9.toon))
- 100/100/100 coverage and full docstring coverage for pm-rl ([pm-rl-fpon](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-fpon.toon))
- Gate recursive proposals with paired held-out baseline evidence ([pm-rl-baseline](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-baseline.toon))
- Certify pm-rl on PM CLI/SDK 2026.10.4 and consolidate pending dependency updates ([pm-rl-hncb](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-hncb.toon))
- Keep the HTTP receipt crash drill within its unchanged timeout ([pm-rl-bi4v](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-bi4v.toon))
- Auto-merge green Dependabot updates and group the pm toolchain into one daily PR ([pm-rl-3q1e](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-3q1e.toon))
- Certify pm CLI 2026.9.23 and adopt the guarded pm-ops merge-driver launcher ([pm-rl-nerp](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-nerp.toon))
- Certify pm CLI 2026.9.17 ([pm-rl-jlom](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-jlom.toon))
- pm-rl: an RL programme as tracked project data ([pm-rl-e20d](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/epics/pm-rl-e20d.toon))
- Certify pm CLI 2026.9.12 and the pm-ops 2026.9.11 auditor ([pm-rl-9e9f](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-9e9f.toon))
- Certify pm CLI 2026.9.10 and pick up the canonical auditor fixes the lockfile was holding back ([pm-rl-unhg](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-unhg.toon))
- Pin pm toolchain 2026.9.5 and refuse reminting reserved sweep identities ([pm-rl-q5ym](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-q5ym.toon))
- Converge the pinned pm-cli on 2026.8.31 and repair history hashes ([pm-rl-cfqp](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-cfqp.toon))
- Run the publish-attestation gate in release:check ([pm-rl-t9b1](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-t9b1.toon))
- Resolve CodeRabbit round-6 review findings on PR 16 ([pm-rl-wrwi](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-wrwi.toon))
- Resolve CodeRabbit round-3 review threads on PR 16 ([pm-rl-imux](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/tasks/pm-rl-imux.toon))
- Recursive self-improvement: a training loop whose every generation is tracked, gated, and invalidatable ([pm-rl-yi7j](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/epics/pm-rl-yi7j.toon))
- Refuse to rank the incomparable rather than warn about it ([pm-rl-p401](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/decisions/pm-rl-p401.toon))
- Promotion refuses on contamination rather than warning about it ([pm-rl-gyrj](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/decisions/pm-rl-gyrj.toon))
- Mark stale in_progress items as blocked to clear stale_in_progress health warning ([pm-rl-d3ve](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-d3ve.toon))
- The changelog heading records the day it was generated, so the gate fails every following day ([pm-rl-yxhe](https://github.com/unbraind/pm-rl/blob/main/.agents/pm/chores/pm-rl-yxhe.toon))
