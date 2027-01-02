
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { deployAndConfirm } from "./vercel-deploy-confirm.mjs";

const head = "a".repeat(40);
const dep = (id, over = {}) => ({
  id, sha: head, environment: "Production",
  creator: { login: "vercel[bot]" },
  created_at: new Date(Date.UTC(2027, 0, 2, 0, 0, id)).toISOString(),
  ...over,
});

function fixture(options = {}) {
  let time = 0;
  let polls = 0;
  let hooks = 0;
  const states = options.states || ["pending", "success"];
  const json = (v, status = 200) => new Response(JSON.stringify(v), { status });
  return {
    calls: () => ({ polls, hooks }),
    run: () => deployAndConfirm({
      head,
      repository: "owner/repo",
      token: "test-token",
      hook: "https://hooks.example/test",
      now: () => time,
      sleep: async (ms) => { time += ms; },
      timeoutMs: 60_000,
      intervalMs: 10_000,
      log: () => {},
      fetchImpl: async (url, init = {}) => {
        if (init.method === "POST") {
          hooks++;
          if (options.hookError) throw new Error("network");
          return json({}, options.hookStatus || 201);
        }
        const u = new URL(url);
        if (u.pathname.endsWith("/statuses")) {
          if (options.statusError) return json({}, 500);
          const id = Number(u.pathname.split("/").at(-2));
          if (id === 1) return json([{ id: 1, state: "success", created_at: "2027-01-02T00:00:00Z" }]);
          return json([{ id: polls + 1, state: states[Math.min(polls - 1, states.length - 1)], created_at: "2027-01-02T00:01:00Z" }]);
        }
        if (!hooks) return options.preflightError ? json({}, 403) : json(options.before || []);
        polls++;
        return json([...(options.before || []), ...(options.after ? options.after : [dep(2)])]);
      },
    }),
  };
}

test("waits until the new production deployment succeeds", async () => {
  const f = fixture({ before: [dep(1)] });
  assert.deepEqual(await f.run(), { deploymentId: 2, head });
  assert.deepEqual(f.calls(), { polls: 2, hooks: 1 });
});

for (const state of ["failure", "error", "inactive"]) {
  test("rejects deployment state " + state, async () => {
    const f = fixture({ states: [state] });
    await assert.rejects(f.run(), new RegExp(state));
    assert.equal(f.calls().hooks, 1);
  });
}

test("does not accept an earlier, preview, different-commit, or non-Vercel deployment", async () => {
  const f = fixture({
    before: [dep(1)],
    states: ["success"],
    after: [
      dep(2, { environment: "Preview" }),
      dep(3, { sha: "b".repeat(40) }),
      dep(4, { creator: { login: "someone" } }),
    ],
  });
  await assert.rejects(f.run(), /제한 시간/);
  assert.equal(f.calls().hooks, 1);
});

test("timeout while pending fails", async () => {
  await assert.rejects(fixture({ states: ["in_progress"] }).run(), /제한 시간/);
});

test("preflight failure does not trigger deployment", async () => {
  const f = fixture({ preflightError: true });
  await assert.rejects(f.run(), /403/);
  assert.equal(f.calls().hooks, 0);
});

test("hook errors are not retried", async () => {
  for (const options of [{ hookStatus: 500 }, { hookError: true }]) {
    const f = fixture(options);
    await assert.rejects(f.run(), /배포 훅/);
    assert.equal(f.calls().hooks, 1);
  }
});

test("repeated status API errors fail", async () => {
  const f = fixture({ statusError: true });
  await assert.rejects(f.run(), /500/);
  assert.equal(f.calls().polls, 3);
});

function workflow(file) {
  const text = fs.readFileSync(file, "utf8");
  const chunks = text.split(/(?=^      - name: )/m).slice(1);
  const steps = chunks.map((chunk) => {
    const lines = chunk.split("\n");
    const step = { name: lines[0].slice("      - name: ".length) };
    for (let i = 1; i < lines.length; i++) {
      const m = /^        (id|if|run): (.*)$/.exec(lines[i]);
      if (!m) continue;
      if (m[2] !== "|") {
        step[m[1]] = m[2];
        continue;
      }
      const body = [];
      while (i + 1 < lines.length && (lines[i + 1].startsWith("          ") || lines[i + 1] === "")) {
        body.push(lines[++i].slice(10));
      }
      step[m[1]] = body.join("\n").trimEnd() + "\n";
    }
    return step;
  });
  return { jobs: { deploy: { steps }, promote: { steps } } };
}

test("deployment workflow advances the marker only after confirmed deployment or a skipped deployment", () => {
  const w = workflow(".github/workflows/vercel-hourly-deploy.yml");
  const steps = w.jobs.deploy.steps;
  const tag = steps.find((s) => s.name === "마지막 배포 표시 옮기기");
  const trigger = steps.find((s) => s.id === "trigger");
  assert.match(trigger.run, /scripts\/vercel-deploy-confirm\.mjs/);
  const check = (deploy, advance, outcome) => Function("steps", "return (" + tag.if + ")")({
    decide: { outputs: { deploy, advance } },
    trigger: { outcome },
  });
  assert.equal(check("true", "true", "success"), true);
  assert.equal(check("true", "true", "failure"), false);
  assert.equal(check("true", "true", "skipped"), false);
  assert.equal(check("false", "true", "skipped"), true);
  assert.equal(check("false", "false", "skipped"), false);
});

test("promotion retries ingest dispatch and continues to README", (t) => {
  const w = workflow(".github/workflows/promote-dev-to-main.yml");
  const steps = w.jobs.promote.steps;
  const dispatch = steps.find((s) => s.id === "dispatch");
  const final = steps.find((s) => s.name === "인제스트 워커 배포 호출 결과 확인");
  const vercel = steps.find((s) => s.name === "지금 바로 운영 배포");
  assert.ok(steps.indexOf(dispatch) < steps.indexOf(vercel));
  assert.ok(steps.indexOf(vercel) < steps.indexOf(final));
  assert.match(vercel.if, /!cancelled\(\)/);

  for (const failures of [0, 2, 3]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dispatch-test-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const fake = [
      "#!/bin/sh",
      'echo "$3" >> "$TEST_DIR/calls"',
      'if [ "$3" = "deploy-ingest.yml" ]; then',
      "  n=$(grep -c '^deploy-ingest.yml$' \"$TEST_DIR/calls\")",
      '  if [ "$n" -le "$FAILURES" ]; then exit 1; fi',
      "fi",
      "exit 0",
      "",
    ].join("\n");
    fs.writeFileSync(path.join(dir, "gh"), fake, { mode: 0o755 });
    fs.writeFileSync(path.join(dir, "sleep"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    const env = { ...process.env, PATH: dir + path.delimiter + process.env.PATH, TEST_DIR: dir, FAILURES: String(failures), GITHUB_OUTPUT: path.join(dir, "out") };
    const run = spawnSync("bash", ["-e", "-o", "pipefail", "-c", dispatch.run], { env, encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    const calls = fs.readFileSync(path.join(dir, "calls"), "utf8").trim().split("\n");
    assert.equal(calls.filter((c) => c === "deploy-ingest.yml").length, failures === 3 ? 3 : failures + 1);
    assert.equal(calls.at(-1), "readme-sync.yml");
    const ingest = fs.readFileSync(env.GITHUB_OUTPUT, "utf8").trim().split("=")[1];
    assert.equal(ingest, failures === 3 ? "failed" : "ok");
    const end = spawnSync("bash", ["-e", "-c", final.run], { env: { ...env, INGEST_DISPATCH: ingest }, encoding: "utf8" });
    assert.equal(end.status, failures === 3 ? 1 : 0);
  }
});
