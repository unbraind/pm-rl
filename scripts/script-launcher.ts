/**
 * Shared launcher detection and contracts for operational scripts.
 *
 * Every script that guards its top-level execution behind an "am I the main
 * module?" check uses {@link isMainInvocation}, and every script that runs only
 * when direct-invoked does so through {@link runIfMain}, so the symlink-aware
 * comparison and the guarded dispatch are each defined once rather than copied
 * across scripts. The {@link GateResult} contract lives here too, so the gate
 * scripts share one declaration instead of drifting two copies. A script
 * re-exports {@link isMainInvocation} so its own test can exercise the guard
 * without reaching into this shared module directly.
 */

import { realpathSync } from "node:fs";
import { StringDecoder } from "node:string_decoder";
import { fileURLToPath } from "node:url";

/**
 * Whether the script is being invoked directly rather than imported by a test.
 *
 * Compares resolved real filesystem paths on both sides. `import.meta.url` is
 * already symlink-resolved as a URL, but on Windows `realpathSync(argv[1])` can
 * return a different drive-letter casing than the URL form, so an exact href
 * comparison would treat a direct invocation as a library import and silently
 * skip `main`. Resolving both sides through `realpathSync` after converting the
 * URL back to a path removes that casing and symlink ambiguity.
 *
 * By default an unresolvable path **propagates** rather than returning false. The two
 * outcomes are not equally safe: returning false makes the caller treat the
 * script as a library import and skip `main`, so a required release check
 * exits 0 having done nothing — the one failure these gates exist to prevent.
 * Letting `realpathSync` throw turns that into a loud non-zero exit. Either
 * path failing to resolve after Node has already loaded the module means the
 * environment is broken, and a broken environment must not silently satisfy a
 * gate.
 *
 * A genuinely different entry path still returns false, which is how a test
 * importing a script declines to run it.
 *
 * @param argv - The process argv slice to inspect.
 * @param moduleUrl - The `import.meta.url` of the module that might be main.
 * @param allowMissingEntry - Opt imported trainers into tolerating non-file launchers; release gates remain strict.
 * @returns True when `argv[1]` resolves to this module's own real path, false
 *          when it resolves to a different one.
 * @throws Whatever `realpathSync` throws when either path cannot be resolved.
 */
export function isMainInvocation(argv: readonly string[], moduleUrl: string, allowMissingEntry = false): boolean {
  const entry = argv[1];
  if (entry === undefined) return false;
  let resolvedEntry: string;
  try { resolvedEntry = realpathSync(entry); }
  catch (error) { if (allowMissingEntry) return false; throw error; }
  return resolvedEntry === realpathSync(fileURLToPath(moduleUrl));
}

/**
 * Reads a whole UTF-8 stream, such as a trainer's standard input.
 *
 * A character can be split between two chunks, so decoding each chunk on its
 * own would replace it. The decoder keeps the incomplete bytes instead.
 *
 * @param stream - Text or binary chunks; text chunks pass through unchanged.
 * @param maximumBytes - Stop reading once the stream exceeds this size.
 * @param refusal - Message of the error thrown for an oversized stream.
 * @returns The complete text, or `""` when the stream was empty.
 * @throws When the stream exceeds `maximumBytes`.
 */
export async function readText(stream: AsyncIterable<string | Uint8Array>, maximumBytes = Infinity, refusal = "input_limit"): Promise<string> {
  const decoder = new StringDecoder("utf8");
  const parts: string[] = [];
  let bytes = 0;
  for await (const chunk of stream) {
    bytes += Buffer.byteLength(chunk);
    if (bytes > maximumBytes) throw new Error(refusal);
    parts.push(typeof chunk === "string" ? chunk : decoder.write(Buffer.from(chunk)));
  }
  parts.push(decoder.end());
  return parts.join("");
}

/**
 * Runs `run` with the supplied arguments only when the module is direct-invoked.
 *
 * Replaces the per-script `[noop, main][Number(isMainInvocation(...))](...)`
 * array dispatch: that construct shipped a dead arrow in every script purely to
 * give the coverage gate a second function to count, and a copy of the dispatch
 * lived in three files. This one helper forwards the arguments when the module
 * is main and does nothing under test import, leaving `run` itself to be covered
 * by the tests that import and call it directly.
 *
 * @param argv - The process argv slice, as received at module top level.
 * @param moduleUrl - The `import.meta.url` of the module that might be main.
 * @param run - The main entry point to invoke when direct-invoked.
 * @param runArguments - Arguments to forward to `run` when it is invoked.
 */
export function runIfMain<T extends readonly unknown[]>(
  argv: readonly string[],
  moduleUrl: string,
  run: (...runArguments: T) => void,
  ...runArguments: T
): void {
  if (isMainInvocation(argv, moduleUrl)) run(...runArguments);
}

/**
 * Outcome of one gate run, held as plain strings so a test can inspect it.
 *
 * Shared by every gate script so the contract is declared once: two copies of
 * one interface drift independently, and the duplication gate runs at a 0%
 * threshold, so a later edit that grows either copy can also fail that gate.
 */
export interface GateResult {
  /** Process exit code the run would produce (0 on success; non-zero on failure). */
  readonly exitCode: number;
  /** Bytes the run would write to stdout. */
  readonly stdout: string;
  /** Bytes the run would write to stderr. */
  readonly stderr: string;
}
