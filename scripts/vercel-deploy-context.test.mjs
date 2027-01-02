
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { buildDeployContext, recordDeployContext } from "./vercel-deploy-context.mjs";

test("groups changed files and leaves unknown usage unset", () => {
  const c = buildDeployContext({
    head: "abc",
    base: "def",
    files: ["src/app/api/news/route.ts", "src/app/page.tsx", "workers/cron-ingest/src/index.ts", "docs/a.md", "package-lock.json"],
    verdict: { deploy: true, advance: true, reason: "changed" },
    now: new Date("2027-01-02T00:00:00Z"),
  });
  assert.deepEqual(c.changes, { total: 5, api: 1, frontend: 1, workers: 1, nonRuntime: 1, other: 1 });
  assert.equal(c.vercelUsage, null);
  assert.equal(buildDeployContext({ head: "abc", files: null, verdict: { deploy: true, advance: true } }).changes, null);
});

test("writes an escaped summary and ignores summary write failures", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "deploy-context-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "summary.md");
  const c = buildDeployContext({
    head: "abc",
    files: [],
    verdict: { deploy: false, advance: false, reason: "a|b\n<next>" },
    now: new Date("2027-01-02T00:00:00Z"),
  });
  recordDeployContext(c, { GITHUB_STEP_SUMMARY: file });
  const text = fs.readFileSync(file, "utf8");
  assert.match(text, /2027-01-02 09:00:00 KST/);
  assert.match(text, /a&#124;b &lt;next&gt;/);
  assert.doesNotThrow(() => recordDeployContext(c, { GITHUB_STEP_SUMMARY: dir }));
});

test("CLI keeps deployment decision when the summary cannot be written", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "deploy-context-cli-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const output = path.join(dir, "output");
  execFileSync(process.execPath, ["scripts/vercel-hourly-deploy-check.mjs", "--base", "HEAD", "--force", "false"], {
    cwd: path.resolve(import.meta.dirname, ".."),
    env: { ...process.env, GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: dir },
    stdio: "pipe",
  });
  assert.match(fs.readFileSync(output, "utf8"), /deploy=false\nadvance=false\n/);
});
