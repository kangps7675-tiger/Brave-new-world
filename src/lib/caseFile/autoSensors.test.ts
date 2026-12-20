import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppDb } from "@/db/client";
import type { CaseIncident } from "@/lib/caseFile/types";

const firmsMock = vi.fn();
const airRaidMock = vi.fn();

vi.mock("@/lib/caseFile/serverFreeze", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/caseFile/serverFreeze")>();
  return {
    ...actual,
    freezeFirmsEvidence: (...args: unknown[]) => firmsMock(...args),
    freezeAirRaidEvidence: (...args: unknown[]) => airRaidMock(...args),
  };
});

const { buildAutoSensorLinks, ukmtoLink } = await import("@/lib/caseFile/autoSensors");
const { sealServerFrozenPayload } = await import("@/lib/caseFile/serverFreeze");
const { computeClaimVerdict } = await import("@/lib/caseFile/verdict");

beforeAll(() => {
  process.env.CASE_EVIDENCE_HMAC_SECRET = "vitest-case-evidence-hmac";
});

const db = {} as AppDb;
const AT = "2026-12-19T22:00:00.000Z";

const incident: CaseIncident = {
  place: { label: "", lat: 50.45, lng: 30.52, precision: "source", source: "impact" },
  occurredAt: AT,
  occurredAtSource: "article",
};

function firmsResult(pick: { distanceKm: number; confidence: string | null; acqTime?: string } | null) {
  return {
    payload: sealServerFrozenPayload({
      serverProven: true,
      sourceKind: "firms",
      queriedAt: AT,
      query: { lat: 50.45, lng: 30.52 },
      resultHash: "",
      resultCount: pick ? 1 : 0,
      results: pick ? { pick } : { hits: [] },
    }),
    pick: pick
      ? {
          id: "f1",
          lat: 50.47,
          lng: 30.5,
          distanceKm: pick.distanceKm,
          acqDate: "2026-12-19",
          acqTime: pick.acqTime ?? "2240",
          frp: 12,
          confidence: pick.confidence,
        }
      : null,
    hits: pick ? 1 : 0,
  };
}

function airRaidResult(opts: { threat?: boolean; tzevaExact?: boolean; none?: boolean }) {
  const threat = opts.threat
    ? { id: "t1", threatId: "t1", threatType: "Shahed", lat: 50.5, lon: 30.6, distanceKm: 8, sampledAt: "2026-12-19T21:40:00Z" }
    : null;
  const alert =
    opts.tzevaExact !== undefined
      ? { id: "a1", source: "tzeva-adom", regionName: "Sderot", startedAt: "2026-12-19T21:55:00Z", distanceKm: 2, evidenceGrade: opts.tzevaExact }
      : null;
  const sourceKind = threat ? "neptun" : alert ? "tzeva-adom" : "neptun";
  return {
    sourceKind,
    search: {},
    payload: sealServerFrozenPayload({
      serverProven: true,
      sourceKind,
      queriedAt: AT,
      query: {},
      resultHash: "",
      resultCount: opts.none ? 0 : 1,
      results: { threat, alert },
      pickId: threat?.id ?? alert?.id,
    }),
  };
}

beforeEach(() => {
  firmsMock.mockReset();
  airRaidMock.mockReset();
});

describe("buildAutoSensorLinks", () => {
  it("타격 사건에 열점·공습 위협이 잡히면 서로 다른 종류 중 근거 2개 — 사건 발생 확인", async () => {
    firmsMock.mockResolvedValue(firmsResult({ distanceKm: 2.6, confidence: "h" }));
    airRaidMock.mockResolvedValue(airRaidResult({ threat: true }));
    const { links, unavailable } = await buildAutoSensorLinks(db, incident, { eventType: "strike" });
    expect(unavailable).toEqual([]);
    expect(links.map((l) => [l.sourceKey.split(":")[0], l.role, l.strength])).toEqual([
      ["firms", "supports", "medium"],
      ["neptun", "supports", "medium"],
    ]);
    expect(links[0]!.relevance?.timeDeltaMinutes).toBe(40);
    expect(computeClaimVerdict({ evidence: links })).toBe("confirmed");
    // 속보 대조는 NASA 보관 자료를 부르지 않는다
    expect(firmsMock.mock.calls[0]![2]).toEqual({ archive: false });
  });

  it("신뢰도 낮은 열점과 구역이 정확히 맞지 않은 경보는 맥락으로만 둔다", async () => {
    firmsMock.mockResolvedValue(firmsResult({ distanceKm: 2.6, confidence: "l" }));
    airRaidMock.mockResolvedValue(airRaidResult({ tzevaExact: false }));
    const { links } = await buildAutoSensorLinks(db, incident, { eventType: "strike" });
    expect(links.every((l) => l.role === "context")).toBe(true);
    expect(computeClaimVerdict({ evidence: links })).toBe("unconfirmed");
  });

  it("정확히 맞은 Tzeva 경보는 뒷받침이다", async () => {
    firmsMock.mockResolvedValue(firmsResult(null));
    airRaidMock.mockResolvedValue(airRaidResult({ tzevaExact: true }));
    const { links } = await buildAutoSensorLinks(db, incident, { eventType: "strike" });
    const tz = links.find((l) => l.sourceKey.startsWith("tzeva-adom"));
    expect(tz?.role).toBe("supports");
    expect(links.find((l) => l.sourceKey.startsWith("firms"))?.role).toBe("context");
  });

  it("사건 시각 ±12시간 밖 열점은 맥락으로 내린다", async () => {
    firmsMock.mockResolvedValue({
      ...firmsResult({ distanceKm: 2, confidence: "h" }),
      pick: { id: "f1", lat: 50.47, lng: 30.5, distanceKm: 2, acqDate: "2026-12-19", acqTime: "0300", frp: 9, confidence: "h" },
    });
    airRaidMock.mockResolvedValue(airRaidResult({ none: true }));
    const { links } = await buildAutoSensorLinks(db, incident, { eventType: "strike" });
    expect(links.find((l) => l.sourceKey.startsWith("firms"))?.role).toBe("context");
  });

  it("타격·해상 사건이 아니거나 위치·시각이 없으면 아무것도 보지 않는다", async () => {
    expect((await buildAutoSensorLinks(db, incident, { eventType: "other" })).links).toEqual([]);
    expect((await buildAutoSensorLinks(db, { ...incident, occurredAt: null }, { eventType: "strike" })).links).toEqual([]);
    expect(firmsMock).not.toHaveBeenCalled();
  });

  it("해상 사건은 공습 기록 대신 UKMTO를 보고, 센서 하나가 실패해도 나머지는 붙인다", async () => {
    firmsMock.mockRejectedValue(new Error("d1 down"));
    const { links, unavailable } = await buildAutoSensorLinks(db, incident, {
      eventType: "maritime",
      ukmto: [
        { id: "u1", incidentTypeName: "Attack", lat: 50.5, lng: 30.6, utcDateOfIncident: "2026-12-19T20:00:00Z" },
      ],
    });
    expect(airRaidMock).not.toHaveBeenCalled();
    expect(unavailable).toEqual(["firms"]);
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({ role: "supports", strength: "medium" });
    expect(links[0]!.sourceKey).toBe("ukmto:u1");
  });

  it("UKMTO 자신의 경보면 UKMTO를 다시 세지 않는다", async () => {
    firmsMock.mockResolvedValue(firmsResult(null));
    const { links } = await buildAutoSensorLinks(db, incident, {
      eventType: "maritime",
      skipUkmto: true,
      ukmto: [{ id: "u1", incidentTypeName: "Attack", lat: 50.45, lng: 30.52, utcDateOfIncident: AT }],
    });
    expect(links.some((l) => l.sourceKey.startsWith("ukmto"))).toBe(false);
  });
});

describe("ukmtoLink", () => {
  it("공격 경보만, 30km·12시간 안만 뒷받침", () => {
    const far = ukmtoLink(incident, [
      { id: "u2", incidentTypeName: "Attack", lat: 51.5, lng: 30.52, utcDateOfIncident: AT },
      { id: "u3", incidentTypeName: "Suspicious Activity", lat: 50.45, lng: 30.52, utcDateOfIncident: AT },
      { id: "u4", incidentTypeName: "Attack", lat: 50.45, lng: 30.52, utcDateOfIncident: "2026-12-18T06:00:00Z" },
    ]);
    expect(far?.role).toBe("context");
    expect(far?.strength).toBe("weak");
  });
});
