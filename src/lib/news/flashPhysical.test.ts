import { describe, expect, it } from "vitest";
import { stackItemFromLiveua, type StackItem } from "@/lib/incidentStack/build";
import type { LiveuamapEvent } from "@/lib/liveuamap/types";
import { computeFlashVerdict, flashVerdictBasis, flashVerdictTitle, type FlashVerdictInfo } from "./flashVerdict";
import {
  applyFlashPhysical,
  flashPhysicalAnchor,
  parseFlashPhysical,
  physicalOccurrence,
  type FlashPhysical,
  type FlashPhysicalEvidence,
} from "./flashPhysical";
import { flashVerdictFor } from "./flashVerdictFor";

const AT = Date.parse("2026-12-19T22:00:00Z");

function ev(over: Partial<LiveuamapEvent> = {}): LiveuamapEvent {
  return {
    id: "lv1",
    regionId: "ukraine",
    resid: 1,
    theater: "europe",
    lat: 50.45,
    lng: 30.52,
    title: "Russian drone strike hit an energy facility in Kyiv, explosions reported",
    body: "",
    sourceUrl: "https://example.com/post",
    publishedAt: new Date(AT).toISOString(),
    tags: [],
    ...over,
  } as LiveuamapEvent;
}

function item(over: Partial<LiveuamapEvent> = {}): StackItem {
  return stackItemFromLiveua(ev(over), false)!;
}

function info(verdict: FlashVerdictInfo["verdict"], independentCount = 1): FlashVerdictInfo {
  return { verdict, independentCount, sources: independentCount ? ["Kyiv Independent"] : [], partyOnly: false };
}

const FIRMS: FlashPhysicalEvidence = { kind: "firms", strength: "medium", distanceKm: 3.2, timeDeltaMinutes: 40 };
const NEPTUN: FlashPhysicalEvidence = { kind: "neptun", strength: "medium", distanceKm: 12, timeDeltaMinutes: -20 };

function phys(...evidence: FlashPhysicalEvidence[]): FlashPhysical {
  return { checkedAt: "2026-12-19T23:00:00Z", evidence, unavailable: [] };
}

describe("flashPhysicalAnchor", () => {
  it("좌표를 준 Liveuamap 타격 글은 타격 앵커가 된다", () => {
    expect(flashPhysicalAnchor(item())).toEqual({ id: "lv1", lat: 50.45, lng: 30.52, at: AT, kind: "strike" });
  });

  it("타격 글이 아니면 대조하지 않는다", () => {
    expect(flashPhysicalAnchor(item({ title: "Zelensky met European leaders in Kyiv to discuss aid" }))).toBeNull();
  });

  it("RSS 속보는 좌표를 지명에서 짐작한 값이라 대조하지 않는다", () => {
    const rss = { ...item(), source: "rss" as const, liveua: undefined };
    expect(flashPhysicalAnchor(rss)).toBeNull();
  });

  it("UKMTO 경보는 해상 앵커이고, 자기 자신을 근거로 다시 세지 않는다", () => {
    const u = { ...item(), source: "ukmto" as const, liveua: undefined };
    expect(flashPhysicalAnchor(u)).toMatchObject({ kind: "maritime", selfUkmto: true });
  });
});

describe("physicalOccurrence — 사건 파일 규칙", () => {
  it("서로 다른 종류의 중 근거 2개면 확인", () => {
    expect(physicalOccurrence([FIRMS, NEPTUN])).toBe("confirmed");
  });

  it("같은 종류 중 근거 2개는 일부 확인", () => {
    expect(physicalOccurrence([FIRMS, { ...FIRMS, distanceKm: 5 }])).toBe("partial");
  });
});

describe("applyFlashPhysical", () => {
  it("물리 근거가 없으면 판정을 그대로 둔다", () => {
    expect(applyFlashPhysical(info("solo"), undefined)).toEqual(info("solo"));
    expect(applyFlashPhysical(info("solo"), phys())).toEqual(info("solo"));
  });

  it("센서 2종이면 단독 보도·자료 없음은 유력, 유력은 확인으로 한 칸 올린다", () => {
    expect(applyFlashPhysical(info("solo"), phys(FIRMS, NEPTUN)).verdict).toBe("likely");
    expect(applyFlashPhysical(info("nodata", 0), phys(FIRMS, NEPTUN)).verdict).toBe("likely");
    const up = applyFlashPhysical(info("likely"), phys(FIRMS, NEPTUN));
    expect(up.verdict).toBe("confirmed");
    expect(up.physical).toMatchObject({ occurrence: "confirmed", raisedFrom: "likely" });
  });

  it("센서 1종이면 단독 보도만 유력으로 올리고, 자료 없음·유력은 그대로", () => {
    expect(applyFlashPhysical(info("solo"), phys(FIRMS)).verdict).toBe("likely");
    expect(applyFlashPhysical(info("nodata", 0), phys(FIRMS)).verdict).toBe("nodata");
    const likely = applyFlashPhysical(info("likely"), phys(FIRMS));
    expect(likely.verdict).toBe("likely");
    // 올리지 않았어도 무엇이 잡혔는지는 남긴다
    expect(likely.physical?.raisedFrom).toBeNull();
    expect(likely.physical?.evidence).toHaveLength(1);
  });

  it("약 근거만으로는 아무것도 바꾸지 않는다", () => {
    const weak = { ...FIRMS, strength: "weak" as const };
    expect(applyFlashPhysical(info("solo"), phys(weak, { ...NEPTUN, strength: "weak" }))).toEqual(info("solo"));
  });

  it("확인은 더 올라가지 않고, 내리지도 않는다", () => {
    expect(applyFlashPhysical(info("confirmed", 2), phys(FIRMS, NEPTUN)).verdict).toBe("confirmed");
  });
});

describe("배지 근거 문장", () => {
  it("물리 근거가 올렸으면 매체 문장은 올리기 전 칸으로 쓰고, 무엇이 근거였는지 적는다", () => {
    const raised = applyFlashPhysical(info("solo"), phys(FIRMS, NEPTUN));
    const ko = flashVerdictBasis(raised, "ko");
    expect(ko).toContain("단독 보도입니다: Kyiv Independent.");
    expect(ko).toContain("위성 열점(FIRMS) 3.2km·+40분");
    expect(ko).toContain("공습 위협 항적(NEPTUN) 12km·−20분");
    expect(ko).toContain("보도로는 단독 보도였고, 서로 다른 센서 2종이 받쳐 유력으로 올렸습니다.");
    const en = flashVerdictBasis(raised, "en");
    expect(en).toContain("Press reports alone gave Single report; 2 different sensors moved it up to Likely.");
  });

  it("올린 칸의 툴팁은 매체 수 규칙 대신 근거 줄을 쓴다", () => {
    const raised = applyFlashPhysical(info("likely"), phys(FIRMS, NEPTUN));
    const title = flashVerdictTitle(raised, "ko");
    expect(title.startsWith("확인 · ")).toBe(true);
    expect(title).not.toContain("서로 다른 독립 매체 2곳 이상이 보도했고");
    expect(title).toContain("받쳐 확인으로 올렸습니다");
  });

  it("물리 근거가 없으면 문장은 예전과 같다", () => {
    const plain = computeFlashVerdict([{ publisher: "Reuters", source: "Reuters", trustTier: 1 }]);
    expect(flashVerdictBasis(plain, "ko")).toBe("1등급 매체 한 곳이 보도했습니다: Reuters. 다른 매체가 아직 받쳐 주지 않습니다.");
  });
});

describe("flashVerdictFor + 물리 근거 표", () => {
  it("표에 있는 속보만 올리고, 없는 속보는 매체 판정 그대로", () => {
    const it1 = item();
    const lookup = new Map([[it1.id, phys(FIRMS, NEPTUN)]]);
    expect(flashVerdictFor(it1, [], undefined, lookup).info.verdict).toBe("likely");
    expect(flashVerdictFor(it1, []).info.verdict).toBe("nodata");
    expect(flashVerdictFor({ ...it1, id: "other" }, [], undefined, lookup).info.verdict).toBe("nodata");
  });
});

describe("parseFlashPhysical", () => {
  it("모르는 종류·깨진 값은 버린다", () => {
    const parsed = parseFlashPhysical({
      checkedAt: "2026-12-19T23:00:00Z",
      evidence: [
        { kind: "firms", strength: "medium", distanceKm: 3, timeDeltaMinutes: 10 },
        { kind: "ais", strength: "medium" },
        { kind: "neptun", strength: "huge" },
        { kind: "ukmto", strength: "medium", distanceKm: "far" },
      ],
      unavailable: ["air-raid", 3],
    });
    expect(parsed?.evidence).toEqual([
      { kind: "firms", strength: "medium", distanceKm: 3, timeDeltaMinutes: 10 },
      { kind: "ukmto", strength: "medium", distanceKm: null, timeDeltaMinutes: null },
    ]);
    expect(parsed?.unavailable).toEqual(["air-raid"]);
    expect(parseFlashPhysical({ evidence: [] })).toBeNull();
  });
});
