import { describe, expect, it, vi } from "vitest";
import {
  BGP_ANOMALY_DEFAULT_ASNS,
  BGP_ANOMALY_MAX_RESOURCES,
  detectBgpAnomalies,
  loadBgpAnomalyScan,
  normalizeBgpResource,
  parseBgpResourceList,
  parseRoutingHistorySnapshot,
  parseRoutingHistoryWindow,
  resolveBgpAnomalyOptions,
  routingHistoryUrl,
  summarizeBgpAnomalies,
  type BgpResourceSnapshot,
} from "@/lib/bgpAnomaly";

function snap(overrides: Partial<BgpResourceSnapshot> & { resource: string }): BgpResourceSnapshot {
  return {
    observedAt: "2026-12-26T00:00:00.000Z",
    announcedPrefixesV4: 100,
    announcedPrefixesV6: 20,
    visibilityV4: 324,
    visibilityTotalV4: 324,
    visibilityV6: 313,
    visibilityTotalV6: 313,
    observedNeighbours: 200,
    ...overrides,
  };
}

function baselineSnap(overrides: Partial<BgpResourceSnapshot> & { resource: string }): BgpResourceSnapshot {
  return snap({ observedAt: "2026-12-25T00:00:00.000Z", ...overrides });
}

describe("AS 자원 정규화 (SSRF 가드)", () => {
  it("AS 번호만 통과시키고 소문자·공백·앞자리 0을 정규화한다", () => {
    expect(normalizeBgpResource("AS3356")).toBe("AS3356");
    expect(normalizeBgpResource(" as003356 ")).toBe("AS3356");
    expect(normalizeBgpResource("AS1")).toBe("AS1");
  });

  it("형식이 아닌 값은 모두 버린다 — URL·경로·국가코드가 들어가지 못한다", () => {
    for (const bad of [
      "3356",
      "AS",
      "AS-1",
      "AS 3356",
      "AS0",
      "http://evil.example/data.json?resource=AS1",
      "UA",
      "AS3356/../x",
      "AS12345678901",
      "",
      "   ",
      null,
      undefined,
      3356,
    ]) {
      expect(normalizeBgpResource(bad)).toBeNull();
    }
  });

  it("목록 파싱은 중복을 합치고 형식 오류를 ignored로 돌려주며 상한에서 자른다", () => {
    const parsed = parseBgpResourceList("as3356, AS1299, AS3356, evil, AS2914;");
    expect(parsed.resources).toEqual(["AS3356", "AS1299", "AS2914"]);
    expect(parsed.ignored).toEqual(["evil"]);

    const many = Array.from({ length: BGP_ANOMALY_MAX_RESOURCES + 3 }, (_, i) => `AS${1000 + i}`).join(",");
    const capped = parseBgpResourceList(many);
    expect(capped.resources).toHaveLength(BGP_ANOMALY_MAX_RESOURCES);
    expect(capped.ignored).toHaveLength(3);
  });
});

type HistoryPrefix = {
  prefix: string;
  timelines: Array<{ starttime: string; endtime: string; full_peers_seeing?: number | null }>;
};

function historyJson(options: {
  start?: string;
  end?: string;
  maxFf?: { v4?: number; v6?: number };
  origin?: string;
  prefixes: HistoryPrefix[];
  status?: string;
}) {
  return {
    status: options.status ?? "ok",
    data: {
      query_starttime: options.start ?? "2026-12-24T08:00:00",
      query_endtime: options.end ?? "2026-12-26T08:00:00",
      time_granularity: 28800,
      latest_max_ff_peers: { v4: options.maxFf?.v4 ?? 324, v6: options.maxFf?.v6 ?? 313 },
      by_origin: [
        {
          origin: options.origin ?? "3356",
          prefixes: options.prefixes,
        },
      ],
    },
  };
}

describe("RIPEstat routing-history 파서", () => {
  const json = historyJson({
    start: "2026-12-24T08:00:00",
    end: "2026-12-26T08:00:00",
    maxFf: { v4: 324, v6: 313 },
    prefixes: [
      // 25T16:00에 가시 피어가 324 → 280으로 줄었다 (기준선 25T08에는 아직 324)
      {
        prefix: "193.0.0.0/21",
        timelines: [
          { starttime: "2026-12-24T08:00:00", endtime: "2026-12-25T15:59:59", full_peers_seeing: 324 },
          { starttime: "2026-12-25T16:00:00", endtime: "2026-12-26T08:00:00", full_peers_seeing: 280 },
        ],
      },
      // 창 전체에 걸쳐 그대로인 프리픽스
      {
        prefix: "193.0.10.0/23",
        timelines: [{ starttime: "2026-12-24T08:00:00", endtime: "2026-12-26T08:00:00", full_peers_seeing: 324 }],
      },
      // 창 중간(25T12:00)에 새로 나타난 프리픽스
      {
        prefix: "193.0.22.0/23",
        timelines: [{ starttime: "2026-12-25T12:00:00", endtime: "2026-12-26T08:00:00", full_peers_seeing: 324 }],
      },
      // IPv6
      {
        prefix: "2001:67c:2e8::/48",
        timelines: [{ starttime: "2026-12-24T08:00:00", endtime: "2026-12-26T08:00:00", full_peers_seeing: 313 }],
      },
    ],
  });

  it("창의 시작·끝과 전체 풀피드 피어 수를 읽는다", () => {
    const window = parseRoutingHistoryWindow(json);
    expect(window).not.toBeNull();
    expect(window!.startMs).toBe(Date.parse("2026-12-24T08:00:00Z"));
    expect(window!.endMs).toBe(Date.parse("2026-12-26T08:00:00Z"));
    expect(window!.maxFullFeedPeers).toEqual({ v4: 324, v6: 313 });
    expect(parseRoutingHistoryWindow({ status: "error", data: {} })).toBeNull();
    expect(parseRoutingHistoryWindow(null)).toBeNull();
  });

  it("현재(query_endtime) 스냅숏 — 활성 프리픽스 수와 평균 가시 피어를 계산한다", () => {
    const current = parseRoutingHistorySnapshot(json, "as3356", Date.parse("2026-12-26T08:00:00Z"));
    expect(current).not.toBeNull();
    expect(current!.resource).toBe("AS3356");
    expect(current!.observedAt).toBe("2026-12-26T08:00:00.000Z");
    expect(current!.announcedPrefixesV4).toBe(3);
    expect(current!.announcedPrefixesV6).toBe(1);
    // v4 평균 (280 + 324 + 324) / 3 = 309.33
    expect(current!.visibilityV4).toBe(309.33);
    expect(current!.visibilityTotalV4).toBe(324);
    expect(current!.visibilityV6).toBe(313);
    expect(current!.visibilityTotalV6).toBe(313);
  });

  it("기준선(query_endtime − 24h) 스냅숏 — 창 중간 추가된 프리픽스는 빼고 그 시각 가시성을 쓴다", () => {
    const baseline = parseRoutingHistorySnapshot(json, "AS3356", Date.parse("2026-12-25T08:00:00Z"));
    expect(baseline).not.toBeNull();
    expect(baseline!.observedAt).toBe("2026-12-25T08:00:00.000Z");
    expect(baseline!.announcedPrefixesV4).toBe(2);
    expect(baseline!.visibilityV4).toBe(324); // (324 + 324) / 2
    expect(baseline!.announcedPrefixesV6).toBe(1);
  });

  it("다른 origin의 프리픽스는 세지 않고, 그 시각에 활성 프리픽스가 없으면 null", () => {
    const otherOrigin = historyJson({
      origin: "9999",
      prefixes: [{ prefix: "1.1.1.0/24", timelines: [{ starttime: "2026-12-24T08:00:00", endtime: "2026-12-26T08:00:00", full_peers_seeing: 300 }] }],
    });
    expect(parseRoutingHistorySnapshot(otherOrigin, "AS3356", Date.parse("2026-12-26T08:00:00Z"))).toBeNull();

    const early = historyJson({
      prefixes: [{ prefix: "1.1.1.0/24", timelines: [{ starttime: "2026-12-25T12:00:00", endtime: "2026-12-26T08:00:00", full_peers_seeing: 300 }] }],
    });
    expect(parseRoutingHistorySnapshot(early, "AS3356", Date.parse("2026-12-25T08:00:00Z"))).toBeNull();
  });

  it("ok가 아니거나 data가 없으면 null — 값을 지어내지 않는다", () => {
    expect(parseRoutingHistorySnapshot(historyJson({ status: "error", prefixes: [] }), "AS3356", 0)).toBeNull();
    expect(parseRoutingHistorySnapshot({ status: "ok" }, "AS3356", 0)).toBeNull();
    expect(parseRoutingHistorySnapshot(json, "not-an-asn", 0)).toBeNull();
  });

  it("현재와 기준선을 맞대면 가시성 하락이 watch로 잡힌다", () => {
    const current = parseRoutingHistorySnapshot(json, "AS3356", Date.parse("2026-12-26T08:00:00Z"))!;
    const baseline = parseRoutingHistorySnapshot(json, "AS3356", Date.parse("2026-12-25T08:00:00Z"))!;
    const results = detectBgpAnomalies([current], [baseline]);
    expect(results[0]!.status).toBe("watch");
    expect(results[0]!.findings.map((f) => f.code)).toContain("visibility_drop_v4");
  });
});

describe("routing-history URL", () => {
  it("AS 번호와 UTC 시작 시각만 붙인다", () => {
    expect(routingHistoryUrl("as3356", "2026-12-24T11:00:00.000Z")).toBe(
      "https://stat.ripe.net/data/routing-history/data.json?resource=AS3356&starttime=2026-12-24T11%3A00",
    );
  });

  it("잘못된 자원·시각은 던진다", () => {
    expect(() => routingHistoryUrl("http://x", "2026-12-24T11:00:00Z")).toThrow("invalid_bgp_resource");
    expect(() => routingHistoryUrl("AS3356", "not-a-date")).toThrow("invalid_timestamp");
  });
});

describe("detectBgpAnomalies", () => {
  it("기준선과 같으면 normal, findings 없음", () => {
    const results = detectBgpAnomalies([snap({ resource: "AS3356" })], [baselineSnap({ resource: "AS3356" })]);
    expect(results).toHaveLength(1);
    expect(results[0]!.status).toBe("normal");
    expect(results[0]!.findings).toEqual([]);
    expect(results[0]!.metrics.announcedPrefixesDropPct.v4).toBe(0);
    expect(results[0]!.baselineHours).toBe(24);
  });

  it("IPv4 공지 프리픽스가 크게 줄면 anomaly", () => {
    const results = detectBgpAnomalies(
      [snap({ resource: "AS3356", announcedPrefixesV4: 850 })],
      [baselineSnap({ resource: "AS3356", announcedPrefixesV4: 1000 })],
    );
    expect(results[0]!.status).toBe("anomaly");
    expect(results[0]!.findings).toEqual([
      { code: "prefix_drop_v4", severity: "anomaly", pct: -15, delta: -150 },
    ]);
  });

  it("비율은 넘어도 줄어든 개수가 하한(3개) 미만이면 신호로 올리지 않는다", () => {
    const results = detectBgpAnomalies(
      [snap({ resource: "AS1299", announcedPrefixesV4: 97, announcedPrefixesV6: 20 })],
      [baselineSnap({ resource: "AS1299", announcedPrefixesV4: 100 })],
    );
    // -3%이고 3개 감소는 하한에 정확히 닿아 watch
    expect(results[0]!.status).toBe("watch");

    const small = detectBgpAnomalies(
      [snap({ resource: "AS1299", announcedPrefixesV4: 98, announcedPrefixesV6: 20 })],
      [baselineSnap({ resource: "AS1299", announcedPrefixesV4: 100 })],
    );
    expect(small[0]!.status).toBe("normal");
    expect(small[0]!.findings).toEqual([]);
  });

  it("IPv6 프리픽스 급감과 급증을 각각 판정한다", () => {
    const drop = detectBgpAnomalies(
      [snap({ resource: "AS2914", announcedPrefixesV6: 8 })],
      [baselineSnap({ resource: "AS2914", announcedPrefixesV6: 11 })],
    );
    expect(drop[0]!.status).toBe("anomaly");
    expect(drop[0]!.findings.map((f) => f.code)).toEqual(["prefix_drop_v6"]);

    const surge = detectBgpAnomalies(
      [snap({ resource: "AS2914", announcedPrefixesV6: 60 })],
      [baselineSnap({ resource: "AS2914", announcedPrefixesV6: 20 })],
    );
    expect(surge[0]!.status).toBe("anomaly");
    expect(surge[0]!.findings.map((f) => f.code)).toEqual(["prefix_surge_v6"]);
  });

  it("RIS 피어 가시성이 크게 떨어지면 visibility finding — 못 보는 피어 증가분도 함께 본다", () => {
    const anomaly = detectBgpAnomalies(
      [snap({ resource: "AS4134", visibilityV4: 280, visibilityTotalV4: 324 })],
      [baselineSnap({ resource: "AS4134", visibilityV4: 324, visibilityTotalV4: 324 })],
    );
    expect(anomaly[0]!.status).toBe("anomaly");
    const finding = anomaly[0]!.findings.find((f) => f.code === "visibility_drop_v4");
    expect(finding).toBeDefined();
    expect(finding!.severity).toBe("anomaly");
    expect(finding!.delta).toBe(44);
    expect(anomaly[0]!.metrics.visibilityDeficit.v4).toBe(44);
    expect(anomaly[0]!.metrics.visibilityDeficitDelta.v4).toBe(44);

    const watch = detectBgpAnomalies(
      [snap({ resource: "AS4134", visibilityV4: 314, visibilityTotalV4: 324 })],
      [baselineSnap({ resource: "AS4134", visibilityV4: 324, visibilityTotalV4: 324 })],
    );
    expect(watch[0]!.status).toBe("watch");

    // 1~2피어 결손(0.6% 안팎)은 평시 잡음이라 신호가 아니다
    const noise = detectBgpAnomalies(
      [snap({ resource: "AS4134", visibilityV4: 322, visibilityTotalV4: 324 })],
      [baselineSnap({ resource: "AS4134", visibilityV4: 324, visibilityTotalV4: 324 })],
    );
    expect(noise[0]!.status).toBe("normal");
    expect(noise[0]!.findings).toEqual([]);
  });

  it("기준선 0이면 0으로 나누지 않고 판정 불가로 둔다", () => {
    const results = detectBgpAnomalies(
      [snap({ resource: "AS3356", announcedPrefixesV4: 0, announcedPrefixesV6: 0, visibilityV4: 0, visibilityTotalV4: 0, visibilityV6: 0, visibilityTotalV6: 0 })],
      [baselineSnap({ resource: "AS3356", announcedPrefixesV4: 0, announcedPrefixesV6: 0, visibilityV4: null, visibilityTotalV4: 0, visibilityV6: null, visibilityTotalV6: 0 })],
    );
    expect(results[0]!.status).toBe("insufficient_history");
    expect(results[0]!.metrics.announcedPrefixesDropPct.v4).toBeNull();
    expect(results[0]!.findings).toEqual([]);
    expect(results[0]!.reasons.length).toBeGreaterThan(0);
  });

  it("기준선이 없거나 현재가 없으면 insufficient_history, 이유를 남긴다", () => {
    const noBaseline = detectBgpAnomalies([snap({ resource: "AS3356" })], []);
    expect(noBaseline[0]!.status).toBe("insufficient_history");
    expect(noBaseline[0]!.reasons).toContain("no_baseline_snapshot");

    const noCurrent = detectBgpAnomalies([], [baselineSnap({ resource: "AS3356" })]);
    expect(noCurrent[0]!.status).toBe("insufficient_history");
    expect(noCurrent[0]!.reasons).toContain("no_current_snapshot");
  });

  it("기준선 스냅숏이 여러 개면 평균을 쓴다", () => {
    const results = detectBgpAnomalies(
      [snap({ resource: "AS3356", announcedPrefixesV4: 80 })],
      [
        baselineSnap({ resource: "AS3356", announcedPrefixesV4: 100 }),
        baselineSnap({ resource: "AS3356", announcedPrefixesV4: 90, observedAt: "2026-12-24T00:00:00.000Z" }),
      ],
    );
    expect(results[0]!.baselineSamples).toBe(2);
    expect(results[0]!.baseline!.announcedPrefixes.v4).toBe(95);
    expect(results[0]!.metrics.announcedPrefixesDropPct.v4).toBeCloseTo(-15.789, 2);
    expect(results[0]!.status).toBe("anomaly");
  });

  it("같은 AS의 현재 스냅숏이 여러 개면 가장 늦은 관측을 쓴다", () => {
    const results = detectBgpAnomalies(
      [
        snap({ resource: "AS3356", announcedPrefixesV4: 100, observedAt: "2026-12-25T16:00:00.000Z" }),
        snap({ resource: "AS3356", announcedPrefixesV4: 50, observedAt: "2026-12-26T00:00:00.000Z" }),
      ],
      [baselineSnap({ resource: "AS3356", announcedPrefixesV4: 100 })],
    );
    expect(results[0]!.observedAt).toBe("2026-12-26T00:00:00.000Z");
    expect(results[0]!.current!.announcedPrefixes.v4).toBe(50);
    expect(results[0]!.status).toBe("anomaly");
  });

  it("기준선 프리픽스가 너무 적은 주소족은 판정에서 뺀다", () => {
    const results = detectBgpAnomalies(
      [snap({ resource: "AS9002", announcedPrefixesV4: 0, announcedPrefixesV6: 20, visibilityV4: 324, visibilityTotalV4: 324, visibilityV6: 313, visibilityTotalV6: 313 })],
      [baselineSnap({ resource: "AS9002", announcedPrefixesV4: 2, announcedPrefixesV6: 20, visibilityV4: 324, visibilityTotalV4: 324, visibilityV6: 313, visibilityTotalV6: 313 })],
    );
    expect(results[0]!.status).toBe("normal");
    expect(results[0]!.metrics.announcedPrefixesDropPct.v4).toBeNull();
  });

  it("임계값 옵션을 바꾸면 같은 입력도 다르게 판정한다", () => {
    const results = detectBgpAnomalies(
      [snap({ resource: "AS3356", announcedPrefixesV4: 90 })],
      [baselineSnap({ resource: "AS3356", announcedPrefixesV4: 100 })],
      { anomalyPrefixDropPct: -5, watchPrefixDropPct: -1 },
    );
    expect(results[0]!.status).toBe("anomaly");
    expect(resolveBgpAnomalyOptions({ anomalyPrefixDropPct: -5 }).anomalyPrefixDropPct).toBe(-5);
  });

  it("잘못된 자원 이름의 스냅숏은 버리고, 여러 AS 결과를 요약한다", () => {
    const results = detectBgpAnomalies(
      [
        snap({ resource: "AS3356", announcedPrefixesV4: 100 }),
        snap({ resource: "AS1299", announcedPrefixesV4: 100 }),
        snap({ resource: "AS4134", announcedPrefixesV4: 100 }),
        snap({ resource: "junk" }),
      ],
      [baselineSnap({ resource: "AS3356" }), baselineSnap({ resource: "AS1299" })],
    );
    expect(results.map((r) => r.resource)).toEqual(["AS3356", "AS1299", "AS4134"]);
    const summary = summarizeBgpAnomalies(results);
    expect(summary.total).toBe(3);
    expect(summary.insufficientHistory).toBe(1);
    expect(summary.status).toBe("normal");
  });
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

/** 한 AS의 routing-history 응답 — v4 프리픽스 수를 기준선(b)과 현재(c)로 만들고 가시성은 324로 둔다 */
function historyForAsn(asn: string, baselineV4: number, currentV4: number) {
  const origin = asn.replace(/^AS/i, "");
  const prefixes: HistoryPrefix[] = [];
  const common = Math.min(baselineV4, currentV4);
  const gone = baselineV4 - common;
  const added = currentV4 - common;
  for (let i = 0; i < common; i += 1) {
    prefixes.push({
      prefix: `10.${i}.0.0/16`,
      timelines: [
        { starttime: "2026-12-24T11:00:00", endtime: "2026-12-26T08:00:00", full_peers_seeing: 324 },
      ],
    });
  }
  for (let i = 0; i < gone; i += 1) {
    prefixes.push({
      prefix: `11.${i}.0.0/16`,
      timelines: [
        { starttime: "2026-12-24T11:00:00", endtime: "2026-12-25T15:59:59", full_peers_seeing: 324 },
      ],
    });
  }
  for (let i = 0; i < added; i += 1) {
    prefixes.push({
      prefix: `12.${i}.0.0/16`,
      timelines: [
        { starttime: "2026-12-25T12:00:00", endtime: "2026-12-26T08:00:00", full_peers_seeing: 324 },
      ],
    });
  }
  prefixes.push({
    prefix: "2001:db8::/32",
    timelines: [{ starttime: "2026-12-24T11:00:00", endtime: "2026-12-26T08:00:00", full_peers_seeing: 313 }],
  });
  return historyJson({
    start: "2026-12-24T11:00:00",
    end: "2026-12-26T08:00:00",
    origin,
    prefixes,
  });
}

describe("loadBgpAnomalyScan", () => {
  it("AS당 routing-history 한 번으로 현재와 기준선을 같은 응답에서 재구성한다", async () => {
    const calls: string[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      const asn = url.match(/resource=(AS\d+)/)?.[1] ?? "AS3356";
      return jsonResponse(historyForAsn(asn, 100, 100));
    }) as unknown as typeof fetch;

    const scan = await loadBgpAnomalyScan({
      fetchImpl,
      resources: ["AS3356", "as1299"],
      baselineHours: 24,
      nowMs: Date.parse("2026-12-26T11:00:00Z"),
    });
    expect(scan.watchlist).toEqual(["AS3356", "AS1299"]);
    expect(scan.failures).toEqual([]);
    expect(calls).toHaveLength(2);
    expect(scan.currentSnapshots).toHaveLength(2);
    expect(scan.baselineSnapshots).toHaveLength(2);
    expect(scan.currentSnapshots[0]!.observedAt).toBe("2026-12-26T08:00:00.000Z");
    expect(scan.baselineSnapshots[0]!.observedAt).toBe("2026-12-25T08:00:00.000Z");
    expect(scan.baselineSnapshots[0]!.announcedPrefixesV4).toBe(100);
    // 창은 요청시각 − (baselineHours 24 + 여유 24) = 2026-12-24T11:00
    expect(calls[0]).toContain("starttime=2026-12-24T11%3A00");
  });

  it("기준선보다 현재 프리픽스가 줄면 anomaly로 판정된다", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(historyForAsn("AS3356", 100, 70))) as unknown as typeof fetch;
    const scan = await loadBgpAnomalyScan({ fetchImpl, resources: ["AS3356"], baselineHours: 24 });
    const results = detectBgpAnomalies(scan.currentSnapshots, scan.baselineSnapshots);
    expect(results[0]!.status).toBe("anomaly");
    expect(results[0]!.metrics.announcedPrefixesDropPct.v4).toBe(-30);
  });

  it("한 AS가 실패하면 빼고 failures에 남긴다", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("resource=AS1299")) return new Response("boom", { status: 500 });
      return jsonResponse(historyForAsn("AS3356", 100, 100));
    }) as unknown as typeof fetch;

    const scan = await loadBgpAnomalyScan({ fetchImpl, resources: ["AS3356", "AS1299"] });
    expect(scan.currentSnapshots.map((s) => s.resource)).toEqual(["AS3356"]);
    expect(scan.baselineSnapshots.map((s) => s.resource)).toEqual(["AS3356"]);
    expect(scan.failures).toEqual([{ resource: "AS1299", phase: "current", error: "upstream_http_500" }]);
  });

  it("응답이 status ok가 아니면 invalid_payload로 실패 처리한다", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ status: "error", data: {} })) as unknown as typeof fetch;
    const scan = await loadBgpAnomalyScan({ fetchImpl, resources: ["AS3356"] });
    expect(scan.currentSnapshots).toEqual([]);
    expect(scan.failures).toEqual([{ resource: "AS3356", phase: "current", error: "invalid_payload" }]);
  });

  it("기준선 시각이 응답 창보다 앞이면 지어내지 않고 baseline_outside_window로 남긴다", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(
        historyJson({
          start: "2026-12-26T00:00:00",
          end: "2026-12-26T08:00:00",
          prefixes: [
            { prefix: "10.0.0.0/16", timelines: [{ starttime: "2026-12-26T00:00:00", endtime: "2026-12-26T08:00:00", full_peers_seeing: 324 }] },
          ],
        }),
      ),
    ) as unknown as typeof fetch;
    const scan = await loadBgpAnomalyScan({ fetchImpl, resources: ["AS3356"], baselineHours: 24 });
    expect(scan.currentSnapshots).toHaveLength(1);
    expect(scan.baselineSnapshots).toEqual([]);
    expect(scan.failures).toEqual([{ resource: "AS3356", phase: "baseline", error: "baseline_outside_window" }]);
  });

  it("기준선 시각에 활성 프리픽스가 없으면 no_prefixes_at_baseline으로 남긴다", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(
        historyJson({
          start: "2026-12-24T08:00:00",
          end: "2026-12-26T08:00:00",
          prefixes: [
            { prefix: "10.0.0.0/16", timelines: [{ starttime: "2026-12-25T12:00:00", endtime: "2026-12-26T08:00:00", full_peers_seeing: 324 }] },
          ],
        }),
      ),
    ) as unknown as typeof fetch;
    const scan = await loadBgpAnomalyScan({ fetchImpl, resources: ["AS3356"], baselineHours: 24 });
    expect(scan.currentSnapshots).toHaveLength(1);
    expect(scan.baselineSnapshots).toEqual([]);
    expect(scan.failures).toEqual([{ resource: "AS3356", phase: "baseline", error: "no_prefixes_at_baseline" }]);
  });

  it("기본 감시 목록은 AS 번호들이고 전부 정규화돼 있다", () => {
    expect(BGP_ANOMALY_DEFAULT_ASNS.length).toBeGreaterThan(0);
    for (const asn of BGP_ANOMALY_DEFAULT_ASNS) expect(normalizeBgpResource(asn)).toBe(asn);
  });
});
