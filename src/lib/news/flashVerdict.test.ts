import { describe, expect, it } from "vitest";
import {
  computeFlashVerdict,
  FLASH_VERDICT_INK,
  FLASH_VERDICT_TONE,
  FLASH_VERDICTS,
  flashVerdictBasis,
  flashVerdictHint,
  flashVerdictLabel,
  flashVerdictLegend,
  flashVerdictNote,
  flashVerdictRule,
  flashVerdictTitle,
} from "@/lib/news/flashVerdict";

const item = (
  source: string,
  trustTier: 1 | 2 | 3,
  publisher?: string,
  text?: { title?: string; summary?: string },
) => ({
  source,
  publisher,
  trustTier,
  ...text,
});

describe("computeFlashVerdict", () => {
  it("1등급 포함 독립 매체 둘 이상이면 확인", () => {
    const v = computeFlashVerdict([item("Reuters", 1), item("Al Jazeera", 2)]);
    expect(v.verdict).toBe("confirmed");
    expect(v.independentCount).toBe(2);
    expect(v.sources).toEqual(["Reuters", "Al Jazeera"]);
  });

  it("같은 매체가 여러 건이면 한 곳으로 센다", () => {
    const v = computeFlashVerdict([
      item("Reuters", 1),
      item("Reuters World", 1, "Reuters"),
      item("reuters", 1),
    ]);
    expect(v.independentCount).toBe(1);
    expect(v.verdict).toBe("likely");
  });

  it("2등급 둘만 있으면 유력 (1등급이 빠져 있다)", () => {
    const v = computeFlashVerdict([item("Al Jazeera", 2), item("Times of Israel", 2)]);
    expect(v.verdict).toBe("likely");
    expect(v.independentCount).toBe(2);
  });

  it("독립 매체 한 곳이면 유력", () => {
    const v = computeFlashVerdict([item("BBC", 1)]);
    expect(v.verdict).toBe("likely");
    expect(v.partyOnly).toBe(false);
  });

  it("국영·당사자 발표만 있으면 자료 없음 — 많아도 서로 받쳐 주지 않는다", () => {
    const v = computeFlashVerdict([item("TASS", 3), item("RT", 3), item("Xinhua", 3)]);
    expect(v.verdict).toBe("nodata");
    expect(v.independentCount).toBe(0);
    expect(v.partyOnly).toBe(true);
  });

  it("독립 한 곳 + 당사자 발표는 유력이고 당사자 표시가 남는다", () => {
    const v = computeFlashVerdict([item("Reuters", 1), item("TASS", 3)]);
    expect(v.verdict).toBe("likely");
    expect(v.partyOnly).toBe(true);
  });

  it("1등급이 아닌 매체 한 곳뿐이면 단독 보도", () => {
    const v = computeFlashVerdict([item("Al Jazeera", 2)]);
    expect(v.verdict).toBe("solo");
    expect(v.independentCount).toBe(1);
  });

  it("단독 보도에 1등급 매체가 붙으면 확인으로 오른다", () => {
    expect(computeFlashVerdict([item("Times of Israel", 2)]).verdict).toBe("solo");
    expect(computeFlashVerdict([item("Times of Israel", 2), item("Reuters", 1)]).verdict).toBe("confirmed");
  });

  it("1등급 한 곳이 혼자 보도해도 단독 보도가 아니라 유력", () => {
    expect(computeFlashVerdict([item("Reuters", 1)]).verdict).toBe("likely");
    expect(computeFlashVerdict([item("Al Jazeera", 2)]).verdict).not.toBe(
      computeFlashVerdict([item("Reuters", 1)]).verdict,
    );
  });

  it("단독 보도 + 국영 발표는 그대로 단독 보도 (국영은 받쳐 주지 않는다)", () => {
    const v = computeFlashVerdict([item("Al Jazeera", 2), item("TASS", 3)]);
    expect(v.verdict).toBe("solo");
    expect(v.partyOnly).toBe(true);
  });

  it("데스크가 확인되지 않은 매체는 독립 매체로 세지 않는다 — 점검에서 본 Facebook·여행 블로그", () => {
    const facebook = { source: "Facebook", trustTier: 2 as const, link: "https://www.facebook.com/somepage/posts/1" };
    const blog = { source: "Wanderlust Travel Diaries", trustTier: 2 as const };
    const v = computeFlashVerdict([facebook, blog]);
    expect(v.verdict).toBe("solo");
    expect(v.independentCount).toBe(0);
    expect(v.unvettedCount).toBe(2);
    expect(flashVerdictBasis(v, "ko")).toContain("편집 데스크가 확인되지 않은 곳만 보도했습니다");
  });

  it("목록 밖 매체가 둘 붙어도 1등급 한 곳의 유력을 확인으로 올리지 못한다", () => {
    const v = computeFlashVerdict([item("Reuters", 1), { source: "Some Local Blog", trustTier: 2 }]);
    expect(v.verdict).toBe("likely");
    expect(v.independentCount).toBe(1);
  });

  it("데스크가 없는 곳의 「(Reuters)」 표기로 통신사 등급을 얻지 못한다", () => {
    const v = computeFlashVerdict([
      { source: "Random Blog", trustTier: 2, title: "KYIV (Reuters) - Strike hits port", link: "https://randomblog.blogspot.com/x" },
    ]);
    expect(v.verdict).toBe("solo");
    expect(v.independentCount).toBe(0);
  });

  it("수집할 때 가린 결과(outletVetted)를 그대로 쓴다", () => {
    const v = computeFlashVerdict([
      { source: "Kathimerini", trustTier: 2, outletVetted: true },
      { source: "Al Jazeera", trustTier: 2, outletVetted: true },
    ]);
    expect(v.verdict).toBe("likely");
    expect(v.independentCount).toBe(2);
  });

  it("빈 목록은 자료 없음", () => {
    expect(computeFlashVerdict([]).verdict).toBe("nodata");
  });

  it("자료 없음 근거 문장 — 당사자 발표가 없으면 「국영·당사자 발표뿐」이라고 하지 않는다", () => {
    const empty = computeFlashVerdict([]);
    expect(empty.partyOnly).toBe(false);
    expect(flashVerdictBasis(empty, "ko")).toContain("독립 매체 보도를 아직 찾지 못했습니다");
    expect(flashVerdictBasis(empty, "ko")).not.toContain("국영·당사자");
    expect(flashVerdictBasis(empty, "en")).not.toContain("Only state or party");

    const party = computeFlashVerdict([item("TASS", 3)]);
    expect(party.partyOnly).toBe(true);
    expect(flashVerdictBasis(party, "ko")).toContain("국영·당사자 발표뿐입니다");
    expect(flashVerdictBasis(party, "en")).toContain("Only state or party statements");
  });
});

describe("통신사 재전재", () => {
  it("통신사 기사를 받아 쓴 매체는 그 통신사 한 곳으로 센다", () => {
    const v = computeFlashVerdict([
      item("Reuters", 1),
      item("BBC", 1, undefined, { title: "KYIV (Reuters) - Russia launches drones at Odesa" }),
    ]);
    expect(v.independentCount).toBe(1);
    expect(v.verdict).toBe("likely");
    expect(v.sources).toEqual(["Reuters"]);
    expect(v.wireMerged).toBe(1);
  });

  it("통신사 기사가 목록에 없어도, 둘 다 같은 통신사를 인용하면 한 곳이다", () => {
    const v = computeFlashVerdict([
      item("BBC", 1, undefined, { summary: "Drones hit the port, according to Reuters." }),
      item("Al Jazeera", 2, undefined, { summary: "A port official told Reuters that two berths burned." }),
    ]);
    expect(v.independentCount).toBe(1);
    expect(v.verdict).toBe("likely");
    expect(v.sources).toEqual(["Reuters"]);
    expect(v.wireMerged).toBe(2);
  });

  it("통신사와 자체 취재 매체는 서로 다른 곳이다", () => {
    const v = computeFlashVerdict([
      item("Reuters", 1),
      item("Al Jazeera", 2, undefined, { title: "Gaza ceasefire talks resume in Cairo" }),
    ]);
    expect(v.verdict).toBe("confirmed");
    expect(v.independentCount).toBe(2);
    expect(v.wireMerged).toBe(0);
  });

  it("서로 다른 통신사는 별개의 출처다", () => {
    const v = computeFlashVerdict([
      item("Reuters", 1),
      item("AP News", 1),
      item("The Hindu", 2, undefined, { title: "NEW DELHI (PTI) - Talks begin" }),
    ]);
    expect(v.independentCount).toBe(3);
    expect(v.verdict).toBe("confirmed");
  });

  it("(AP)가 지역 약어일 때는 통신사로 보지 않는다", () => {
    const v = computeFlashVerdict([
      item("Reuters", 1),
      item("The Hindu", 2, undefined, { title: "Andhra Pradesh (AP) officials said floods worsened" }),
    ]);
    expect(v.independentCount).toBe(2);
    expect(v.wireMerged).toBe(0);
  });

  it("국영·당사자 매체는 통신사를 인용해도 센 수에 들어가지 않는다", () => {
    const v = computeFlashVerdict([
      item("TASS", 3, undefined, { title: "MOSCOW (Reuters) - Kremlin says talks failed" }),
    ]);
    expect(v.verdict).toBe("nodata");
    expect(v.independentCount).toBe(0);
  });
});

describe("라벨·근거", () => {
  it("랜딩과 같은 말을 쓴다", () => {
    expect(flashVerdictLabel("confirmed", "ko")).toBe("확인");
    expect(flashVerdictLabel("likely", "ko")).toBe("유력");
    expect(flashVerdictLabel("nodata", "ko")).toBe("자료 없음");
  });

  it("근거 문장에 매체 수와 이름이 들어간다", () => {
    const info = computeFlashVerdict([item("Reuters", 1), item("BBC", 1)]);
    expect(flashVerdictBasis(info, "ko")).toContain("2곳");
    expect(flashVerdictBasis(info, "ko")).toContain("Reuters");
  });

  it("통신사로 합친 매체가 있으면 근거 문장이 그 사실을 말한다", () => {
    const info = computeFlashVerdict([
      item("Reuters", 1),
      item("BBC", 1, undefined, { title: "KYIV (Reuters) - Drones hit Odesa" }),
      item("Al Jazeera", 2),
    ]);
    expect(info.verdict).toBe("confirmed");
    expect(flashVerdictBasis(info, "ko")).toContain("2곳");
    expect(flashVerdictBasis(info, "ko")).toContain("1곳은 그 통신사 한 곳으로 셌습니다");
    expect(flashVerdictBasis(info, "en")).toContain("count as that wire once");
  });

  it("주의 문구는 사실 판정이 아니라고 말한다", () => {
    expect(flashVerdictNote("ko")).toContain("판정은 아닙니다");
    expect(flashVerdictNote("en")).toContain("does not rule on whether it is true");
  });

  it("영어 이름도 한 벌만 쓴다 — 자료 없음은 No data", () => {
    expect(flashVerdictLabel("confirmed", "en")).toBe("Confirmed");
    expect(flashVerdictLabel("likely", "en")).toBe("Likely");
    expect(flashVerdictLabel("solo", "en")).toBe("Single report");
    expect(flashVerdictLabel("solo", "ko")).toBe("단독 보도");
    expect(flashVerdictLabel("nodata", "en")).toBe("No data");
  });
});

describe("범례·툴팁", () => {
  it("네 칸을 언제나 확인 → 유력 → 단독 보도 → 자료 없음 순서로 돌려준다", () => {
    expect(FLASH_VERDICTS).toEqual(["confirmed", "likely", "solo", "nodata"]);
    const legend = flashVerdictLegend("ko");
    expect(legend.map((t) => t.label)).toEqual(["확인", "유력", "단독 보도", "자료 없음"]);
    expect(legend.map((t) => t.verdict)).toEqual(["confirmed", "likely", "solo", "nodata"]);
  });

  it("한 줄 뜻은 독립 매체를 몇 곳 셌는지로 말한다", () => {
    expect(flashVerdictHint("confirmed", "ko")).toContain("2곳 이상");
    expect(flashVerdictHint("likely", "ko")).toContain("1등급 매체 1곳");
    expect(flashVerdictHint("solo", "ko")).toContain("유력으로 올라갑니다");
    expect(flashVerdictHint("nodata", "ko")).toContain("독립 보도가 없습니다");
    expect(flashVerdictHint("confirmed", "en")).toContain("Two or more independent outlets");
  });

  it("범례의 짧은 규칙은 네 칸을 한눈에 가른다", () => {
    expect(flashVerdictRule("confirmed", "ko")).toBe("독립 2곳 이상(1등급 포함)");
    expect(flashVerdictRule("likely", "ko")).toBe("1등급 1곳 또는 독립 2곳 이상");
    expect(flashVerdictRule("solo", "ko")).toBe("1등급 아닌 1곳");
    expect(flashVerdictRule("nodata", "ko")).toBe("독립 보도 없음");
    expect(flashVerdictLegend("ko").map((t) => t.rule)).toEqual([
      "독립 2곳 이상(1등급 포함)",
      "1등급 1곳 또는 독립 2곳 이상",
      "1등급 아닌 1곳",
      "독립 보도 없음",
    ]);
  });

  it("결(색)은 확인 초록 · 유력 호박 · 단독 보도 갈색 · 자료 없음 회색으로 고정한다", () => {
    expect(FLASH_VERDICT_TONE).toEqual({ confirmed: "ok", likely: "warn", solo: "solo", nodata: "muted" });
    expect(Object.keys(FLASH_VERDICT_INK)).toEqual(["confirmed", "likely", "solo", "nodata"]);
  });

  it("배지 툴팁은 이름·뜻·지금 근거를 한 줄에 담는다", () => {
    const info = computeFlashVerdict([item("Reuters", 1), item("BBC", 1)]);
    const title = flashVerdictTitle(info, "ko");
    expect(title).toMatch(/^확인 · /);
    // 화면 문구에는 엠대시를 쓰지 않는다
    expect(title).not.toContain("—");
    expect(title).toContain("2곳");
    expect(title).toContain("Reuters");
  });
});
