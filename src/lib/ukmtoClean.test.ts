import { describe, expect, it } from "vitest";
import { repairMaritimeAlert } from "@/lib/maritimeAlertCoords";
import { cleanUkmtoIncidents, isUkmtoTestRecord, type UkmtoCleanView } from "@/lib/ukmtoClean";

function row(over: Partial<UkmtoCleanView> & { id: string }): UkmtoCleanView {
  return {
    incidentNumber: null,
    incidentTypeName: "Attack",
    lat: 13.1,
    lng: 42.9,
    place: "Southern Red Sea",
    vesselName: null,
    detail: "Vessel reports an explosion in close proximity.",
    utcDateOfIncident: "2026-12-15T10:00:00Z",
    utcDateCreated: "2026-12-15T11:00:00Z",
    ...over,
  };
}

const clean = (rows: UkmtoCleanView[]) => cleanUkmtoIncidents(rows, (r) => r);

describe("UKMTO 테스트 글", () => {
  it("2026-12-09 「UKMTO TEST TEST TEST」 글을 뺀다", () => {
    expect(isUkmtoTestRecord(row({ id: "t", detail: "UKMTO TEST TEST TEST" }))).toBe(true);
    expect(isUkmtoTestRecord(row({ id: "t", incidentTypeName: "Test" }))).toBe(true);
    expect(isUkmtoTestRecord(row({ id: "t", detail: "This is a test message, please ignore." }))).toBe(true);
  });

  it("실제 경보에 나오는 test 낱말은 남긴다", () => {
    expect(isUkmtoTestRecord(row({ id: "a", detail: "Vessel observed a missile test launch 40NM south of Aden." }))).toBe(false);
    expect(isUkmtoTestRecord(row({ id: "b", vesselName: "Testarossa" }))).toBe(false);
  });
});

describe("UKMTO 같은 사건 중복", () => {
  it("같은 해 같은 사건 번호 세 건은 가장 늦게 게시한 한 건만 남긴다", () => {
    const rows = [
      row({ id: "a", incidentNumber: 250, utcDateCreated: "2026-12-15T11:00:00Z" }),
      row({ id: "b", incidentNumber: 250, utcDateCreated: "2026-12-15T15:00:00Z", detail: "UPDATE 001: crew safe." }),
      row({ id: "c", incidentNumber: 250, utcDateCreated: "2026-12-15T12:00:00Z" }),
    ];
    const out = clean(rows);
    expect(out.kept.map((r) => r.id)).toEqual(["b"]);
    expect(out.droppedDuplicate.map((r) => r.id).sort()).toEqual(["a", "c"]);
  });

  it("번호가 엉뚱해도(28082035) 사건 시각과 좌표가 같으면 한 사건으로 본다", () => {
    const rows = [
      row({ id: "a", incidentNumber: 253, lat: 26.5, lng: 56.4, utcDateOfIncident: "2026-12-17T20:06:00Z", utcDateCreated: "2026-12-17T21:00:00Z" }),
      row({ id: "b", incidentNumber: 28082035, lat: 26.5, lng: 56.4, utcDateOfIncident: "2026-12-17T20:06:30Z", utcDateCreated: "2026-12-17T22:00:00Z" }),
    ];
    expect(clean(rows).kept.map((r) => r.id)).toEqual(["b"]);
  });

  it("번호도 좌표도 다르게 다시 올라온 글은 같은 날 같은 상세 문구면 한 사건으로 본다", () => {
    const detail = "Incident 22NM north of Fujairah, UAE. Master reported a small craft approaching at speed and firing.";
    const rows = [
      row({ id: "a", incidentNumber: 253, lat: 25.6, lng: 56.4, detail, utcDateOfIncident: "2026-12-17T20:06:00Z", utcDateCreated: "2026-12-17T21:00:00Z" }),
      row({ id: "b", incidentNumber: 28082035, lat: 5.6, lng: 6.4, detail, utcDateOfIncident: "2026-12-17T20:30:00Z", utcDateCreated: "2026-12-17T22:00:00Z" }),
    ];
    expect(clean(rows).kept.map((r) => r.id)).toEqual(["b"]);
  });

  it("짧은 상세 문구가 같다고 다른 사건을 묶지 않는다", () => {
    const rows = [
      row({ id: "a", incidentNumber: 301, lat: 12, lng: 44, detail: "Vessel reported an incident", utcDateOfIncident: "2026-12-17T01:00:00Z" }),
      row({ id: "b", incidentNumber: 302, lat: 26, lng: 56, detail: "Vessel reported an incident", utcDateOfIncident: "2026-12-17T05:00:00Z" }),
    ];
    expect(clean(rows).kept.map((r) => r.id)).toEqual(["a", "b"]);
  });

  it("다른 해의 같은 번호, 다른 사건은 그대로 둔다", () => {
    const rows = [
      row({ id: "a", incidentNumber: 12, utcDateOfIncident: "2025-02-01T00:00:00Z" }),
      row({ id: "b", incidentNumber: 12, utcDateOfIncident: "2026-02-01T00:00:00Z" }),
      row({ id: "c", incidentNumber: 13, utcDateOfIncident: "2026-02-02T00:00:00Z", lat: 12, lng: 44 }),
    ];
    expect(clean(rows).kept.map((r) => r.id)).toEqual(["a", "b", "c"]);
  });
});

describe("UKMTO 사건 248 좌표", () => {
  it("알제리에 찍힌 원천 좌표(28.25, 5.04)를 상세 문구의 걸프 해상 좌표로 되돌린다", () => {
    const fixed = repairMaritimeAlert({
      lat: 28.25,
      lng: 5.04,
      region: "IO",
      place: "Northern Arabian Gulf",
      detail: "Incident 96NM east of Ras Al Khafji, Saudi Arabia.",
    });
    expect(fixed.coordRepaired).toBe(true);
    expect(fixed.lng).toBeGreaterThan(48);
    expect(fixed.lng).toBeLessThan(52);
    expect(fixed.lat).toBeGreaterThan(27);
    expect(fixed.lat).toBeLessThan(30);
  });
});

describe("선명 칸 정리 (2026-12-23)", () => {
  it("선종 약자·문장 부호는 이름이 아니다", async () => {
    const { cleanUkmtoVesselName } = await import("@/lib/ukmtoClean");
    for (const raw of ["tkr", "Cargo", ".", " - ", "MV", "M/T", "unknown", "N/A", "Bulk Carrier", "tkr.", "vsl", "LNG TKR", "LPG tanker", "crude tanker", "general cargo"]) {
      expect(cleanUkmtoVesselName(raw)).toBe(null);
    }
  });
  it("실제 선명은 그대로 둔다", async () => {
    const { cleanUkmtoVesselName } = await import("@/lib/ukmtoClean");
    expect(cleanUkmtoVesselName("MV SOUNION")).toBe("MV SOUNION");
    expect(cleanUkmtoVesselName("Eternity C")).toBe("Eternity C");
    expect(cleanUkmtoVesselName("Cargo Star")).toBe("Cargo Star");
  });
});
