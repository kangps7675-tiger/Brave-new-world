import { afterEach, describe, expect, it, vi } from "vitest";
import type { PersonRecord } from "./attribution";
import { translateRecords } from "./translateRecords";

const record = (title: string, summary?: string): PersonRecord => ({
  id: `search-${title}`,
  kind: "statement",
  at: "2026-12-10T09:00:00Z",
  source: "Reuters",
  title,
  url: `https://n.example/${encodeURIComponent(title)}`,
  ...(summary ? { summary } : {}),
});

/** gtx 응답 모양 — [[["번역문"]]] */
const gtx = (text: string) => new Response(JSON.stringify([[ [text] ]]), { status: 200 });

/**
 * 값이 들지 않는 gtx 로 번역을 돌려준다.
 * 예날 이 테스트는 Anthropic 을 스텁했는데, 2026-12-13 부터 번역 길목은 Anthropic 을 쓰지 않는다
 * (`translateProviders.ts`). ANTHROPIC_API_KEY 를 남겨 두는 것은 그래도 부르지 않는다는 것을 같이 보기 위해서다.
 */
const stubProvider = (answer: (source: string) => string) => {
  vi.stubEnv("DEEPL_API_KEY", "");
  vi.stubEnv("GOOGLE_TRANSLATE_API_KEY", "");
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation((url: string) => {
      const source = new URL(String(url)).searchParams.get("q") ?? "";
      return Promise.resolve(gtx(answer(source)));
    }),
  );
};

describe("발언·동향 화면 언어 번역", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("한국어 화면이면 영문 제목과 발췌를 옮겨 담는다", async () => {
    stubProvider((source) => (source.includes("Donetsk") ? "푸틴, 도네츠크 장악 다짐" : "러시아군이 도시 근처로 진격했다"));
    const out = await translateRecords([record("Putin vows to take Donetsk", "Russian forces advance near the city")], "ko");
    expect(out[0]?.translatedTitle).toBe("푸틴, 도네츠크 장악 다짐");
    expect(out[0]?.translatedSummary).toBe("러시아군이 도시 근처로 진격했다");
    expect(out[0]?.translatedLang).toBe("ko");
    // 원문은 지우지 않는다
    expect(out[0]?.title).toBe("Putin vows to take Donetsk");
  });

  it("영어 화면이면 한국어·중국어 기사를 영어로 옮긴다", async () => {
    stubProvider((source) =>
      source.includes("시진핑")
        ? "Xi Jinping will visit the United States for the G20 summit"
        : "Wang Yi calls for dialogue on China-EU trade",
    );
    const out = await translateRecords(
      [record("시진핑, G20 참석차 방미…트럼프와 회담"), record("王毅同法国外长会谈")],
      "en",
    );
    expect(out[0]?.translatedTitle).toBe("Xi Jinping will visit the United States for the G20 summit");
    expect(out[1]?.translatedTitle).toBe("Wang Yi calls for dialogue on China-EU trade");
    expect(out.every((row) => row.translatedLang === "en")).toBe(true);
  });

  it("번역을 받지 못하면 원문을 그대로 두고 빈 칸을 만들지 않는다 — 대신 값이 드는 Anthropic 은 부르지 않는다", async () => {
    vi.stubEnv("DEEPL_API_KEY", "");
    vi.stubEnv("GOOGLE_TRANSLATE_API_KEY", "");
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    const fetchMock = vi.fn().mockResolvedValue(new Response("nope", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    const out = await translateRecords([record("Putin meets Xi in Beijing")], "ko");
    expect(out[0]?.translatedTitle).toBeUndefined();
    expect(out[0]?.title).toBe("Putin meets Xi in Beijing");
    expect(
      fetchMock.mock.calls.every((call) => !String((call as unknown[])[0]).includes("api.anthropic.com")),
    ).toBe(true);
  });

  it("이미 화면 언어인 제목은 다시 옮기지 않는다", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const koOut = await translateRecords([record("푸틴, 도네츠크 장악 다짐")], "ko");
    const enOut = await translateRecords([record("Rubio says talks can resume")], "en");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(koOut[0]?.translatedTitle).toBeUndefined();
    expect(enOut[0]?.translatedTitle).toBeUndefined();
  });
});
