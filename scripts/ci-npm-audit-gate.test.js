const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const gate = require("./ci-npm-audit-gate");

function advisory(id = "GHSA-w3rx-r6r6-pgpr", name = "image-size", severity = "high") {
  return { name, severity, title: "Test advisory", url: "https://github.com/advisories/" + id };
}

function report(vulnerabilities = {}) {
  const counts = { info: 0, low: 0, moderate: 0, high: 0, critical: 0, total: 0 };
  for (const v of Object.values(vulnerabilities)) {
    counts[v.severity]++;
    counts.total++;
  }
  return { auditReportVersion: 2, vulnerabilities, metadata: { vulnerabilities: counts } };
}

function run(output, status = 1) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "audit-gate-"));
  try {
    const npm = path.join(dir, "npm");
    fs.writeFileSync(path.join(dir, "output"), typeof output === "string" ? output : JSON.stringify(output));
    fs.writeFileSync(npm, "#!/usr/bin/env node\nprocess.stdout.write(require('fs').readFileSync(require('path').join(__dirname, 'output'), 'utf8'));\nprocess.exit(" + status + ");\n", { mode: 0o755 });
    return spawnSync(process.execPath, [path.join(__dirname, "ci-npm-audit-gate.js")], {
      encoding: "utf8",
      env: { ...process.env, PATH: dir + path.delimiter + process.env.PATH },
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("every exception identifies an advisory and includes a reason", () => {
  for (const [id, e] of Object.entries(gate.ALLOWED_ADVISORIES)) {
    assert.match(id, /^GHSA-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}$/);
    assert.ok(e.package);
    assert.ok(e.reason.trim());
  }
});

test("clean audit passes with exit code zero", () => {
  assert.equal(run(report(), 0).status, 0);
});

test("known advisory and its cyclic dependent packages pass", () => {
  const r = run(report({
    "image-size": { severity: "high", via: [advisory()] },
    a: { severity: "high", via: ["image-size", "b"] },
    b: { severity: "high", via: ["a"] },
  }));
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /GHSA-w3rx-r6r6-pgpr/);
});

test("new high advisory in a previously excepted package blocks", () => {
  const r = run(report({
    "image-size": { severity: "high", via: [advisory(), advisory("GHSA-2222-3333-4444")] },
    dependent: { severity: "high", via: ["image-size"] },
  }));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /GHSA-2222-3333-4444/);
});

test("known advisory does not exempt another package", () => {
  assert.equal(run(report({
    other: { severity: "high", via: [advisory("GHSA-w3rx-r6r6-pgpr", "other")] },
  })).status, 1);
});

test("moderate findings remain nonblocking", () => {
  assert.equal(run(report({
    other: { severity: "moderate", via: [advisory("GHSA-2222-3333-4444", "other", "moderate")] },
  })).status, 0);
});

test("empty, malformed, and error responses fail", () => {
  const outputs = [
    "", "not json", "null", "[]", "{}",
    { error: { code: "ENOTFOUND", summary: "registry unavailable" } },
    { ...report(), error: { message: "failed" } },
    { auditReportVersion: 2, vulnerabilities: {} },
    { ...report(), vulnerabilities: { other: { severity: "high", via: [] } } },
  ];
  for (const output of outputs) {
    for (const status of [0, 1]) {
      assert.equal(run(output, status).status, 1, JSON.stringify({ output, status }));
    }
  }
});

test("process failures fail even with a clean report", () => {
  assert.equal(run(report(), 1).status, 1);
  assert.equal(run(report(), 2).status, 1);
  assert.throws(() => gate.parseReport({ error: new Error("spawn npm ENOENT"), status: null }), /Could not run/);
  assert.throws(() => gate.parseReport({ signal: "SIGTERM", status: null }), /terminated/);
});

test("unresolved dependencies and rootless cycles fail", () => {
  assert.equal(run(report({ a: { severity: "high", via: ["missing"] } })).status, 1);
  assert.equal(run(report({
    a: { severity: "high", via: ["b"] },
    b: { severity: "high", via: ["a"] },
  })).status, 1);
});

test("high advisory without a GHSA identifier blocks", () => {
  assert.equal(run(report({
    "image-size": { severity: "high", via: [{ name: "image-size", severity: "high", title: "Unknown advisory" }] },
  })).status, 1);
});
