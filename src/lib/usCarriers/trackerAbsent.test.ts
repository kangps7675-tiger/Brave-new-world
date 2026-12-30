import { describe, expect, it } from "vitest";
import { US_CARRIERS_SEED, type UsCarrier } from "@/data/usCarriers";
import type { ShipMovementReportDraft } from "@/lib/shipMovements/types";
import { buildCarrierSnapshot, markTrackerAbsent } from "@/lib/usCarriers/buildSnapshot";
import {
  carrierEvidenceDisplay,
  carrierTrackerAbsentLabel,
} from "@/lib/maritime/navalEvidenceValidator";

const filler = "Photo caption and unrelated destroyer notes. ".repeat(60);

function tracker(body: string, day = "2026-12-28"): ShipMovementReportDraft {
  return {
    id: "r",
    source: "usni-fleet-tracker",
    sourceLabel: "USNI News",
    url: "https://news.usni.org/2026/12/28/usni-news-fleet-and-marine-tracker-dec-28-2026",
    title: "USNI News Fleet and Marine Tracker: Dec. 28, 2026",
    titleKo: "",
    titleEn: "",
    summaryKo: null,
    summaryEn: null,
    publishedAt: `${day}T18:58:00.000Z`,
    weekStart: null,
    contentHash: "h",
    rawExcerpt: body,
  } as ShipMovementReportDraft;
}

const deployed = (id: string, asOf?: string): UsCarrier => {
  const c = US_CARRIERS_SEED.find((x) => x.id === id)!;
  return { ...c, status: "deployed", asOf };
};

describe("최신 트래커에 없는 배치 중 항모", () => {
  const body =
    `Aircraft carrier USS Theodore Roosevelt (CVN-71) is operating in the Arabian Sea. ` +
    `USS George H.W. Bush (CVN-77) is operating in the Arabian Sea. ${filler}`;

  it("트래커 본문에 이름이 없고 asOf가 더 오래된 deployed 함에 발행일을 단다", () => {
    const vinson = deployed("cvn-70", "2026-12-14");
    const out = markTrackerAbsent([vinson], [tracker(body)]);
    expect(out[0]!.trackerAbsentAsOf).toBe("2026-12-28");
  });

  it("트래커에 나온 함은 표시를 지운다", () => {
    const tr = { ...deployed("cvn-71", "2026-12-21"), trackerAbsentAsOf: "2026-12-21" };
    const out = markTrackerAbsent([tr], [tracker(body)]);
    expect(out[0]!.trackerAbsentAsOf).toBeUndefined();
  });

  it("항구·정비 함은 건드리지 않는다", () => {
    const ford = US_CARRIERS_SEED.find((c) => c.id === "cvn-78")!;
    expect(markTrackerAbsent([ford], [tracker(body)])[0]!.trackerAbsentAsOf).toBeUndefined();
  });

  it("트래커보다 새 근거가 있는 함은 건드리지 않는다", () => {
    const vinson = deployed("cvn-70", "2026-12-29");
    expect(markTrackerAbsent([vinson], [tracker(body)])[0]!.trackerAbsentAsOf).toBeUndefined();
  });

  it("발췌처럼 짧은 보도나 함이 하나도 안 잡힌 보도로는 판단하지 않는다", () => {
    const vinson = deployed("cvn-70", "2026-12-14");
    expect(markTrackerAbsent([vinson], [tracker("USS Theodore Roosevelt (CVN-71) is in the Arabian Sea.")])[0]!.trackerAbsentAsOf).toBeUndefined();
    expect(markTrackerAbsent([vinson], [tracker(filler)])[0]!.trackerAbsentAsOf).toBeUndefined();
  });

  it("buildCarrierSnapshot이 실제로 표시를 단다", () => {
    const prev = [deployed("cvn-70", "2026-12-14")];
    const snap = buildCarrierSnapshot(prev, [tracker(body)], "rss");
    expect(snap.carriers.find((c) => c.id === "cvn-70")!.trackerAbsentAsOf).toBe("2026-12-28");
  });

  it("경고 문구와 화면 표시 묶음이 위치 미확인을 말한다", () => {
    const vinson = { ...deployed("cvn-70", "2026-12-14"), trackerAbsentAsOf: "2026-12-28" };
    expect(carrierTrackerAbsentLabel(vinson, "ko")).toContain("위치 미확인");
    const shown = carrierEvidenceDisplay(vinson, "ko", Date.parse("2026-12-30T00:00:00Z"));
    expect(shown.isStale).toBe(true);
    expect(shown.staleLabel).toContain("2026-12-28");
    expect(carrierTrackerAbsentLabel({ ...vinson, status: "home" }, "ko")).toBeNull();
  });
});

describe("미 항모 근거 노후 기준은 10일이다", () => {
  const now = Date.parse("2026-12-30T00:00:00Z");
  const base = US_CARRIERS_SEED.find((c) => c.id === "cvn-71")!;

  it("12일 전 근거는 노후, 3일 전 근거는 아니다", () => {
    expect(carrierEvidenceDisplay({ ...base, asOf: "2026-12-18" }, "ko", now).isStale).toBe(true);
    expect(carrierEvidenceDisplay({ ...base, asOf: "2026-12-27" }, "ko", now).isStale).toBe(false);
  });

  it("시드의 링컨·니미츠·포드는 근거 날짜와 출처를 갖고, 옛 위치가 아니다", () => {
    const get = (id: string) => US_CARRIERS_SEED.find((c) => c.id === id)!;
    expect(get("cvn-72").location).toContain("Kitsap");
    expect(get("cvn-72").status).toBe("maintenance");
    expect(get("cvn-68").location).toContain("Norfolk");
    expect(get("cvn-78").status).toBe("maintenance");
    for (const id of ["cvn-68", "cvn-72", "cvn-78"]) {
      expect(get(id).asOf).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(get(id).evidenceUrl).toMatch(/^https:\/\//);
    }
  });
});
