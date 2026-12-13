import { describe, expect, it, vi } from "vitest";
import {
  isUsableActivityTitle,
  localizeActivityTitles,
  localizeLandTitles,
  localizeNavalTitles,
  localizeQuoteSummaries,
  needsActivityTitleTranslation,
} from "./activityLocalization";

const CHINESE = "中国海军在南海举行联合演习";
const RUSSIAN = "ВМС РФ провели учения в Чёрном море";
const UKRAINIAN = "ЗСУ відбили атаку на Покровському напрямку";
const JAPANESE = "海上自衛隊の護衛艦が尖閣諸島付近を航行";
const ENGLISH = "Russia holds naval drill in the Black Sea";
const KOREAN = "러시아 해군, 흑해에서 훈련";

/** 테스트용 번역기 — 부른 횟수와 원문을 남긴다 */
function stubTranslator(map: Record<string, string>) {
  const calls: Array<{ text: string; target: string }> = [];
  const translate = vi.fn(async (text: string, target: string) => {
    calls.push({ text, target });
    return map[text] ?? text;
  });
  return { translate, calls };
}

function navalItem(id: string, title: string) {
  return { id, titleKo: title, titleEn: title };
}

describe("needsActivityTitleTranslation — 언제 옮겨야 하나", () => {
  it("한국어 요청: 한글이 없는 외국어 제목은 옮긴다", () => {
    for (const title of [CHINESE, RUSSIAN, UKRAINIAN, JAPANESE, ENGLISH]) {
      expect(needsActivityTitleTranslation(title, "ko")).toBe(true);
    }
  });

  it("한국어 요청: 이미 한국어인 제목은 그대로 둔다", () => {
    expect(needsActivityTitleTranslation(KOREAN, "ko")).toBe(false);
    expect(needsActivityTitleTranslation("제트 UAV 훈련", "ko")).toBe(false);
  });

  it("한국어 요청: 숫자·기호만 있으면 옮길 것이 없다", () => {
    expect(needsActivityTitleTranslation("2026-12-14 08:00", "ko")).toBe(false);
    expect(needsActivityTitleTranslation("  ", "ko")).toBe(false);
  });

  it("영어 요청: 한글·한자·키릴·가나 제목은 옮긴다", () => {
    for (const title of [KOREAN, CHINESE, RUSSIAN, UKRAINIAN, JAPANESE]) {
      expect(needsActivityTitleTranslation(title, "en")).toBe(true);
    }
  });

  it("영어 요청: 이미 영어인 제목은 부르지 않는다", () => {
    expect(needsActivityTitleTranslation(ENGLISH, "en")).toBe(false);
    expect(needsActivityTitleTranslation("USS Nimitz (CVN-68)", "en")).toBe(false);
  });

  it("영어 요청: 외국 문자가 절반 가까이 섞인 제목은 옮긴다", () => {
    expect(needsActivityTitleTranslation("台灣海峽 tension", "en")).toBe(true);
  });
});

describe("isUsableActivityTitle — 실패한 번역을 걸러 낸다", () => {
  it("목표 언어로 읽히면 쓴다", () => {
    expect(isUsableActivityTitle(RUSSIAN, "Russian navy", "en")).toBe(true);
    expect(isUsableActivityTitle(ENGLISH, "러시아 해군 훈련", "ko")).toBe(true);
  });

  it("원문 그대로 돌아오면 실패로 본다", () => {
    expect(isUsableActivityTitle(CHINESE, CHINESE, "ko")).toBe(false);
    expect(isUsableActivityTitle(CHINESE, CHINESE, "en")).toBe(false);
  });

  it("한국어 목표인데 한글이 없으면 실패로 본다", () => {
    expect(isUsableActivityTitle(ENGLISH, "Russia holds drill", "ko")).toBe(false);
  });
});

describe("localizeNavalTitles — 해상 활동 제목", () => {
  it("한국어 요청이면 중국어 제목을 titleKo에만 넣는다", async () => {
    const items = [navalItem("a", CHINESE)];
    const { translate } = stubTranslator({ [CHINESE]: "중국 해군, 남해에서 합동 훈련" });

    const stats = await localizeNavalTitles(items, "ko", { translate });

    expect(items[0]!.titleKo).toBe("중국 해군, 남해에서 합동 훈련");
    expect(items[0]!.titleEn).toBe(CHINESE);
    expect(stats).toMatchObject({ candidates: 1, attempted: 1, translated: 1, deferred: 0 });
  });

  it("영어 요청이면 러시아어 제목을 titleEn에만 넣는다", async () => {
    const items = [navalItem("a", RUSSIAN)];
    const { translate } = stubTranslator({ [RUSSIAN]: "Russian navy holds drills in the Black Sea" });

    await localizeNavalTitles(items, "en", { translate });

    expect(items[0]!.titleEn).toBe("Russian navy holds drills in the Black Sea");
    expect(items[0]!.titleKo).toBe(RUSSIAN);
  });

  it("같은 제목은 한 번만 부르고 모든 항목에 붙인다", async () => {
    const items = [navalItem("a", UKRAINIAN), navalItem("b", UKRAINIAN), navalItem("c", ENGLISH)];
    const { translate, calls } = stubTranslator({ [UKRAINIAN]: "우크라이나군, 포크롭스크 방면 공격 격퇴" });

    const stats = await localizeNavalTitles(items, "ko", { translate });

    expect(calls.filter((call) => call.text === UKRAINIAN)).toHaveLength(1);
    expect(items[0]!.titleKo).toBe("우크라이나군, 포크롭스크 방면 공격 격퇴");
    expect(items[1]!.titleKo).toBe("우크라이나군, 포크롭스크 방면 공격 격퇴");
    // 영어 제목도 한국어 요청에서는 외국어다 — 후보는 둘(우크라이나어 1 + 영어 1)
    expect(stats.candidates).toBe(2);
  });

  it("이미 화면 언어인 제목은 부르지 않는다", async () => {
    const items = [navalItem("a", KOREAN)];
    const { translate, calls } = stubTranslator({});

    const stats = await localizeNavalTitles(items, "ko", { translate });

    expect(calls).toHaveLength(0);
    expect(stats.candidates).toBe(0);
  });

  it("번역이 실패하면 원문을 그대로 둔다", async () => {
    const items = [navalItem("a", CHINESE)];
    const translate = vi.fn(async (text: string) => text);

    const stats = await localizeNavalTitles(items, "ko", { translate });

    expect(items[0]!.titleKo).toBe(CHINESE);
    expect(stats.translated).toBe(0);
  });

  it("번역기가 던진 오류도 원문 유지로 끝난다", async () => {
    const items = [navalItem("a", CHINESE)];
    const translate = vi.fn(async () => {
      throw new Error("network down");
    });

    const stats = await localizeNavalTitles(items, "ko", { translate });

    expect(items[0]!.titleKo).toBe(CHINESE);
    expect(stats.attempted).toBe(1);
    expect(stats.translated).toBe(0);
  });

  it("시간 예산이 0이면 아무것도 부르지 않고 다음 요청으로 미룬다", async () => {
    const items = [navalItem("a", CHINESE), navalItem("b", RUSSIAN)];
    const { translate, calls } = stubTranslator({});

    const stats = await localizeNavalTitles(items, "ko", { translate, budgetMs: 0 });

    expect(calls).toHaveLength(0);
    expect(stats).toMatchObject({ candidates: 2, attempted: 0, translated: 0, deferred: 2 });
  });

  it("상한을 넘는 항목은 손대지 않는다", async () => {
    const items = [navalItem("a", CHINESE), navalItem("b", RUSSIAN), navalItem("c", JAPANESE)];
    const { translate } = stubTranslator({});

    const stats = await localizeNavalTitles(items, "ko", { translate, max: 2 });

    expect(stats.candidates).toBe(2);
  });

  it("동시 번역 수는 상한을 넘지 않는다", async () => {
    let inFlight = 0;
    let peak = 0;
    const translate = vi.fn(async (text: string) => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 5));
      inFlight -= 1;
      return `번역 ${text.length}`;
    });
    const items = [CHINESE, RUSSIAN, UKRAINIAN, JAPANESE, ENGLISH].map((title, i) => navalItem(String(i), title));

    await localizeNavalTitles(items, "ko", { translate, concurrency: 2 });

    expect(peak).toBeLessThanOrEqual(2);
  });
});

describe("localizeLandTitles — 육상 활동 제목", () => {
  type LandStub = { id: string; title: string; titleKo?: string | null; titleEn?: string | null };

  it("한국어 요청이면 외국어 제목을 titleKo에 넣는다", async () => {
    const items: LandStub[] = [{ id: "telegram:1", title: RUSSIAN, titleKo: null }];
    const { translate } = stubTranslator({ [RUSSIAN]: "러시아 해군, 흑해 훈련" });

    const stats = await localizeLandTitles(items, "ko", { translate });

    expect(items[0]!.titleKo).toBe("러시아 해군, 흑해 훈련");
    expect(stats.translated).toBe(1);
  });

  it("영어 요청이면 한국어 제목을 titleEn에 넣는다", async () => {
    const items: LandStub[] = [{ id: "news:1", title: KOREAN, titleKo: KOREAN }];
    const { translate } = stubTranslator({ [KOREAN]: "Russian navy drills in the Black Sea" });

    await localizeLandTitles(items, "en", { translate });

    expect(items[0]!.titleEn).toBe("Russian navy drills in the Black Sea");
    expect(items[0]!.title).toBe(KOREAN);
  });

  it("이미 영어인 원문 제목은 영어 요청에서 부르지 않는다", async () => {
    const items: LandStub[] = [{ id: "gdelt:1", title: "Kyiv", titleKo: null }];
    const { translate, calls } = stubTranslator({});

    const stats = await localizeLandTitles(items, "en", { translate });

    expect(calls).toHaveLength(0);
    expect(stats.candidates).toBe(0);
  });
});

describe("localizeQuoteSummaries — 보도 요약(근거 인용)", () => {
  function quoteItem(sourceType: string, quote: string) {
    return { sourceType, evidenceQuote: quote, quoteKo: null as string | null, quoteEn: null as string | null };
  }

  it("보도 요약은 번역해 quoteKo에 넣고 원문 인용은 그대로 둔다", async () => {
    const items = [quoteItem("naval-news", RUSSIAN)];
    const { translate } = stubTranslator({ [RUSSIAN]: "러시아 해군이 흑해에서 훈련을 했다" });

    const stats = await localizeQuoteSummaries(items, "ko", { translate });

    expect(items[0]!.evidenceQuote).toBe(RUSSIAN);
    expect(items[0]!.quoteKo).toBe("러시아 해군이 흑해에서 훈련을 했다");
    expect(stats.translated).toBe(1);
  });

  it("항행경보·항모의 근거 문장은 건드리지 않는다", async () => {
    const items = [quoteItem("nga-warning", ENGLISH), quoteItem("usni-carrier", ENGLISH)];
    const { translate, calls } = stubTranslator({});

    const stats = await localizeQuoteSummaries(items, "ko", { translate });

    expect(calls).toHaveLength(0);
    expect(stats.candidates).toBe(0);
    expect(items[0]!.quoteKo).toBeNull();
  });
});

describe("localizeActivityTitles — 항목을 직접 고치는 범용 경로", () => {
  it("read/write로 다른 칸도 다룰 수 있다", async () => {
    const items = [{ summary: CHINESE }];
    const { translate } = stubTranslator({ [CHINESE]: "중국 해군, 남해에서 합동 훈련" });

    await localizeActivityTitles(
      items,
      "ko",
      {
        read: (item) => item.summary,
        write: (item, title) => {
          item.summary = title;
        },
      },
      { translate },
    );

    expect(items[0]!.summary).toBe("중국 해군, 남해에서 합동 훈련");
  });
});

/** gtx 응답 모양 — translate_a/single은 문장 조각 배열을 돌려준다 */
function gtxBody(translated: string, source: string): unknown {
  return [[[translated, source, null, null, 10]], null, "zh-CN", null, null, null, 1];
}

describe("기본 번역기 — 무료 사슬(gtx)까지 실제로 닿는가", () => {
  it("번역기를 끼우지 않으면 gtx를 tl=ko로 부른다", async () => {
    // 공식 키가 있으면 사슬 앞단이 먼저 잡히므로 지운다 — 이 배포의 기본은 gtx다
    const saved = { deepl: process.env.DEEPL_API_KEY, google: process.env.GOOGLE_TRANSLATE_API_KEY };
    delete process.env.DEEPL_API_KEY;
    delete process.env.GOOGLE_TRANSLATE_API_KEY;
    const urls: string[] = [];
    const fetchStub = vi.fn(async (input: string | URL | Request) => {
      urls.push(String(input));
      return new Response(JSON.stringify(gtxBody("중국 해군, 남해에서 합동 훈련", CHINESE)), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchStub);
    try {
      const items = [navalItem("gtx-ko", CHINESE)];
      await localizeNavalTitles(items, "ko");
      expect(items[0]!.titleKo).toBe("중국 해군, 남해에서 합동 훈련");
      expect(urls.some((url) => url.includes("client=gtx") && url.includes("tl=ko"))).toBe(true);
    } finally {
      vi.unstubAllGlobals();
      if (saved.deepl) process.env.DEEPL_API_KEY = saved.deepl;
      if (saved.google) process.env.GOOGLE_TRANSLATE_API_KEY = saved.google;
    }
  });

  it("영어 요청이면 tl=en으로 부른다", async () => {
    const urls: string[] = [];
    const fetchStub = vi.fn(async (input: string | URL | Request) => {
      urls.push(String(input));
      return new Response(
        JSON.stringify(gtxBody("Russian navy holds drills in the Black Sea", RUSSIAN)),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", fetchStub);
    try {
      const items = [navalItem("gtx-en", RUSSIAN)];
      await localizeNavalTitles(items, "en");
      expect(items[0]!.titleEn).toBe("Russian navy holds drills in the Black Sea");
      expect(urls.some((url) => url.includes("client=gtx") && url.includes("tl=en"))).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
