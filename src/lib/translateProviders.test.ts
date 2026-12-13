import { describe, expect, it, vi } from "vitest";
import {
  ANTHROPIC_MESSAGES_URL,
  DEFAULT_TRANSLATE_MODEL,
  cleanTranslatedText,
  configuredProviders,
  isUsableTranslation,
  translateWithProviders,
} from "@/lib/translateProviders";

const json = (body: unknown, ok = true) =>
  ({ ok, json: async () => body }) as unknown as Response;

const ANTH_KEY = "sk-ant-test";
/** gtx 응답 모양 — [[["안녕"]]] */
const GTX_KO = json([[["안녕"]]]);
const anth = (text: string) => json({ content: [{ type: "text", text }] });

describe("configuredProviders", () => {
  it("키가 없으면 gtx만", () => {
    expect(configuredProviders({})).toEqual(["gtx"]);
  });

  it("공식 키가 있으면 앞에 둔다", () => {
    expect(configuredProviders({ DEEPL_API_KEY: "k", GOOGLE_TRANSLATE_API_KEY: "g" })).toEqual([
      "deepl",
      "google-cloud",
      "gtx",
    ]);
  });

  it("기본값에는 Anthropic을 넣지 않는다 — 키가 있어도 번역은 값이 들지 않는 공급자만 쓴다", () => {
    expect(configuredProviders({ ANTHROPIC_API_KEY: ANTH_KEY })).toEqual(["gtx"]);
    expect(
      configuredProviders({
        DEEPL_API_KEY: "k",
        GOOGLE_TRANSLATE_API_KEY: "g",
        ANTHROPIC_API_KEY: ANTH_KEY,
      }),
    ).toEqual(["deepl", "google-cloud", "gtx"]);
  });

  it("allowAnthropic: false 도 기본값과 같다", () => {
    expect(configuredProviders({ ANTHROPIC_API_KEY: ANTH_KEY }, { allowAnthropic: false })).toEqual([
      "gtx",
    ]);
  });

  it("allowAnthropic: true 일 때만, gtx 뒤 마지막 백업으로 붙는다", () => {
    expect(
      configuredProviders(
        { DEEPL_API_KEY: "k", GOOGLE_TRANSLATE_API_KEY: "g", ANTHROPIC_API_KEY: ANTH_KEY },
        { allowAnthropic: true },
      ),
    ).toEqual(["deepl", "google-cloud", "gtx", "anthropic"]);
    expect(
      configuredProviders({ ANTHROPIC_API_KEY: ANTH_KEY }, { allowAnthropic: true }),
    ).toEqual(["gtx", "anthropic"]);
  });

  it("빈 문자열·공백 키는 없는 것으로 본다", () => {
    expect(configuredProviders({ ANTHROPIC_API_KEY: "   " }, { allowAnthropic: true })).toEqual([
      "gtx",
    ]);
  });
});

describe("isUsableTranslation", () => {
  it("원문과 같으면 실패", () => {
    expect(isUsableTranslation("hello", "hello", "ko")).toBe(false);
  });
  it("한국어 목표인데 한글이 없으면 실패 (히브리어 그대로 나오는 경우)", () => {
    expect(isUsableTranslation("שלום", "שלום עולם", "ko")).toBe(false);
  });
  it("한글이 있으면 통과", () => {
    expect(isUsableTranslation("hello", "안녕", "ko")).toBe(true);
  });
});

describe("translateWithProviders", () => {
  it("DeepL 성공이면 gtx를 부르지 않는다", async () => {
    const f = vi.fn().mockResolvedValue(json({ translations: [{ text: "안녕하세요" }] }));
    const r = await translateWithProviders("hello", "ko", {
      env: { DEEPL_API_KEY: "abc:fx" },
      fetchImpl: f as unknown as typeof fetch,
      userAgent: "t",
    });
    expect(r).toEqual({ text: "안녕하세요", provider: "deepl" });
    expect(f).toHaveBeenCalledTimes(1);
    expect(String(f.mock.calls[0][0])).toContain("api-free.deepl.com");
  });

  it("DeepL이 실패하면 Google Cloud로 넘어간다", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(json({}, false))
      .mockResolvedValueOnce(json({ data: { translations: [{ translatedText: "안녕" }] } }));
    const r = await translateWithProviders("hello", "ko", {
      env: { DEEPL_API_KEY: "abc", GOOGLE_TRANSLATE_API_KEY: "g" },
      fetchImpl: f as unknown as typeof fetch,
      userAgent: "t",
    });
    expect(r?.provider).toBe("google-cloud");
  });

  it("공급자가 원문을 그대로 돌려주면 다음으로 넘어가고, 전부 실패하면 null", async () => {
    const f = vi.fn().mockResolvedValue(json([[["hello"]]]));
    const r = await translateWithProviders("hello", "ko", {
      env: {},
      fetchImpl: f as unknown as typeof fetch,
      userAgent: "t",
    });
    expect(r).toBeNull();
  });
});

describe("Anthropic 백업", () => {
  it("기본값에서는 키가 있어도 Anthropic을 부르지 않는다 — 2026-12-13 요금 폭증의 길", async () => {
    const f = vi.fn().mockResolvedValue(GTX_KO);
    const r = await translateWithProviders("hello", "ko", {
      env: { ANTHROPIC_API_KEY: ANTH_KEY },
      fetchImpl: f as unknown as typeof fetch,
      userAgent: "t",
    });
    expect(r).toEqual({ text: "안녕", provider: "gtx" });
    expect(f).toHaveBeenCalledTimes(1);
    expect(String(f.mock.calls[0][0])).toContain("translate.googleapis.com");
    expect(f.mock.calls.every((c) => String(c[0]) !== ANTHROPIC_MESSAGES_URL)).toBe(true);
  });

  it("allowAnthropic: true 여도 gtx가 되면 gtx를 쓰고 Anthropic은 부르지 않는다", async () => {
    const f = vi.fn().mockResolvedValue(GTX_KO);
    const r = await translateWithProviders("hello", "ko", {
      env: { ANTHROPIC_API_KEY: ANTH_KEY },
      fetchImpl: f as unknown as typeof fetch,
      userAgent: "t",
      allowAnthropic: true,
    });
    expect(r).toEqual({ text: "안녕", provider: "gtx" });
    expect(f).toHaveBeenCalledTimes(1);
    expect(String(f.mock.calls[0][0])).toContain("translate.googleapis.com");
  });

  it("gtx가 막혔을 때만 마지막 백업으로 부르고, 경량 모델을 쓴다", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(json({}, false))
      .mockResolvedValueOnce(anth("호르무즈 해협 공동성명"));
    const r = await translateWithProviders("Joint Statement on the Strait of Hormuz", "ko", {
      env: { ANTHROPIC_API_KEY: ANTH_KEY },
      fetchImpl: f as unknown as typeof fetch,
      userAgent: "t",
      allowAnthropic: true,
    });
    expect(r).toEqual({ text: "호르무즈 해협 공동성명", provider: "anthropic" });
    expect(f).toHaveBeenCalledTimes(2);
    expect(String(f.mock.calls[1][0])).toBe(ANTHROPIC_MESSAGES_URL);
    const init = f.mock.calls[1][1] as RequestInit;
    expect((init.headers as Record<string, string>)["x-api-key"]).toBe(ANTH_KEY);
    expect((init.headers as Record<string, string>)["anthropic-version"]).toBe("2023-06-01");
    expect(JSON.parse(String(init.body))).toMatchObject({
      model: DEFAULT_TRANSLATE_MODEL,
      temperature: 0,
    });
    expect(DEFAULT_TRANSLATE_MODEL).toContain("haiku");
  });

  it("ANTHROPIC_LIGHT_MODEL 이 있으면 그 모델로 부른다", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(json({}, false))
      .mockResolvedValueOnce(anth("안녕"));
    await translateWithProviders("hello", "ko", {
      env: { ANTHROPIC_API_KEY: "k", ANTHROPIC_LIGHT_MODEL: " claude-haiku-test " },
      fetchImpl: f as unknown as typeof fetch,
      userAgent: "t",
      allowAnthropic: true,
    });
    expect(JSON.parse(String((f.mock.calls[1][1] as RequestInit).body)).model).toBe(
      "claude-haiku-test",
    );
  });

  it("ANTHROPIC_MODEL(긴 서사 등급)은 번역 모델을 끌어올리지 않는다", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(json({}, false))
      .mockResolvedValueOnce(anth("안녕"));
    await translateWithProviders("hello", "ko", {
      env: { ANTHROPIC_API_KEY: "k", ANTHROPIC_MODEL: "claude-sonnet-4-6" },
      fetchImpl: f as unknown as typeof fetch,
      userAgent: "t",
      allowAnthropic: true,
    });
    expect(JSON.parse(String((f.mock.calls[1][1] as RequestInit).body)).model).toBe(
      DEFAULT_TRANSLATE_MODEL,
    );
  });

  it("Anthropic이 원문을 그대로 돌려주면 실패로 보고 null 로 끝난다", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(json({}, false))
      .mockResolvedValueOnce(anth("hello"));
    const r = await translateWithProviders("hello", "ko", {
      env: { ANTHROPIC_API_KEY: "k" },
      fetchImpl: f as unknown as typeof fetch,
      userAgent: "t",
      allowAnthropic: true,
    });
    expect(r).toBeNull();
  });

  it("키가 없으면 allowAnthropic: true 여도 부르지 않는다", async () => {
    const f = vi.fn().mockResolvedValue(GTX_KO);
    await translateWithProviders("hello", "ko", {
      env: {},
      fetchImpl: f as unknown as typeof fetch,
      userAgent: "t",
      allowAnthropic: true,
    });
    expect(f).toHaveBeenCalledTimes(1);
    expect(String(f.mock.calls[0][0])).toContain("translate.googleapis.com");
  });
});

describe("cleanTranslatedText", () => {
  it("모델이 붙인 따옴표·코드 펜스·머리말을 걷어 낸다", () => {
    expect(cleanTranslatedText('"안녕하세요"')).toBe("안녕하세요");
    expect(cleanTranslatedText("```\n안녕하세요\n```")).toBe("안녕하세요");
    expect(cleanTranslatedText("번역: 안녕하세요")).toBe("안녕하세요");
    expect(cleanTranslatedText("  안녕하세요  ")).toBe("안녕하세요");
  });
});
