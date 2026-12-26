import { fileURLToPath } from "node:url";
import { testCases, testDepth, testTime } from "./support/depth.ts";
/** Canonical SDK identities and complete callback failure paths on real non-git trackers. */
import assert from "node:assert/strict";
import { ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { mock, test } from "node:test";
import { clearTimeout, setTimeout } from "node:timers";
import { readHistoryEntries } from "@unbrained/pm-cli/sdk";
import { createExtensionTestHarness } from "@unbrained/pm-cli/sdk/testing";
import { getHistoryPath, createPmCliExpectedError, EXIT_CODE, isPmCliExpectedError, normalizeItemId, normalizeRawItemId } from "@unbrained/pm-cli/sdk/runtime";
import { acquireStateLock, canonicalIdentifier, canonicalItemIdentifier, canonicalProgrammeId, commitStateTransaction } from "../state-boundary.ts";
import extension, { registerGenerationCore, hashJson, resolveEvaluationPlan, evaluationComparison, loopLeaseLockId, loopProcessStartTime, processBirth, loopProcessIdentityIO, withRlController, runRlLoop, type JsonValue } from "../index.ts";
import { controllerCallback, controllerCallbackIO, executeProcessTrainer, processJobId, processStaging, readProcessJob, reserveProcessJob, transitionProcessJob, stopRetainedTrainer, stopTrainer, type ProcessInput, type TrainerPolicy } from "../process.ts";
import { allowance, configuration, processWorkspace, trainingInput } from "./fixtures/process-workspace.ts";
import { lmCollectBatch, parseLmLoopConfig } from "../lm.ts";
import { lmProcessInput } from "../process-lm.ts";
import { retryOwnedStop, waitForOwnedClose } from "../owned-stop.ts";
import { composeConfiguration, launchComposeTrainer, stopComposeTrainer } from "../compose.ts";

/** Hold both successful native leases until the competing acquisition has returned. */
async function contenders(root: string, left: string, right: string, same: boolean): Promise<void> {
  const results = await Promise.allSettled([left, right].map((id) => acquireStateLock(root, id, 60, "canonical-test", false, false, 0)));
  try {
    assert.equal(results.filter((result) => result.status === "fulfilled").length, same ? 1 : 2, `${left} / ${right}`);
    for (const result of results) if (result.status === "rejected") assert.ok(isPmCliExpectedError(result.reason));
  } finally { for (const result of results) if (result.status === "fulfilled") await result.value(); }
}

test("canonical identity property: 500 SDK variant pairs share exactly one lease or remain independent", { timeout: testTime(180000) }, async () => {
  const { pmRoot, root, client, coordinates, approval } = await processWorkspace();
  assert.equal(existsSync(join(root, ".git")), false);
  let seed = 0x107ca5e;
  const pool = ["Race", "prefix-Hyphen", "Évaluation", "e\u0301valuation", "Δ-run", "日本語", "under_score"];
  const sequences = testDepth(500);
  for (let index = 0; index < sequences; index += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const left = index === 0 ? "Race" : `${pool[seed % pool.length]}-${index}`;
    const right = index === 0 ? "race" : index % 3 === 0 ? left.normalize(index % 2 === 0 ? "NFC" : "NFD") : index % 3 === 1 ? `#${left.toUpperCase()}` : `${left}-other`;
    const expectedLeft = normalizeRawItemId(left); const expectedRight = normalizeRawItemId(right);
    await contenders(pmRoot, left, right, expectedLeft === expectedRight);
    assert.equal(canonicalIdentifier(left), expectedLeft); assert.equal(canonicalIdentifier(right), expectedRight);
    assert.equal(processStaging(pmRoot, left) === processStaging(pmRoot, right), expectedLeft === expectedRight);
    assert.equal(loopLeaseLockId(left) === loopLeaseLockId(right), expectedLeft === expectedRight);
  }
  const item = await client.create({ id: "Race", title: "Canonical native item", type: "Task" });
  for (const variant of ["Race", "race", "#RACE", "rl-RACE"]) {
    assert.equal((await client.get(variant)).item.id, item.item.id);
    assert.equal(canonicalItemIdentifier(variant, "rl"), normalizeItemId(variant, "rl"));
    assert.equal(await canonicalProgrammeId(client, variant), "race");
  }
  await contenders(pmRoot, loopLeaseLockId(await canonicalProgrammeId(client, "Race")), loopLeaseLockId(await canonicalProgrammeId(client, "rl-RACE")), true);
  // Strict round-one whitespace refusal remains in force, even when the SDK's permissive resolver would trim it.
  for (const variant of [" Race", "race ", "\tRace\r\n"]) {
    assert.equal(normalizeItemId(variant, "rl"), item.item.id);
    assert.throws(() => canonicalIdentifier(variant), (error) => isPmCliExpectedError(error) && error.context.code === "rl_identifier_invalid");
    await assert.rejects(canonicalProgrammeId(client, variant), isPmCliExpectedError);
  }
  const unresolved = { format: "pm-rl/evaluation-plan/1", candidate: "Race", incumbent: "#INCUMBENT", incumbent_version: "v1", population: "test", selection: "all", correlation_unit: "session", members: [{ id: "m", unit: "u" }], objective: "reward", objective_version: "v1", evaluation_context: "held-out", direction: "maximize", reward_bounds: [0, 1], criterion: { confidence: 0.95, minSamples: 1, effectThreshold: 0 }, stopping: { kind: "sequential", method: "hoeffding-alpha-spending/1", observations: 1, independent_units: 1, unit_order: ["u"], looks: [1], review: "#REVIEW" } };
  const plan = await resolveEvaluationPlan(client, unresolved);
  assert.equal(plan.candidate, normalizeItemId("Race", "rl"));
  assert.equal(evaluationComparison(plan), evaluationComparison(await resolveEvaluationPlan(client, { ...unresolved, candidate: "rl-race", incumbent: "rl-incumbent", stopping: { ...unresolved.stopping, review: "rl-review" } })));
  let applied = 0;
  for (const transactionId of ["Case-Journal", "case-journal"]) await commitStateTransaction({ pmRoot, transactionId, author: "canonical-test", steps: [{ id: transactionId === "Case-Journal" ? "Apply" : "apply",
    inspect: async () => ({ state: (await client.get(item.item.id)).item.priority === 1 ? "applied" : "pending" }),
    apply: async () => { applied += 1; await client.update(item.item.id, { priority: 1 }); }, compensate: async () => undefined,
  }] });
  assert.equal(applied, 1); assert.equal((await client.get(item.item.id)).item.priority, 1);
  const input = trainingInput(); const jobId = processJobId(input);
  const reserved = await reserveProcessJob(client, coordinates, jobId.toUpperCase(), input, approval, allowance);
  assert.deepEqual(await reserveProcessJob(client, coordinates, `#rl-${jobId.toUpperCase()}`, input, approval, allowance), reserved);
  assert.equal((await readProcessJob(client, `rl-${jobId.toUpperCase()}`))!.id, jobId);
  assert.equal(JSON.parse(String((await client.get(jobId, { full: true })).item.body)).id, jobId);
  console.log(JSON.stringify({ canonical_sequences: sequences, sdk_unicode_equivalence: normalizeRawItemId("É") === normalizeRawItemId("E\u0301"), whitespace: "strict-refusal" }));
});

test("Race/race controllers cannot force-claim the same seed concurrently", { timeout: testTime(120000) }, async () => {
  const { client, coordinates, approval } = await processWorkspace();
  const config = { ...JSON.parse(readFileSync(new URL("../examples/loop-bandit.json", import.meta.url), "utf8")) as Record<string, JsonValue>, max_generations: 1 };
  let ready!: () => void; let release!: () => void;
  const started = new Promise<void>((resolve) => { ready = resolve; }); const held = new Promise<void>((resolve) => { release = resolve; });
  const running = runRlLoop(client, coordinates, { id: "Race", approval, config, async onPhase() { ready(); await held; throw new Error("bounded test pause"); } }).then(() => null, (error: unknown) => error);
  await started;
  try {
    const before = await client.get("race-seed", { full: true });
    await assert.rejects(runRlLoop(client, { ...coordinates, author: "competing-controller" }, { id: "race", approval, config }),
      (error) => isPmCliExpectedError(error) && error.context.code === "loop_controller_active");
    assert.deepEqual(await client.get("race-seed", { full: true }), before);
  } finally { release(); assert.match(String(await running), /bounded test pause/); }
});

test("callback wrapper observes synchronous and asynchronous failures in every callback family", async () => {
  for (const name of ["stdout", "stderr", "error", "close", "stdin", "poll", "timer", "abort", "heartbeat", "signal"]) {
    const failures: unknown[] = [];
    controllerCallback(name, (error) => { failures.push(error); }, () => { throw new Error(name); })();
    controllerCallback(name, (error) => { failures.push(error); }, async () => { throw new Error(name); })();
    await new Promise<void>((resolve) => { setImmediate(resolve); });
    assert.equal(failures.length, 2);
  }
  assert.doesNotThrow(() => controllerCallback("throwing-sink", () => { throw new Error("sink"); }, () => { throw new Error("operation"); })());
});

test("actual CLI signal callback failures cancel cleanly and remove owned signal handlers", async () => {
  for (const fault of [true, false]) {
    const { pmRoot, root, client, approval } = await processWorkspace();
    const file = join(root, "programme.json"); writeFileSync(file, readFileSync(new URL("../examples/loop-bandit.json", import.meta.url)));
    const harness = await createExtensionTestHarness(extension, { name: "pm-rl", capabilities: ["commands", "hooks", "schema"] });
    const before = [process.listenerCount("SIGINT"), process.listenerCount("SIGTERM")];
    let injected = false;
    controllerCallbackIO.before = (site) => { if (site === "callback.signal") { injected = true; if (fault) throw new Error("injected signal callback failure"); } };
    const register = process.once.bind(process);
    const dispatch = mock.method(process, "once", (name: string | symbol, listener: (...args: unknown[]) => void) => {
      const result = register(name, listener);
      if (name === "SIGTERM" && new Error().stack?.includes("installCancellationSignals")) listener();
      return result;
    });
    try {
      await assert.rejects(harness.runCommand({ command: "rl loop run", pmRoot, args: ["Signal-Callback"], options: { file, approval }, global: { author: "process-test" } }), (error) => isPmCliExpectedError(error) && error.context.code === "loop_cancelled");
      assert.ok(injected);
      assert.equal((await client.get("signal-callback-seed", { full: true })).item.assignee, undefined);
      assert.ok((await client.comments("signal-callback-seed")).comments.some((entry) => entry.text.includes("cancellation recorded")));
      assert.deepEqual(readdirSync(join(pmRoot, "locks")), []);
      assert.deepEqual([process.listenerCount("SIGINT"), process.listenerCount("SIGTERM")], before);
    } finally { dispatch.mock.restore(); controllerCallbackIO.before = () => undefined; }
  }
});

test("callback fault matrix reaps real children and settles each reservation once", { timeout: testTime(600000) }, async (t) => {
  const budget = { training_steps: 1000, wall_ms: 5000000, storage_bytes: 100000000, compute_units: 1000000, tokens: 0 };
  let { pmRoot, root, client, coordinates, approval } = await processWorkspace(budget);
  const input = trainingInput(); const adapter = { kind: "process-bandit", allowance: { ...allowance, wall_ms: 60000 } } as const;
  const fixture = fileURLToPath(new URL("./fixtures/process-trainer.ts", import.meta.url));
  const sites = new Set<string>(); let count = 0;
  let outside = join(root, "outside"); mkdirSync(outside); let tripwire = join(outside, "sentinel"); writeFileSync(tripwire, "unchanged");
  const unhandled: unknown[] = []; const monitor = (error: unknown): void => { unhandled.push(error); };
  process.on("uncaughtExceptionMonitor", monitor); process.on("unhandledRejection", monitor);
  try {
    controllerCallbackIO.before = (site) => { sites.add(site); };
    await executeProcessTrainer(client, coordinates, input, approval, adapter, undefined, [process.execPath, fixture, "callback-good", "baseline"]);
    controllerCallbackIO.before = () => undefined;
    const operations = [...sites].filter((site) => !site.startsWith("callback.")).sort();
    assert.ok(operations.includes("stderr.path") && operations.includes("stdout.read") && operations.includes("poll.staging.list"));
    const cases = [...operations, "callback.stdout", "callback.stderr", "callback.close", "callback.poll", "callback.timer", "callback.abort", "failure.kill", "failure.kill-all", "review.symlink", "child.symlink"]
      .flatMap((site) => (site.endsWith("symlink") ? ["symlink"] : ["EACCES", "ENOSPC", "ENOENT", "EISDIR", "statePath"]).map((code) => ({ site, code })));
    for (const { site, code } of testCases(cases, ({ site, code }) => [`site:${site}`, `code:${code}`])) {
        await t.test(`${site}/${code}`, async () => {
        count += 1; let injected = false;
        // Bound tracker size without deleting any accounting evidence or replacing the real SDK.
        if (count % 10 === 0) {
          ({ pmRoot, root, client, coordinates, approval } = await processWorkspace(budget));
          outside = join(root, "outside"); mkdirSync(outside); tripwire = join(outside, "sentinel"); writeFileSync(tripwire, "unchanged");
        }
        const cancellation = new AbortController();
        const command = [process.execPath, fixture, site === "child.symlink" ? "callback-symlink" : "callback-good", site === "child.symlink" ? tripwire : String(count)];
        const id = processJobId(input, command); const directory = processStaging(pmRoot, id);
        controllerCallbackIO.before = (current) => {
          if (site === "callback.abort" && current === "callback.timer" && !cancellation.signal.aborted) cancellation.abort();
          if (site.startsWith("failure.kill") && current === "stderr.path") throw new Error("force cleanup");
          const target = site === "review.symlink" ? "stderr.path" : site === "failure.kill-all" ? "failure.kill" : site;
          if (current !== target || (injected && site !== "failure.kill-all")) return;
          injected = true;
          if (site === "review.symlink") { symlinkSync(tripwire, join(directory, "stderr.log")); return; }
          throw Object.assign(new Error(`Injected ${code} at ${site}`), { code });
        };
        await assert.rejects(executeProcessTrainer(client, coordinates, input, approval, adapter, cancellation.signal, command), isPmCliExpectedError);
        controllerCallbackIO.before = () => undefined;
        assert.ok(injected || site === "child.symlink", `unreached ${site}`);
        const job = (await readProcessJob(client, id))!; assert.equal(job.state, site === "callback.abort" ? "cancelled" : "failed"); assert.equal(job.settled, true);
        const native = await client.get(id, { full: true });
        const history = await readHistoryEntries(getHistoryPath(pmRoot, native.item.id), native.item.id);
        assert.equal(history.filter((entry) => entry.patch.some((patch) => patch.path === "/body" && "value" in patch && typeof patch.value === "string" && (patch.value.includes('"state":"failed"') || patch.value.includes('"state":"cancelled"')))).length, 1);
        const runner = JSON.parse(readFileSync(join(directory, "runner.json"), "utf8")) as { pid: number };
        assert.throws(() => process.kill(runner.pid, 0), { code: "ESRCH" });
        assert.deepEqual(readdirSync(join(pmRoot, "locks")), []);
        assert.equal(readFileSync(tripwire, "utf8"), "unchanged"); assert.deepEqual(readdirSync(outside), ["sentinel"]);
        const saved = await client.get(id, { full: true });
        await assert.rejects(executeProcessTrainer(client, coordinates, input, approval, adapter, undefined, command));
        assert.deepEqual(await client.get(id, { full: true }), saved);
        if (count % 20 === 0) console.log(JSON.stringify({ fault_cases_verified: count }));
        });
    }
    assert.deepEqual(unhandled, []); console.log(JSON.stringify({ callback_operation_sites: operations, fault_cases: count, unhandled: unhandled.length }));
  } finally { controllerCallbackIO.before = () => undefined; process.removeListener("uncaughtExceptionMonitor", monitor); process.removeListener("unhandledRejection", monitor); }
});


test("heartbeat callback failures retain a terminal audit and release the owned claim and lease", async () => {
  const { client, coordinates, approval, pmRoot } = await processWorkspace();
  const interval = globalThis.setInterval;
  const clock = mock.method(globalThis, "setInterval", (callback: () => void, milliseconds?: number) => interval(callback, milliseconds === 20000 ? 25 : milliseconds));
  let injected = false;
  controllerCallbackIO.before = (site) => { if (site === "callback.heartbeat" && !injected) { injected = true; throw new Error("injected heartbeat failure"); } };
  const config = { ...JSON.parse(readFileSync(new URL("../examples/loop-bandit.json", import.meta.url), "utf8")) as Record<string, JsonValue>, max_generations: 1 };
  try {
    await assert.rejects(runRlLoop(client, coordinates, { id: "Heartbeat", approval, config }), (error) => isPmCliExpectedError(error) && error.context.code === "loop_callback_failed");
    assert.ok(injected);
    assert.equal((await client.get("heartbeat-seed", { full: true })).item.assignee, undefined);
    const notes = await client.comments("heartbeat-seed");
    assert.equal(notes.comments.filter((entry) => entry.text.includes("terminal callback failure")).length, 1);
    assert.deepEqual(readdirSync(join(pmRoot, "locks")), []);
    const outer = await processWorkspace(); const outerFault = { injected: false };
    controllerCallbackIO.before = (site) => { if (site === "callback.heartbeat" && !outerFault.injected) { outerFault.injected = true; throw new Error("outer heartbeat failure"); } };
    const comments = outer.client.comments.bind(outer.client); let lost = false;
    outer.client.comments = (async (...args: Parameters<typeof outer.client.comments>) => {
      const result = await comments(...args);
      if (args[1]?.add?.includes("terminal callback failure")) { lost = true; throw new Error("lost terminal audit response"); }
      return result;
    }) as typeof outer.client.comments;
    await assert.rejects(withRlController(outer.client, outer.coordinates, { id: "Heartbeat-Outer", approval: outer.approval, recoveryCommand: "resume outer" }, new AbortController().signal, async (step) => {
      await new Promise<void>((resolve) => { setTimeout(resolve, 75); });
      await step("check", {}, async () => ({}));
    }), (error) => isPmCliExpectedError(error) && error.context.code === "loop_callback_failed");
    assert.ok(outerFault.injected && lost);
    assert.equal((await comments(outer.approval)).comments.filter((entry) => entry.text.includes("terminal callback failure")).length, 1);
    assert.deepEqual(readdirSync(join(outer.pmRoot, "locks")), []);
  } finally { controllerCallbackIO.before = () => undefined; clock.mock.restore(); }
});

test("recovery stops only the exact live trainer birth identity and awaits native reaping", async () => {
  const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"]);
  await once(child, "spawn");
  const closed = once(child, "close");
  try {
    const identity = loopProcessStartTime(child.pid!); assert.ok(identity);
    await stopTrainer(child.pid!, `${identity}-foreign`); assert.equal(process.kill(child.pid!, 0), true);
    // Linux reads /proc; other platforms ask ps or PowerShell through exec. Fail both for this child only.
    const { read: identityRead, exec: identityExec } = loopProcessIdentityIO;
    Object.assign(loopProcessIdentityIO, {
      read: (file: string) => { if (file === `/proc/${child.pid}/stat`) throw new Error("Child identity unavailable"); return identityRead(file); },
      exec: (file: string, args: string[]) => { if (args.some((arg) => arg.includes(String(child.pid)))) throw new Error("Child identity unavailable"); return identityExec(file, args); },
    });
    try { await assert.rejects(stopTrainer(child.pid!, identity), (error: unknown) => isPmCliExpectedError(error) && error.context.code === "process_stop_failed"); }
    finally { Object.assign(loopProcessIdentityIO, { read: identityRead, exec: identityExec }); }
    assert.equal(process.kill(child.pid!, 0), true);
    // A stepped clock moves the Linux boot time by whole seconds after the birth was recorded; the child is still the same.
    const birth = processBirth(child.pid!); const recorded = birth === null ? identity : new Date(Date.parse(identity) - 2000).toISOString();
    if (birth !== null) for (const other of [birth.replace(/\d+$/u, (tick) => String(Number(tick) - 200)), birth.replace(/^./u, (digit) => digit === "0" ? "1" : "0")]) {
      await stopTrainer(child.pid!, identity, other); assert.equal(process.kill(child.pid!, 0), true, "a process that reuses the PID is never killed");
    }
    await stopTrainer(child.pid!, recorded, birth); assert.equal((await closed)[1], "SIGKILL");
  } finally { if (child.exitCode === null && child.signalCode === null) { child.kill("SIGKILL"); await closed; } }
});

test("a false native stop result and emitted error cannot recurse or bypass reaping", async () => {
  const { client, coordinates, approval, pmRoot } = await processWorkspace(); const input = trainingInput();
  const command = [process.execPath, fileURLToPath(new URL("./fixtures/process-trainer.ts", import.meta.url)), "callback-good", "false-stop"];
  const native = ChildProcess.prototype.kill; let calls = 0;
  const stop = mock.method(ChildProcess.prototype, "kill", function (this: ChildProcess, signal?: NodeJS.Signals | number): boolean {
    calls += 1;
    if (calls === 1) {
      this.emit("error", Object.assign(new Error("transient native stop failure"), { code: "EACCES" }));
      this.emit("error", Object.assign(new Error("repeated native stop failure"), { code: "EACCES" }));
      return false;
    }
    return native.call(this, signal);
  });
  controllerCallbackIO.before = (site) => { if (site === "stderr.path") throw new Error("diagnostic failure"); };
  try {
    await assert.rejects(executeProcessTrainer(client, coordinates, input, approval, { kind: "process-bandit", allowance }, undefined, command), isPmCliExpectedError);
    assert.equal(calls, 1, "fallback uses the owned native PID instead of recursively dispatching stop errors");
    const job = (await readProcessJob(client, processJobId(input, command)))!; assert.equal(job.settled, true); assert.equal(job.state, "failed");
    const runner = JSON.parse(readFileSync(join(processStaging(pmRoot, job.id), "runner.json"), "utf8")) as { pid: number };
    assert.throws(() => process.kill(runner.pid, 0), { code: "ESRCH" }); assert.deepEqual(readdirSync(join(pmRoot, "locks")), []);
  } finally { controllerCallbackIO.before = () => undefined; stop.mock.restore(); }
});

test("owned child cleanup retries beyond three failures and settles persistent failures without latching", { timeout: testTime(120000) }, async (t) => {
  for (const persistent of [false, true]) await t.test(persistent ? "bounded final failure" : "three transient native failures", async () => {
    const { client, coordinates, approval, pmRoot } = await processWorkspace(); const input = trainingInput();
    const command = [process.execPath, fileURLToPath(new URL("./fixtures/process-trainer.ts", import.meta.url)), "callback-long", String(persistent)];
    const nativeChildKill = ChildProcess.prototype.kill; const nativeKill = process.kill.bind(process);
    let attempts = 0; let pid: number | undefined; let child: ChildProcess | undefined;
    const unhandled: unknown[] = []; const monitor = (error: unknown): void => { unhandled.push(error); };
    process.on("uncaughtExceptionMonitor", monitor); process.on("unhandledRejection", monitor);
    /** Fail real native stop dispatches while leaving liveness checks and SDK leases intact. */
    const fail = (): boolean => { attempts += 1; return persistent || attempts <= 3; };
    const childKill = mock.method(ChildProcess.prototype, "kill", function (this: ChildProcess, signal?: NodeJS.Signals | number): boolean {
      if (signal === "SIGKILL") { child = this; pid = this.pid; if (fail()) throw Object.assign(new Error("Transient child stop failure"), { code: "EACCES" }); }
      return nativeChildKill.call(this, signal);
    });
    const processKill = mock.method(process, "kill", (target: number, signal?: NodeJS.Signals | number): true => {
      if (signal === "SIGKILL") { pid = target; if (fail()) throw Object.assign(new Error("Transient PID stop failure"), { code: "EACCES" }); }
      return nativeKill(target, signal);
    });
    controllerCallbackIO.before = (site) => { if (site === "stderr.path") throw new Error("Require owned-child cleanup"); };
    const operation = executeProcessTrainer(client, coordinates, input, approval, { kind: "process-bandit", allowance }, undefined, command);
    const observed = operation.then(() => ({ ok: true, error: undefined }), (error: unknown) => ({ ok: false, error }));
    let deadline: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([observed, new Promise<undefined>((done) => { deadline = setTimeout(() => done(undefined), testTime(8000)); })]);
      assert.notEqual(result, undefined, "cleanup must settle after bounded retries rather than latch after three failures");
      assert.equal(result!.ok, false);
      assert.ok(isPmCliExpectedError(result!.error) && result!.error.context.code === (persistent ? "process_stop_failed" : "process_callback_failed"));
      assert.ok(attempts >= 4); assert.ok(attempts <= 12); assert.ok(pid !== undefined);
      const job = (await readProcessJob(client, processJobId(input, command)))!;
      assert.equal(job.state, "failed"); assert.equal(job.settled, true);
      if (persistent) { assert.equal(job.outcome, "process_stop_failed"); assert.equal(job.cleanup?.code, "cleanup_failed"); assert.equal(nativeKill(pid, 0), true); }
      else assert.throws(() => nativeKill(pid!, 0), { code: "ESRCH" });
      for (const key of ["training_steps", "wall_ms", "compute_units", "tokens"] as const) assert.ok(job.charge[key] >= allowance[key]);
      const native = await client.get(job.id, { full: true });
      const history = await readHistoryEntries(getHistoryPath(pmRoot, native.item.id), native.item.id);
      assert.equal(history.filter((entry) => entry.patch.some((patch) => patch.path === "/body" && "value" in patch && typeof patch.value === "string" && patch.value.includes('"state":"failed"'))).length, 1);
      assert.deepEqual(readdirSync(join(pmRoot, "locks")), []); assert.deepEqual(unhandled, []);
    } finally {
      clearTimeout(deadline);
      controllerCallbackIO.before = () => undefined; childKill.mock.restore(); processKill.mock.restore();
      if (pid !== undefined) {
        try {
          nativeKill(pid, 0); child?.ref(); const closed = child === undefined ? undefined : once(child, "close");
          nativeKill(pid, "SIGKILL"); await closed;
        } catch (error) { assert.equal((error as NodeJS.ErrnoException).code, "ESRCH"); }
      }
      await observed;
      assert.deepEqual(unhandled, []);
      process.removeListener("uncaughtExceptionMonitor", monitor); process.removeListener("unhandledRejection", monitor);
    }
  });
});

test("owned stop retry bounds handle false returns, thrown errors, permanent refusals and missing close acknowledgements", async () => {
  for (const [pid, start] of [[0, "birth"], [-1, "birth"], [Infinity, "birth"], [1.5, "birth"], [2147483648, "birth"], [1, ""], [1, "a".repeat(513)], [1, null]] as const) await assert.rejects(stopTrainer(pid, start as string), (error: unknown) => isPmCliExpectedError(error) && error.context.code === "process_job_drift");
  let attempts = 0;
  assert.equal(await retryOwnedStop(() => { attempts += 1; return attempts > 3; }), true); assert.equal(attempts, 4);
  attempts = 0; assert.equal(await retryOwnedStop(() => { attempts += 1; return false; }), false); assert.equal(attempts, 6);
  for (const code of ["EACCES", "ENOSPC", "ENOENT", "EISDIR"]) {
    attempts = 0;
    assert.equal(await retryOwnedStop(() => { attempts += 1; if (attempts <= 3) throw Object.assign(new Error("Transient"), { code }); }), true);
    assert.equal(attempts, 4);
  }
  const foreign = new Error("Foreign identity");
  await assert.rejects(retryOwnedStop(() => { throw foreign; }, () => true), (error) => error === foreign);
  assert.equal(await waitForOwnedClose(Promise.resolve()), true);
  assert.equal(await waitForOwnedClose(new Promise(() => {})), false);
});

test("cleanup exhaustion fault matrix observes native detach, identity and close failures", async (t) => {
  for (const mode of ["stdin", "stdout", "stderr", "unref", "identity", "identity-exit", "runner", "false-success", "close-lost", "close-deferred"] as const) await t.test(mode, async () => {
    const { client, coordinates, approval, pmRoot } = await processWorkspace(); const input = trainingInput();
    const command = [process.execPath, fileURLToPath(new URL("./fixtures/process-trainer.ts", import.meta.url)), mode === "identity-exit" ? "empty" : "callback-long", mode];
    const nativeChildKill = ChildProcess.prototype.kill; const nativeKill = process.kill.bind(process); const nativeEmit = ChildProcess.prototype.emit; const identityRead = loopProcessIdentityIO.read;
    let child: ChildProcess | undefined; let pid: number | undefined; let deferred: unknown[] | undefined; let injected = false;
    if (mode === "identity" || mode === "identity-exit" || mode === "runner") Object.assign(loopProcessIdentityIO, { read: (file: string) => {
      if (/^\/proc\/\d+\/stat$/.test(file) && file !== `/proc/${process.pid}/stat`) {
        if (mode === "identity" || mode === "identity-exit") throw new Error("Child identity unavailable");
        if (!injected) { mkdirSync(join(processStaging(pmRoot, processJobId(input, command)), "runner.json")); injected = true; }
      }
      return identityRead(file);
    } });
    const emit = mock.method(ChildProcess.prototype, "emit", function (this: ChildProcess, event: string | symbol, ...args: unknown[]): boolean {
      if (this === child && event === "close" && (mode === "close-lost" || mode === "close-deferred")) { deferred = args; return true; }
      return nativeEmit.call(this, event, ...args);
    });
    const childKill = mock.method(ChildProcess.prototype, "kill", function (this: ChildProcess, signal?: NodeJS.Signals | number): boolean {
      if (signal !== "SIGKILL") return nativeChildKill.call(this, signal);
      child = this; pid = this.pid;
      if (mode === "false-success") { injected = true; return true; }
      if (mode === "close-lost" || mode === "close-deferred") {
        if (mode === "close-deferred") { const destroy = this.stdin!.destroy; this.stdin!.destroy = function (error?: Error) { if (deferred !== undefined) { injected = true; nativeEmit.call(child!, "close", ...deferred); return this; } return destroy.call(this, error); }; }
        injected = true; return nativeChildKill.call(this, signal);
      }
      if (mode === "unref") { const unref = this.unref.bind(this); this.unref = () => { unref(); injected = true; throw new Error("Unref failed"); }; }
      if (mode === "stdin" || mode === "stdout" || mode === "stderr") this[mode]!.destroy = () => { injected = true; throw new Error("Detach failed"); };
      throw Object.assign(new Error("Native stop failure"), { code: "EACCES" });
    });
    const processKill = mock.method(process, "kill", (target: number, signal?: NodeJS.Signals | number): true => {
      if (signal === "SIGKILL") { pid = target; throw Object.assign(new Error("Native PID failure"), { code: "EACCES" }); }
      return nativeKill(target, signal);
    });
    controllerCallbackIO.before = (site) => { if (site === "stderr.path") throw new Error("Require cleanup"); };
    try {
      let retained: ReturnType<typeof createPmCliExpectedError> | undefined;
      await assert.rejects(executeProcessTrainer(client, coordinates, input, approval, { kind: "process-bandit", allowance }, undefined, command), (error: unknown) => {
        assert.ok(isPmCliExpectedError(error)); assert.equal(error.context.code, mode === "close-deferred" ? "process_callback_failed" : "process_stop_failed");
        if (mode === "identity" || mode === "identity-exit" || mode === "runner") { assert.equal(error.exitCode, 4); assert.equal((error.context as typeof error.context & { retained_child_handle: boolean }).retained_child_handle, true); assert.equal((error.context as typeof error.context & { pid: number }).pid, pid); retained = error; }
        return true;
      });
      if (retained !== undefined) {
        const unref = mock.method(child!, "unref", () => { assert.fail("unidentified child must remain owned"); });
        try {
          const refuses = (error: unknown): boolean => isPmCliExpectedError(error) && error.context.code === "process_stop_failed" && error.exitCode === 4;
          processKill.mock.restore();
          await assert.rejects(stopRetainedTrainer(createPmCliExpectedError("Unregistered recovery", { exitCode: 4, context: retained.context })), refuses);
          assert.equal(nativeKill(pid!, 0), true, "copied diagnostics cannot select a live handle");
          await assert.rejects(stopRetainedTrainer(retained), refuses);
          const falseAck = mock.method(child!, "kill", () => true);
          try { await assert.rejects(stopRetainedTrainer(retained), refuses); }
          finally { falseAck.mock.restore(); delete (child as unknown as { kill?: unknown }).kill; }
          childKill.mock.restore(); processKill.mock.restore();
          if (mode === "identity") await stopRetainedTrainer(retained);
          else {
            let stopping: Promise<void> | undefined;
            child!.once("exit", () => { stopping = stopRetainedTrainer(retained!); });
            const closed = once(child!, "close");
            if (mode === "identity-exit") child!.stdin!.end(); else nativeKill(pid!, "SIGKILL");
            await closed; await stopping;
          }
          assert.throws(() => nativeKill(pid!, 0), { code: "ESRCH" });
          await stopRetainedTrainer(retained);
        } finally { unref.mock.restore(); }
      }
      const job = (await readProcessJob(client, processJobId(input, command)))!; assert.equal(job.state, "failed"); assert.equal(job.settled, true); assert.deepEqual(readdirSync(join(pmRoot, "locks")), []);
      assert.ok(injected || mode === "identity" || mode === "identity-exit");
    } finally {
      controllerCallbackIO.before = () => undefined; Object.assign(loopProcessIdentityIO, { read: identityRead }); childKill.mock.restore(); processKill.mock.restore(); emit.mock.restore();
      if (child !== undefined) for (const stream of [child.stdin, child.stdout, child.stderr]) if (stream !== null) delete (stream as unknown as { destroy?: unknown }).destroy;
      if (pid !== undefined) { try { nativeKill(pid, 0); child!.ref(); const closed = once(child!, "close"); nativeKill(pid, "SIGKILL"); await closed; } catch (error) { assert.equal((error as NodeJS.ErrnoException).code, "ESRCH"); } }
    }
  });
});

test("container cleanup retries transient failures, bounds persistent failures and never switches to a successor identity", async (t) => {
  for (const mode of ["transient", "persistent", "successor", "missing-after-observation"] as const) await t.test(mode, async () => {
    const { root } = await processWorkspace(); const directory = join(root, "staging"); const bin = join(root, "bin"); mkdirSync(directory); mkdirSync(bin);
    const image = `sha256:${"a".repeat(64)}`; const id = `process-${"b".repeat(64)}`;
    const limits = { kind: "compose-lm", image, allowance, memory_bytes: 67108864, cpus: 1 } as const;
    writeFileSync(join(directory, "compose.json"), JSON.stringify(composeConfiguration(image, limits)));
    const state = join(root, "calls.json"); writeFileSync(state, JSON.stringify({ removals: 0, down: 0, foreignRemovals: 0 }));
    const script = `#!${process.execPath}\nimport fs from 'node:fs'; const file=${JSON.stringify(state)}; const mode=${JSON.stringify(mode)}; const s=JSON.parse(fs.readFileSync(file,'utf8')); const a=process.argv.slice(2); let status=0; if(a[0]==='container'&&a[1]==='ls') console.log(mode==='successor'&&s.removals>0?'foreign-container':mode==='transient'&&s.removals>=4?'':'owned-container'); if(a[1]==='inspect') console.log(JSON.stringify({memory_bytes:67108864,nano_cpus:1000000000,oom_killed:false,exit_code:0,network:'none',user:'65534:65534'})); if(a[1]==='rm'){if(mode==='missing-after-observation'){fs.unlinkSync(${JSON.stringify(join(directory, 'compose.json'))});status=1;}s.removals++; if(a.includes('foreign-container'))s.foreignRemovals++; if(mode==='persistent'||mode==='successor'||s.removals<=3)status=1;} if(a.includes('down')){s.down++;if(s.down===1)status=1;} fs.writeFileSync(file,JSON.stringify(s));if(status)console.error('retained cleanup diagnostic');process.exit(status);\n`;
    writeFileSync(join(bin, "docker"), script, { mode: 0o755 }); const previous = process.env.PATH; process.env.PATH = `${bin}${delimiter}${previous}`;
    try {
      if (mode === "transient") { await stopComposeTrainer(directory, id, image, "test", limits); assert.ok(existsSync(join(directory, "compose-stop.json"))); }
      else await assert.rejects(stopComposeTrainer(directory, id, image, "test", limits), (error: unknown) => isPmCliExpectedError(error) && error.context.code === (mode === "persistent" ? "process_stop_failed" : "process_job_drift") && (mode !== "persistent" || /retained cleanup diagnostic/.test(error.message)));
      const calls = JSON.parse(readFileSync(state, "utf8")) as { removals: number; down: number; foreignRemovals: number };
      assert.equal(calls.foreignRemovals, 0); assert.equal(calls.removals, mode === "transient" ? 4 : mode === "persistent" ? 6 : 1);
      if (mode === "missing-after-observation") assert.equal(existsSync(join(directory, "compose-stop.json")), false);
      if (mode === "transient") {
        assert.equal(calls.down, 2); const receipt = readFileSync(join(directory, "compose-stop.json"), "utf8");
        await stopComposeTrainer(directory, id, image, "retry", limits);
        assert.equal(readFileSync(join(directory, "compose-stop.json"), "utf8"), receipt, "a completed stop receipt remains immutable on retry");
        unlinkSync(join(directory, "compose-stop.json")); writeFileSync(join(directory, "compose.json"), JSON.stringify(composeConfiguration(image)));
        await stopComposeTrainer(directory, id, image, "without-limits");
        assert.equal("resources" in JSON.parse(readFileSync(join(directory, "compose-stop.json"), "utf8")), false);
      }
    } finally { if (previous === undefined) delete process.env.PATH; else process.env.PATH = previous; }
  });
});

test("primitive callback faults remain failures after successful close and settle once", async (t) => {
  const budget = { training_steps: 100, wall_ms: 1000000, storage_bytes: 10000000, compute_units: 100000, tokens: 0 };
  let w = await processWorkspace(budget); let count = 0;
  const values: unknown[] = [undefined, null, false, 0, NaN, Infinity, -Infinity, "bare failure", Symbol("opaque")];
  const input = trainingInput(); const fixture = fileURLToPath(new URL("./fixtures/process-trainer.ts", import.meta.url));
  const unhandled: unknown[] = []; const monitor = (error: unknown): void => { unhandled.push(error); };
  process.on("uncaughtExceptionMonitor", monitor); process.on("unhandledRejection", monitor);
  try {
    for (const site of ["stderr.path", "callback.close"]) for (const [index, value] of values.entries()) {
      await t.test(`${site}/${index}`, async () => {
        if (++count % 4 === 0) w = await processWorkspace(budget);
        let injected = false;
        controllerCallbackIO.before = (current) => { if (current === site && !injected) { injected = true; throw value; } };
        const command = [process.execPath, fixture, "callback-good", `primitive-${count}`]; const id = processJobId(input, command);
        await assert.rejects(executeProcessTrainer(w.client, w.coordinates, input, w.approval, { kind: "process-bandit", allowance: { ...allowance, wall_ms: 60000 } }, undefined, command), (error) => isPmCliExpectedError(error) && error.context.code === "process_callback_failed" && typeof error.context.required === "string");
        assert.ok(injected); controllerCallbackIO.before = () => undefined;
        const job = (await readProcessJob(w.client, id))!; assert.equal(job.state, "failed"); assert.equal(job.settled, true);
        const native = await w.client.get(id, { full: true });
        const history = await readHistoryEntries(getHistoryPath(w.pmRoot, native.item.id), native.item.id);
        assert.equal(history.filter((entry) => entry.patch.some((patch) => patch.path === "/body" && "value" in patch && typeof patch.value === "string" && patch.value.includes('"state":"failed"'))).length, 1);
        const runner = JSON.parse(readFileSync(join(processStaging(w.pmRoot, id), "runner.json"), "utf8")) as { pid: number };
        assert.throws(() => process.kill(runner.pid, 0), { code: "ESRCH" }); assert.deepEqual(readdirSync(join(w.pmRoot, "locks")), []);
      });
    }
    assert.deepEqual(unhandled, []); console.log(JSON.stringify({ primitive_fault_cases: count, unhandled: unhandled.length }));
  } finally { controllerCallbackIO.before = () => undefined; process.removeListener("uncaughtExceptionMonitor", monitor); process.removeListener("unhandledRejection", monitor); }
});


test("coverage: preflight and both optional durable receipt reads propagate native document failures", async () => {
  for (const boundary of ["generation", "receipt-first", "receipt-second"] as const) {
    const w = await processWorkspace(); const id = `rl-native-${boundary}`, key = boundary === "generation" ? id : `${id}-step-result`;
    const folder = boundary === "generation" ? "generations" : "decisions";
    if (boundary === "generation") await w.client.schemaAddType("Generation", { folder: "generations", defaultStatus: "open" });
    const path = join(w.pmRoot, folder, `${key}.toon`), broken = "[not valid TOON\n";
    const get = w.client.get.bind(w.client); let failure: unknown, reads = 0, injected = false;
    /** Corrupt only this disposable native document and let the SDK produce the actual refusal. */
    async function obstruct(): Promise<void> {
      await w.client.create({ id: key, type: boundary === "generation" ? "Generation" : "Decision", title: "Native obstruction" });
      writeFileSync(path, broken); injected = true;
    }
    w.client.get = (async (...args) => {
      try { return await get(...args); }
      catch (error) {
        if (isPmCliExpectedError(error) && error.context.code === "item_document_invalid") failure ??= error;
        throw error;
      } finally {
        if (boundary === "receipt-second" && normalizeItemId(String(args[0]), "rl") === key && ++reads === 1) await obstruct();
      }
    }) as typeof w.client.get;
    try {
      await assert.rejects(async () => {
        if (boundary === "generation") {
          await obstruct();
          return registerGenerationCore(w.client, { id, parent: null, policy: "", baseCheckpoint: "checkpoint", collectionRuns: [], environment: undefined, config: {}, preflight: true });
        }
        return withRlController(w.client, w.coordinates, { id, approval: w.approval, recoveryCommand: "resume native" }, new AbortController().signal, async (step) => {
          if (boundary === "receipt-first") await obstruct();
          return step("result", {}, async () => { assert.fail("Malformed native receipts must refuse before execution"); });
        });
      }, (error: unknown) => error === failure && isPmCliExpectedError(error) && error.context.code === "item_document_invalid" && error.exitCode === EXIT_CODE.GENERIC_FAILURE);
    } finally { Object.assign(w.client, { get }); }
    assert.ok(injected); assert.equal(readFileSync(path, "utf8"), broken);
    if (boundary === "receipt-second") assert.equal(reads, 2);
  }
});

test("coverage: a rewritten durable receipt cannot invent a valid birth identity", async () => {
  for (const birth of ["foreign-format", "non-string-key", "other-identity", "foreign-step-name"] as const) {
    const w = await processWorkspace(), id = "rl-foreign-birth", key = `${id}-step-result`;
    const original = birth === "foreign-format" ? { format: "foreign/1" }
      : { format: "pm-rl/loop-step/1", key: birth === "non-string-key" ? 1 : birth === "other-identity" ? "rl-other-step-result" : `${id}-STEP-result` };
    const born = await w.client.create({ id: key, type: "Decision", title: "Foreign birth", body: JSON.stringify(original) });
    await w.client.update(key, { body: JSON.stringify({ format: "pm-rl/loop-step/1", key, input: hashJson({}), state: "running" }) });
    const paths = [join(w.pmRoot, "decisions", `${born.item.id}.toon`), join(w.pmRoot, "history", `${born.item.id}.jsonl`)];
    const before = paths.map(path => readFileSync(path, "utf8"));
    await assert.rejects(withRlController(w.client, w.coordinates, { id, approval: w.approval, recoveryCommand: "resume foreign" }, new AbortController().signal, async (step) => step("result", {}, async () => { assert.fail("Foreign birth must refuse before execution"); })), (error: unknown) => isPmCliExpectedError(error) && error.context.code === "loop_step_drift" && error.exitCode === EXIT_CODE.CONFLICT, birth);
    assert.deepEqual(paths.map(path => readFileSync(path, "utf8")), before);
  }
});

test("coverage: generation discovery propagates an unreadable native collection Run", async () => {
  const w = await processWorkspace(), id = "rl-broken-discovery", key = `${id}-g1-collect`;
  await w.client.schemaAddType("Run", { folder: "runs", defaultStatus: "open" });
  const get = w.client.get.bind(w.client); let injected = false, failure: unknown;
  const path = join(w.pmRoot, "runs", `${key}.toon`), broken = "[not valid TOON\n";
  /** Schedule a real malformed Run only at its first native lookup, after seed preflight. */
  w.client.get = (async (...args) => {
    if (!injected && normalizeItemId(String(args[0]), "rl") === key) {
      injected = true; await w.client.create({ id: key, type: "Run", title: "Unreadable native Run" }); writeFileSync(path, broken);
    }
    try { return await get(...args); }
    catch (error) { if (isPmCliExpectedError(error) && error.context.code === "item_document_invalid") failure ??= error; throw error; }
  }) as typeof w.client.get;
  try {
    await assert.rejects(runRlLoop(w.client, w.coordinates, { id, approval: w.approval, config: { ...configuration, max_generations: 1 } }), (error: unknown) => error === failure && isPmCliExpectedError(error) && error.context.code === "item_document_invalid" && error.exitCode === EXIT_CODE.GENERIC_FAILURE);
  } finally { Object.assign(w.client, { get }); }
  assert.ok(injected); assert.equal(readFileSync(path, "utf8"), broken);
});


test("cubic: absent Compose configuration before any ownership observation is harmless", async () => {
  const { root } = await processWorkspace(); const directory = join(root, "not-launched"); mkdirSync(directory);
  await stopComposeTrainer(directory, "process-not-launched", `sha256:${"a".repeat(64)}`, "prelaunch");
  assert.deepEqual(readdirSync(directory), []); rmSync(directory, { recursive: true });
});


test("synthetic Compose executable covers successful launch, trainer failure, cancellation and cleanup refusal", async (context) => {
  for (const mode of ["success", "trainer-failure", "cancelled", "cleanup-refusal"] as const) await context.test(mode, async () => {
    const w = await processWorkspace(); const bin = join(w.root, "bin"); mkdirSync(bin);
    const directory = join(w.root, "staging"); mkdirSync(directory);
    const image = `sha256:${"a".repeat(64)}`; const id = processJobId(trainingInput());
    const limits = { kind: "compose-lm", image, allowance, memory_bytes: 67108864, cpus: 1 } as const;
    const script = `#!${process.execPath}\nimport fs from 'node:fs'; import { runReferenceTrainer } from ${JSON.stringify(new URL("../process-bandit.ts", import.meta.url).href)}; const args=process.argv.slice(2); const mode=${JSON.stringify(mode)};
if(args.includes('run')) { if(mode==='trainer-failure') { process.stderr.write('synthetic trainer failure');process.exitCode=7; } else { await runReferenceTrainer();if(mode==='cleanup-refusal')fs.writeFileSync('compose.json','changed configuration'); } }
else if(args[0]==='container'&&args[1]==='ls') console.log('owned-container');
else if(args[1]==='inspect') console.log(JSON.stringify({memory_bytes:67108864,nano_cpus:1000000000,oom_killed:false,exit_code:0,network:'none',user:'65534:65534'}));\n`;
    writeFileSync(join(bin, "docker"), script, { mode: 0o755 });
    const previous = process.env.PATH; process.env.PATH = `${bin}${delimiter}${previous}`;
    const errors: unknown[] = []; const abort = new AbortController(); if (mode === "cancelled") abort.abort();
    try {
      const run = launchComposeTrainer(directory, id, trainingInput(), { ...allowance, wall_ms: 60000 }, image, (error) => { errors.push(error); }, abort.signal, limits);
      if (mode === "trainer-failure" || mode === "cancelled") await assert.rejects(run, (error: unknown) => isPmCliExpectedError(error) && error.context.code === (mode === "cancelled" ? "process_cancelled" : "trainer_failure"));
      else await run;
      if (mode === "cleanup-refusal") { assert.equal(errors.length, 1); assert.ok(isPmCliExpectedError(errors[0]) && errors[0].context.code === "process_job_drift"); }
      else { assert.deepEqual(errors, []); assert.equal(JSON.parse(readFileSync(join(directory, "compose-stop.json"), "utf8")).reason, mode === "success" ? "exited" : mode === "cancelled" ? "cancelled" : "failed"); }
    } finally { if (previous === undefined) delete process.env.PATH; else process.env.PATH = previous; }
  });
});

test("cubic coverage: both declared Compose adapters retain a typed trainer failure through the executor", async (context) => {
  for (const kind of ["compose-bandit", "compose-lm"] as const) await context.test(kind, async () => {
    const image = `sha256:${"a".repeat(64)}`; const generous = { training_steps: kind === "compose-lm" ? 6 : 1, wall_ms: 60000, storage_bytes: 2097152, compute_units: 60000, tokens: 100000 };
    const w = await processWorkspace({ ...generous, training_steps: 100 });
    const adapter = kind === "compose-bandit" ? { kind, image, allowance: generous } : { kind, image, allowance: generous, memory_bytes: 268435456, cpus: 1 };
    let input: ProcessInput<TrainerPolicy> = trainingInput();
    if (kind === "compose-lm") {
      const example = JSON.parse(readFileSync(new URL("../examples/loop-lm.json", import.meta.url), "utf8"));
      const config = parseLmLoopConfig({ ...example, adapter }); const step = { learningRate: config.learningRate, evaluationSamples: config.evaluationSamples };
      input = lmProcessInput(config, step, 1, config.initial, lmCollectBatch(config, 1, config.initial), "native-compose-failure");
    }
    const bin = join(w.root, "bin"); mkdirSync(bin);
    const script = `#!${process.execPath}\nconst a=process.argv.slice(2);if(a.includes('run')) {process.stderr.write('synthetic executor trainer failure');process.exitCode=7;} else if(a[0]==='container'&&a[1]==='ls')console.log('owned-container');else if(a[1]==='inspect')console.log(JSON.stringify({memory_bytes:268435456,nano_cpus:1000000000,oom_killed:false,exit_code:7,network:'none',user:'65534:65534'}));\n`;
    writeFileSync(join(bin, "docker"), script, { mode: 0o755 }); const previous = process.env.PATH; process.env.PATH = `${bin}${delimiter}${previous}`;
    try {
      await assert.rejects(executeProcessTrainer(w.client, w.coordinates, input, w.approval, adapter), (error: unknown) => isPmCliExpectedError(error) && error.context.code === "trainer_failure" && error.exitCode === 4);
      const job = (await readProcessJob(w.client, processJobId(input, undefined, adapter)))!;
      assert.equal(job.state, "failed"); assert.equal(job.outcome, "trainer_failure");
      assert.equal(JSON.parse(readFileSync(join(processStaging(w.pmRoot, job.id), "compose-stop.json"), "utf8")).reason, "failed");
    } finally { if (previous === undefined) delete process.env.PATH; else process.env.PATH = previous; }
  });
});

test("cubic coverage: LM Compose recovery retains typed cleanup diagnostics while settling an interrupted reservation", async (context) => {
  for (const foreign of [false, true]) await context.test(foreign ? "changed configuration" : "owned configuration", async () => {
    const resources = { training_steps: 6, wall_ms: 60000, storage_bytes: 2097152, compute_units: 60000, tokens: 100000 };
    const w = await processWorkspace(resources); const image = `sha256:${"a".repeat(64)}`;
    const adapter = { kind: "compose-lm", image, allowance: resources, memory_bytes: 268435456, cpus: 1 } as const;
    const example = JSON.parse(readFileSync(new URL("../examples/loop-lm.json", import.meta.url), "utf8")); const config = parseLmLoopConfig({ ...example, adapter });
    const input = lmProcessInput(config, { learningRate: config.learningRate, evaluationSamples: config.evaluationSamples }, 1, config.initial, lmCollectBatch(config, 1, config.initial), "recovery");
    const id = processJobId(input, undefined, adapter); const planned = await reserveProcessJob(w.client, w.coordinates, id, input, w.approval, resources);
    await transitionProcessJob(w.client, w.coordinates, planned, "running", "Interrupted LM publication");
    const directory = processStaging(w.pmRoot, id); mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, "compose.json"), foreign ? "changed configuration" : JSON.stringify(composeConfiguration(image, adapter)));
    const bin = join(w.root, "bin"); mkdirSync(bin);
    writeFileSync(join(bin, "docker"), `#!${process.execPath}\nconst a=process.argv.slice(2);if(a[0]==='container'&&a[1]==='ls')console.log('owned-container');else if(a[1]==='inspect')console.log(JSON.stringify({memory_bytes:268435456,nano_cpus:1000000000,oom_killed:false,exit_code:0,network:'none',user:'65534:65534'}));\n`, { mode: 0o755 });
    const previous = process.env.PATH; process.env.PATH = `${bin}${delimiter}${previous}`;
    try { await assert.rejects(executeProcessTrainer(w.client, w.coordinates, input, w.approval, adapter), (error: unknown) => isPmCliExpectedError(error) && error.context.code === "process_receipt_required" && error.exitCode === 2); }
    finally { if (previous === undefined) delete process.env.PATH; else process.env.PATH = previous; }
    const current = (await readProcessJob(w.client, id))!; assert.equal(current.state, "failed");
    if (foreign) { assert.equal(current.cleanup?.code, "cleanup_failed"); assert.equal(readFileSync(join(directory, "compose.json"), "utf8"), "changed configuration"); }
    else assert.equal(JSON.parse(readFileSync(join(directory, "compose-stop.json"), "utf8")).reason, "recovery");
  });
});
