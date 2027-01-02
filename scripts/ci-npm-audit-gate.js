/**
 * CI production audit gate.
 * Exceptions apply only to the listed advisories and their originating packages.
 * Review and remove exceptions when upgrading Next, deck.gl, or earthengine.
 *
 * Usage: node scripts/ci-npm-audit-gate.js
 */
const { spawnSync } = require("child_process");

const ALLOWED_ADVISORIES = {
  "GHSA-w3rx-r6r6-pgpr": {
    package: "image-size",
    reason: "image-size: ICNS parser allows denial of service through an infinite loop. Existing exception for image-size in the deck.gl GLTF/texture dependency chain. Remove when the loaders.gl/deck.gl chain uses a patched release.",
  },
  "GHSA-h25m-26qc-wcjf": {
    package: "next",
    reason: "Next.js HTTP request deserialization can lead to DoS when using insecure React Server Components. Temporary exception for known Next 14 advisories; OpenNext Cloudflare remains on Next 14. Remove after migrating to a patched Next release.",
  },
  "GHSA-q4gf-8mx6-v5v3": {
    package: "next",
    reason: "Next.js has a Denial of Service with Server Components. Temporary exception for known Next 14 advisories; OpenNext Cloudflare remains on Next 14. Remove after migrating to a patched Next release.",
  },
  "GHSA-8h8q-6873-q5fj": {
    package: "next",
    reason: "Next.js Vulnerable to Denial of Service with Server Components. Temporary exception for known Next 14 advisories; OpenNext Cloudflare remains on Next 14. Remove after migrating to a patched Next release.",
  },
  "GHSA-c4j6-fc7j-m34r": {
    package: "next",
    reason: "Next.js vulnerable to server-side request forgery in applications using WebSocket upgrades. Temporary exception for known Next 14 advisories; OpenNext Cloudflare remains on Next 14. Remove after migrating to a patched Next release.",
  },
  "GHSA-36qx-fr4f-26g5": {
    package: "next",
    reason: "Next.js has a Middleware / Proxy bypass in Pages Router applications using i18n. Temporary exception for known Next 14 advisories; OpenNext Cloudflare remains on Next 14. Remove after migrating to a patched Next release.",
  },
  "GHSA-m99w-x7hq-7vfj": {
    package: "next",
    reason: "Next.js: Denial of Service in App Router using Server Actions. Temporary exception for known Next 14 advisories; OpenNext Cloudflare remains on Next 14. Remove after migrating to a patched Next release.",
  },
  "GHSA-89xv-2m56-2m9x": {
    package: "next",
    reason: "Next.js: Server-Side Request Forgery in Server Actions on custom servers. Temporary exception for known Next 14 advisories; OpenNext Cloudflare remains on Next 14. Remove after migrating to a patched Next release.",
  },
  "GHSA-p9j2-gv94-2wf4": {
    package: "next",
    reason: "Next.js: Server-Side Request Forgery in rewrites via attacker-controlled destination hostname. Temporary exception for known Next 14 advisories; OpenNext Cloudflare remains on Next 14. Remove after migrating to a patched Next release.",
  },
  "GHSA-p293-qw3h-jr36": {
    package: "next",
    reason: "Next.js: Unauthenticated Remote Code Execution on windows-hosted servers. Temporary exception for known Next 14 advisories; OpenNext Cloudflare remains on Next 14. Remove after migrating to a patched Next release.",
  },
  "GHSA-2xp9-vwfh-vxw4": {
    package: "next",
    reason: "Next.js: Unauthenticated Remote Code Execution in Image Optimization API when AVIF files are used. Temporary exception for known Next 14 advisories; OpenNext Cloudflare remains on Next 14. Remove after migrating to a patched Next release.",
  },
  "GHSA-2464-fhr4-w9xw": {
    package: "next",
    reason: "Next.js: Unauthenticated Remote Code Execution in Image Optimization API when SVG files are used. Temporary exception for known Next 14 advisories; OpenNext Cloudflare remains on Next 14. Remove after migrating to a patched Next release.",
  },
  "GHSA-p3m5-59mp-jv5r": {
    package: "next",
    reason: "Next.js: Denial of Service in App Router using Server Actions. Temporary exception for known Next 14 advisories; OpenNext Cloudflare remains on Next 14. Remove after migrating to a patched Next release.",
  },
  "GHSA-7wch-p9px-956x": {
    package: "node-forge",
    reason: "Forge: Regular expression denial of service in PEM decoding (pem.decode). Existing exception for node-forge used by the server-side @google/earthengine/googleapis dependency chain. Remove after updating that chain to a patched release.",
  },
  "GHSA-jc66-7q78-782g": {
    package: "node-forge",
    reason: "Forge: PKCS#12 MAC forgery and constant-key PBE via zero iteration count. Existing exception for node-forge used by the server-side @google/earthengine/googleapis dependency chain. Remove after updating that chain to a patched release.",
  },
  "GHSA-8hrf-8g6f-7xwp": {
    package: "node-forge",
    reason: "Forge: Denial of service in TLS record processing via a record interleaved with a fragmented handshake message. Existing exception for node-forge used by the server-side @google/earthengine/googleapis dependency chain. Remove after updating that chain to a patched release.",
  },
  "GHSA-hqq3-7jhf-c5jx": {
    package: "node-forge",
    reason: "Forge: Denial of service in TLS record processing via call stack exhaustion. Existing exception for node-forge used by the server-side @google/earthengine/googleapis dependency chain. Remove after updating that chain to a patched release.",
  },
  "GHSA-5x38-2vff-x55p": {
    package: "node-forge",
    reason: "Forge: X.509 basicConstraints bypass in verifyCertificateChain() via deprecated extension OIDs 2.5.29.10 and 2.5.29.13. Existing exception for node-forge used by the server-side @google/earthengine/googleapis dependency chain. Remove after updating that chain to a patched release.",
  },
  "GHSA-6qrw-m8cv-hcxf": {
    package: "node-forge",
    reason: "Forge: RSA PKCS#1 v1.5 signature forgery via non-canonical DigestInfo encoding. Existing exception for node-forge used by the server-side @google/earthengine/googleapis dependency chain. Remove after updating that chain to a patched release.",
  },
  "GHSA-rhr8-3pm8-cq29": {
    package: "node-forge",
    reason: "Forge: ASN.1 resource exhaustion via BIT STRING decoding in asn1.fromDer. Existing exception for node-forge used by the server-side @google/earthengine/googleapis dependency chain. Remove after updating that chain to a patched release.",
  },
  "GHSA-2g46-22mc-6gwp": {
    package: "node-forge",
    reason: "node-forge: RSA PKCS#1 v1.5 signature forgery via extra elements in nested DigestAlgorithm. Existing exception for node-forge used by the server-side @google/earthengine/googleapis dependency chain. Remove after updating that chain to a patched release.",
  },
  "GHSA-q5xr-2c22-5qfr": {
    package: "node-forge",
    reason: "Forge: Certificates can be changed without invalidating their signature through a misplaced \"=\" in base64 data. Existing exception for node-forge used by the server-side @google/earthengine/googleapis dependency chain. Remove after updating that chain to a patched release.",
  },
  "GHSA-4f2g-8g52-xpr2": {
    package: "node-forge",
    reason: "Forge: basicConstraints bypass via duplicate extensions in verifyCertificateChain(). Existing exception for node-forge used by the server-side @google/earthengine/googleapis dependency chain. Remove after updating that chain to a patched release.",
  },
  "GHSA-hvfg-x766-5wj9": {
    package: "node-forge",
    reason: "Forge: ASN.1 quadratic parsing time via BIT STRING decoding. Existing exception for node-forge used by the server-side @google/earthengine/googleapis dependency chain. Remove after updating that chain to a patched release.",
  },
  "GHSA-6pgf-8pq2-6hv6": {
    package: "node-forge",
    reason: "Forge: Denial of service via unbounded PBE iteration counts in PKCS#12 and encrypted private keys. Existing exception for node-forge used by the server-side @google/earthengine/googleapis dependency chain. Remove after updating that chain to a patched release.",
  },
  "GHSA-fmgx-xj44-xhxr": {
    package: "node-forge",
    reason: "Forge: RSA public-key operations accept keys of any size. Existing exception for node-forge used by the server-side @google/earthengine/googleapis dependency chain. Remove after updating that chain to a patched release.",
  },
  "GHSA-6jp5-wpxx-g65c": {
    package: "node-forge",
    reason: "Forge: Denial of service via many signature checks in certificate chain verification. Existing exception for node-forge used by the server-side @google/earthengine/googleapis dependency chain. Remove after updating that chain to a patched release.",
  },
  "GHSA-wh4r-fjr5-fj52": {
    package: "node-forge",
    reason: "Forge: TLS server certificate verification bypass via sessions of other hosts. Existing exception for node-forge used by the server-side @google/earthengine/googleapis dependency chain. Remove after updating that chain to a patched release.",
  },
  "GHSA-7v6x-962f-pq9p": {
    package: "node-forge",
    reason: "Forge: TLS certificate verification bypass when replies are processed synchronously. Existing exception for node-forge used by the server-side @google/earthengine/googleapis dependency chain. Remove after updating that chain to a patched release.",
  },
  "GHSA-6g55-p6wh-862q": {
    package: "postcss",
    reason: "PostCSS: Arbitrary file read and information disclosure via attacker-controlled sourceMappingURL in CSS comments. Temporary exception for PostCSS bundled with Next 14. Remove after migrating Next to a release with patched PostCSS.",
  },
  "GHSA-r28c-9q8g-f849": {
    package: "postcss",
    reason: "PostCSS: Path Traversal in Previous Source Map Auto-Loading (sourceMappingURL) leads to Arbitrary .map File Disclosure. Temporary exception for PostCSS bundled with Next 14. Remove after migrating Next to a release with patched PostCSS.",
  },
};

const SEVERITIES = new Set(["info", "low", "moderate", "high", "critical"]);
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const isHigh = (s) => s === "high" || s === "critical";

function parseReport(result) {
  if (result.error) throw new Error("Could not run npm audit: " + result.error.message);
  if (result.signal) throw new Error("npm audit terminated by " + result.signal);
  if (result.status !== 0 && result.status !== 1) {
    throw new Error("npm audit failed with exit code " + result.status);
  }
  const output = (result.stdout || "").trim();
  if (!output) throw new Error("npm audit returned empty output");
  let report;
  try {
    report = JSON.parse(output);
  } catch {
    throw new Error("Failed to parse npm audit JSON");
  }
  if (!isObject(report)) throw new Error("npm audit returned an invalid report");
  if (has(report, "error")) {
    const e = report.error;
    throw new Error("npm audit reported an error: " + (isObject(e) ? e.summary || e.message || e.code || "unknown error" : String(e)));
  }
  if (report.auditReportVersion !== 2 || !isObject(report.vulnerabilities)) {
    throw new Error("npm audit returned an unsupported or invalid report");
  }
  const counts = report.metadata && report.metadata.vulnerabilities;
  if (!isObject(counts)) throw new Error("npm audit report has no vulnerability metadata");
  for (const key of [...SEVERITIES, "total"]) {
    if (!Number.isInteger(counts[key]) || counts[key] < 0) {
      throw new Error("npm audit report has invalid vulnerability metadata: " + key);
    }
  }
  const vulns = report.vulnerabilities;
  const entries = Object.entries(vulns);
  const actual = { info: 0, low: 0, moderate: 0, high: 0, critical: 0, total: entries.length };
  for (const [name, info] of entries) {
    if (!isObject(info) || !SEVERITIES.has(info.severity) || !Array.isArray(info.via) || info.via.length === 0) {
      throw new Error("npm audit report has an invalid vulnerability: " + name);
    }
    actual[info.severity]++;
    for (const via of info.via) {
      if (typeof via === "string") {
        if (!has(vulns, via)) throw new Error("npm audit report references a missing dependency: " + via);
      } else if (!isObject(via) || !SEVERITIES.has(via.severity)) {
        throw new Error("npm audit report has an invalid advisory for " + name);
      }
    }
  }
  for (const key of Object.keys(actual)) {
    if (counts[key] !== actual[key]) {
      throw new Error("npm audit report metadata does not match vulnerabilities: " + key);
    }
  }
  if (result.status === 1 && entries.length === 0) {
    throw new Error("npm audit failed without reporting vulnerabilities");
  }
  return vulns;
}

function advisoryId(via) {
  if (typeof via.url !== "string") return null;
  const m = /^https:\/\/github\.com\/advisories\/(GHSA-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4})\/?$/i.exec(via.url);
  return m ? "GHSA-" + m[1].slice(5).toLowerCase() : null;
}

function evaluate(vulns) {
  const blocking = [];
  const allowed = new Map();

  for (const [name, info] of Object.entries(vulns)) {
    const visited = new Set();
    const roots = [];
    function walk(pkg) {
      if (visited.has(pkg)) return;
      visited.add(pkg);
      for (const via of vulns[pkg].via) {
        if (typeof via === "string") walk(via);
        else roots.push({ pkg, via });
      }
    }
    walk(name);
    const highRoots = roots.filter(({ via }) => isHigh(via.severity));
    if (isHigh(info.severity) && highRoots.length === 0) {
      blocking.push({ name, detail: "No root high/critical advisory could be resolved" });
      continue;
    }
    for (const { pkg, via } of highRoots) {
      const id = advisoryId(via);
      const exception = id && has(ALLOWED_ADVISORIES, id) ? ALLOWED_ADVISORIES[id] : null;
      const origin = typeof via.name === "string" ? via.name : pkg;
      if (
        exception &&
        typeof exception.reason === "string" &&
        exception.reason.trim() &&
        exception.package === pkg &&
        exception.package === origin
      ) {
        allowed.set(id, exception);
      } else {
        blocking.push({
          name,
          detail: (id || via.url || "advisory without GHSA") + " " + pkg + " [" + via.severity + "] " + (via.title || ""),
        });
      }
    }
  }
  return { blocking, allowed };
}

function main() {
  try {
    const result = spawnSync("npm", ["audit", "--omit=dev", "--json"], {
      encoding: "utf8",
      maxBuffer: 20 * 1024 * 1024,
      timeout: 120000,
    });
    const { blocking, allowed } = evaluate(parseReport(result));
    for (const [id, exception] of allowed) {
      console.warn("[allowlisted] " + id + " " + exception.package + ": " + exception.reason);
    }
    if (blocking.length) {
      console.error("Blocking production audit findings:");
      for (const b of blocking) console.error("- " + b.name + ": " + b.detail);
      process.exitCode = 1;
      return;
    }
    console.log("npm audit gate: no blocking high/critical production issues.");
  } catch (e) {
    console.error("npm audit gate failed: " + e.message);
    process.exitCode = 1;
  }
}

if (require.main === module) main();
module.exports = { parseReport, evaluate, ALLOWED_ADVISORIES };
