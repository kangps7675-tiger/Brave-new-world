import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __clearTranslationCacheForTests } from "@/lib/koreanTranslate";
import {
  __setLlmResultStoreForTests,
  resetLlmResultCacheForTests,
  type LlmCacheRow,
  type LlmResultStore,
} from "@/lib/llm/llmResultCache";
import {
  __setTranslateBudgetStoreForTests,
  resetTranslateGuardForTests,
  TRANSLATE_MAX_TEXT_CHARS,
  type TranslateBudgetStore,
} from "@/lib/translateGuard";
import {
  THINKTANK_TRANSLATE_CHUNK_CHARS,
  THINKTANK_TRANSLATE_MAX_CHARS,
  translateThinkTankBody,
} from "./thinkTankTranslation";

function fakeLlmStore() {
  const rows = new Map<string, LlmCacheRow>();
  const store: LlmResultStore = {
    async get(key) {
      const r = rows.get(key);
      return r ? { payloadJson: r.payloadJson, model: r.model, createdAt: r.createdAt, expiresAt: r.expiresAt } : null;
    },
    async set(row) {
      rows.set(row.key, row);
    },
    async prune() {},
  };
  return { store, rows };
}

function fakeBudgetStore() {
  const rows = new Map<string, { usedChars: number; cappedAt: string | null }>();
  const store: TranslateBudgetStore = {
    async reserve({ day, chars, cap, nowIso }) {
      const row = rows.get(day) ?? { usedChars: 0, cappedAt: null };
      if (cap <= 0 || row.usedChars + chars > cap) {
        row.cappedAt = row.cappedAt ?? nowIso;
        rows.set(day, row);
        return { allowed: false, usedChars: row.usedChars, cappedAt: row.cappedAt };
      }
      row.usedChars += chars;
      if (row.usedChars >= cap) row.cappedAt = row.cappedAt ?? nowIso;
      rows.set(day, row);
      return { allowed: true, usedChars: row.usedChars, cappedAt: row.cappedAt };
    },
  };
  return { store, rows };
}

/** DeepL 요청 본문에서 보낸 글만 꺼낸다 — 공급자에 무엇이 얼마나 갔는지 재는 용도 */
function deeplTexts(fetchMock: ReturnType<typeof vi.fn>): string[] {
  return fetchMock.mock.calls.map((call) => {
    const init = call[1] as RequestInit | undefined;
    const body = JSON.parse(String(init?.body ?? "{}")) as { text?: string[] };
    return body.text?.[0] ?? "";
  });
}

function deeplOk(translate: (source: string) => string = (source) => `한국어 번역 ${source.length}자`) {
  return vi.fn(async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? "{}")) as { text?: string[] };
    const source = body.text?.[0] ?? "";
    return new Response(JSON.stringify({ translations: [{ text: translate(source) }] }), { status: 200 });
  });
}

const SAVED = { ...process.env };

describe("싱크탱크 본문 한국어 번역", () => {
  beforeEach(() => {
    __clearTranslationCacheForTests();
    resetTranslateGuardForTests();
    resetLlmResultCacheForTests();
    process.env = { ...SAVED, DEEPL_API_KEY: "k:fx" };
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    process.env = { ...SAVED };
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("제목과 문단을 문단 순서 그대로 번역하고 상태를 ok로 돌려준다", async () => {
    const fetchMock = deeplOk();
    vi.stubGlobal("fetch", fetchMock);
    const out = await translateThinkTankBody({
      title: "North Korea's Conventional Weapons Modernization",
      paragraphs: ["First paragraph about the five-year defense plan and its cost.", "Second paragraph about the nuclear posture review."],
    });
    expect(out.status).toBe("ok");
    expect(out.lang).toBe("ko");
    expect(out.title).toContain("한국어 번역");
    expect(out.paragraphs).toHaveLength(2);
    expect(out.paragraphs.every((p) => p && /[가-힣]/.test(p))).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("1,200자를 넘는 긴 문단은 문장 덩어리로 나눠 보내고, 보낸 글은 모두 상한 안이며 합치면 번역문이 된다", async () => {
    const sentences = Array.from(
      { length: 28 },
      (_, i) => `Allied shipyard number ${i + 1} is expanding submarine production capacity to meet the new fleet plan.`,
    );
    const longParagraph = sentences.join(" "); // 약 3,100자
    expect(longParagraph.length).toBeGreaterThan(TRANSLATE_MAX_TEXT_CHARS);
    const fetchMock = deeplOk((source) => `한국어(${source.slice(0, 12)})`);
    vi.stubGlobal("fetch", fetchMock);
    const out = await translateThinkTankBody({ title: "", paragraphs: [longParagraph] });
    const sent = deeplTexts(fetchMock);
    expect(sent.length).toBeGreaterThan(1);
    expect(sent.every((t) => t.length <= TRANSLATE_MAX_TEXT_CHARS)).toBe(true);
    expect(sent.every((t) => t.length <= THINKTANK_TRANSLATE_CHUNK_CHARS)).toBe(true);
    expect(out.status).toBe("ok");
    expect(out.paragraphs[0]).toBeTruthy();
    expect(out.paragraphs[0]!.split("한국어(").length - 1).toBe(sent.length);
  });

  it("번역문의 번역체는 후처리 규칙을 탄다", async () => {
    vi.stubGlobal(
      "fetch",
      deeplOk(() => "동맹국의 국방비에 관한 논의가 안보에 있어서 핵심으로 자리 잡았고, 협정은 새로 체결되어졌다."),
    );
    const out = await translateThinkTankBody({
      title: "",
      paragraphs: ["The report discusses allied defense spending as central to security, and the pact was newly signed."],
    });
    expect(out.paragraphs[0]).toContain("국방비에 대한 논의");
    expect(out.paragraphs[0]).toContain("안보에서");
    expect(out.paragraphs[0]).toContain("체결되었다");
    expect(out.paragraphs[0]).not.toContain("에 관한");
  });

  it("번역 캐시(D1)와 하루 글자 상한을 타고, 같은 글을 다시 열면 공급자를 다시 부르지 않는다", async () => {
    const llm = fakeLlmStore();
    const budget = fakeBudgetStore();
    __setLlmResultStoreForTests(llm.store);
    __setTranslateBudgetStoreForTests(budget.store);
    const fetchMock = deeplOk();
    vi.stubGlobal("fetch", fetchMock);
    const input = { title: "A short title on deterrence", paragraphs: ["A paragraph about maritime security and trade routes."] };

    const first = await translateThinkTankBody(input);
    expect(first.status).toBe("ok");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const sentChars = deeplTexts(fetchMock).reduce((n, t) => n + t.length, 0);
    const used = [...budget.rows.values()].reduce((n, r) => n + r.usedChars, 0);
    expect(used).toBe(sentChars);
    expect([...llm.rows.keys()].every((k) => k.startsWith("translation:ko:"))).toBe(true);
    expect(llm.rows.size).toBe(2);

    // 워커 인스턴스가 바뀐 것처럼 메모리 캐시를 비우고 다시 열어도 D1 번역 캐시에서 꺼내 쓴다 — 비용 0
    __clearTranslationCacheForTests();
    const second = await translateThinkTankBody(input);
    expect(second).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect([...budget.rows.values()].reduce((n, r) => n + r.usedChars, 0)).toBe(used);
  });

  it("하루 글자 상한에 걸리면 번역하지 않고 원문 그대로(null)를 돌려준다", async () => {
    __setTranslateBudgetStoreForTests(fakeBudgetStore().store);
    process.env.TRANSLATE_DAILY_CHAR_BUDGET = "0";
    const fetchMock = deeplOk();
    vi.stubGlobal("fetch", fetchMock);
    const out = await translateThinkTankBody({
      title: "A title that would be translated",
      paragraphs: ["A paragraph that would be translated if the budget allowed it."],
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(out.status).toBe("failed");
    expect(out.title).toBeNull();
    expect(out.paragraphs).toEqual([null]);
  });

  it("상한을 문단 중간에서 넘기면 앞 문단만 번역하고 나머지는 null(부분 번역)로 둔다", async () => {
    __setTranslateBudgetStoreForTests(fakeBudgetStore().store);
    const title = "Budget test title";
    const first = "First paragraph about deterrence and the alliance structure.";
    const second =
      "Second paragraph that should not be translated because the daily character budget has already run out for today.";
    expect(second.length).toBeGreaterThan(title.length + first.length);
    process.env.TRANSLATE_DAILY_CHAR_BUDGET = String(title.length + first.length);
    const fetchMock = deeplOk();
    vi.stubGlobal("fetch", fetchMock);
    const out = await translateThinkTankBody({ title, paragraphs: [first, second] });
    expect(out.status).toBe("partial");
    expect(out.title).toBeTruthy();
    expect(out.paragraphs[0]).toBeTruthy();
    expect(out.paragraphs[1]).toBeNull();
    expect(deeplTexts(fetchMock)).not.toContain(second);
  });

  it("공급자가 실패하면 번역을 지어내지 않고 failed로 둔다", async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error("upstream down");
    });
    vi.stubGlobal("fetch", fetchMock);
    const out = await translateThinkTankBody({
      title: "A title",
      paragraphs: ["A paragraph about something important enough to be eight words long."],
    });
    expect(out.status).toBe("failed");
    expect(out.title).toBeNull();
    expect(out.paragraphs).toEqual([null]);
  });

  it("이미 한국어인 문단은 공급자에게 보내지 않고 그대로 둔다", async () => {
    const fetchMock = deeplOk();
    vi.stubGlobal("fetch", fetchMock);
    const korean = "이미 한국어로 쓰인 문단이라 번역할 것이 없습니다.";
    const out = await translateThinkTankBody({ title: "", paragraphs: [korean] });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(out.paragraphs).toEqual([korean]);
    expect(out.status).toBe("ok");
  });

  it("한 편 글자 상한을 넘는 문단부터는 보내지 않는다", async () => {
    const fetchMock = deeplOk();
    vi.stubGlobal("fetch", fetchMock);
    const first = "A short opening paragraph about deterrence and alliances.";
    const huge = "Long sentence about procurement and budgets. ".repeat(900).trim(); // 약 40,000자
    expect(huge.length).toBeGreaterThan(THINKTANK_TRANSLATE_MAX_CHARS);
    const out = await translateThinkTankBody({ title: "", paragraphs: [first, huge] });
    expect(out.status).toBe("partial");
    expect(out.paragraphs[0]).toBeTruthy();
    expect(out.paragraphs[1]).toBeNull();
    expect(deeplTexts(fetchMock).every((t) => t.length <= TRANSLATE_MAX_TEXT_CHARS)).toBe(true);
    expect(deeplTexts(fetchMock).some((t) => huge.includes(t))).toBe(false);
  });
});
