import { describe, expect, it, vi } from "vitest";
import {
  ANTHROPIC_MESSAGES_URL,
  ANTHROPIC_SYSTEM,
  DEFAULT_TRANSLATE_MODEL,
  KOREAN_TRANSLATION_RULES,
  cleanTranslatedText,
  configuredProviders,
  isUsableTranslation,
  translateWithProviders,
} from "@/lib/translateProviders";

const json = (body: unknown, ok = true) =>
  ({ ok, json: async () => body }) as unknown as Response;

describe("configuredProviders", () => {
  it("키가 없으면 gtx만", () => {
    expect(configuredProviders({})).toEqual(["gtx"]);
  });
  it("공식 키가 있으면 그것만 쓰고 gtx로 넘어가지 않는다(유료가 실패한 날은 원문을 둔다)", () => {
    expect(configuredProviders({ DEEPL_API_KEY: "k", GOOGLE_TRANSLATE_API_KEY: "g" })).toEqual([
      "deepl",
      "google-cloud",
    ]);
    expect(configuredProviders({ GOOGLE_TRANSLATE_API_KEY: "g" })).toEqual(["google-cloud"]);
  });

  it("TRANSLATE_FREE_FALLBACK=off면 키가 없어도 gtx를 쓰지 않는다", () => {
    expect(configuredProviders({ TRANSLATE_FREE_FALLBACK: "off" })).toEqual([]);
    expect(configuredProviders({ TRANSLATE_FREE_FALLBACK: "0" })).toEqual([]);
    expect(configuredProviders({ TRANSLATE_FREE_FALLBACK: "on" })).toEqual(["gtx"]);
  });

  it("Anthropic 키만 있으면 gtx보다 앞에 둔다 — gtx가 막힌 워커에서 제목 번역이 비지 않게", () => {
    expect(configuredProviders({ ANTHROPIC_API_KEY: "sk-ant-x" }, { paid: true })).toEqual(["anthropic", "gtx"]);
    // 화면 요청 번역(기본)은 Anthropic을 쓰지 않는다
    expect(configuredProviders({ ANTHROPIC_API_KEY: "sk-ant-x" })).toEqual(["gtx"]);
  });

  it("공식 번역 키가 있으면 Anthropic은 그 뒤에 둔다(값이 드는 호출)", () => {
    expect(
      configuredProviders({ DEEPL_API_KEY: "k", GOOGLE_TRANSLATE_API_KEY: "g", ANTHROPIC_API_KEY: "sk-ant-x" }, { paid: true }),
    ).toEqual(["deepl", "google-cloud", "anthropic"]);
  });

  it("빈 문자열·공백 키는 없는 것으로 본다", () => {
    expect(configuredProviders({ ANTHROPIC_API_KEY: "   " }, { paid: true })).toEqual(["gtx"]);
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
  it("유료 키가 모두 실패하면 gtx를 부르지 않고 null(원문을 둔다)", async () => {
    const f = vi.fn().mockResolvedValue(json({}, false));
    const r = await translateWithProviders("hello", "ko", {
      env: { DEEPL_API_KEY: "abc" },
      fetchImpl: f as unknown as typeof fetch,
      userAgent: "t",
    });
    expect(r).toBeNull();
    expect(f).toHaveBeenCalledTimes(1);
    expect(f.mock.calls.some((c) => String(c[0]).includes("translate.googleapis.com"))).toBe(false);
  });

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

describe("Anthropic 폴백", () => {
  const anth = (text: string) => json({ content: [{ type: "text", text }] });

  it("paid를 켜지 않은 화면 요청 번역은 키가 있어도 Anthropic을 부르지 않는다", async () => {
    const f = vi.fn().mockResolvedValue(json([[["안녕", "hello"]]]));
    await translateWithProviders("hello", "ko", {
      env: { ANTHROPIC_API_KEY: "sk-ant-test" },
      fetchImpl: f as unknown as typeof fetch,
      userAgent: "t",
    });
    expect(f.mock.calls.every((call) => String(call[0]) !== ANTHROPIC_MESSAGES_URL)).toBe(true);
  });

  it("공식 번역 키가 없으면 Anthropic으로 제목을 번역한다 — 워커의 gtx 차단을 피하는 길", async () => {
    const f = vi.fn().mockResolvedValue(anth("호르무즈 해협 공동성명"));
    const r = await translateWithProviders("Joint Statement on the Strait of Hormuz", "ko", {
      env: { ANTHROPIC_API_KEY: "sk-ant-test" },
      fetchImpl: f as unknown as typeof fetch,
      userAgent: "t",
      paid: true,
    });
    expect(r).toEqual({ text: "호르무즈 해협 공동성명", provider: "anthropic" });
    expect(f).toHaveBeenCalledTimes(1);
    expect(String(f.mock.calls[0][0])).toBe(ANTHROPIC_MESSAGES_URL);
    const init = f.mock.calls[0][1] as RequestInit;
    expect((init.headers as Record<string, string>)["x-api-key"]).toBe("sk-ant-test");
    expect((init.headers as Record<string, string>)["anthropic-version"]).toBe("2023-06-01");
    expect(JSON.parse(String(init.body))).toMatchObject({ model: DEFAULT_TRANSLATE_MODEL, temperature: 0 });
  });

  it("ANTHROPIC_LIGHT_MODEL 이 있으면 그 모델로 부른다", async () => {
    const f = vi.fn().mockResolvedValue(anth("안녕"));
    await translateWithProviders("hello", "ko", {
      env: { ANTHROPIC_API_KEY: "k", ANTHROPIC_LIGHT_MODEL: "claude-test-model" },
      fetchImpl: f as unknown as typeof fetch,
      userAgent: "t",
      paid: true,
    });
    expect(JSON.parse(String((f.mock.calls[0][1] as RequestInit).body)).model).toBe("claude-test-model");
  });

  it("Anthropic이 실패하면 gtx로 넘어간다", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(json({}, false))
      .mockResolvedValueOnce(json([[["안녕"]]]));
    const r = await translateWithProviders("hello", "ko", {
      env: { ANTHROPIC_API_KEY: "k" },
      fetchImpl: f as unknown as typeof fetch,
      userAgent: "t",
      paid: true,
    });
    expect(r?.provider).toBe("gtx");
  });

  it("Anthropic이 원문을 그대로 돌려주면 실패로 보고 넘어간다", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(anth("hello"))
      .mockResolvedValueOnce(json([[["안녕"]]]));
    const r = await translateWithProviders("hello", "ko", {
      env: { ANTHROPIC_API_KEY: "k" },
      fetchImpl: f as unknown as typeof fetch,
      userAgent: "t",
      paid: true,
    });
    expect(r?.provider).toBe("gtx");
  });

  it("키가 없으면 Anthropic을 부르지 않는다", async () => {
    const f = vi.fn().mockResolvedValue(json([[["안녕"]]]));
    await translateWithProviders("hello", "ko", { env: {}, fetchImpl: f as unknown as typeof fetch, userAgent: "t", paid: true });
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

describe("한국어 번역 프롬프트 — 번역체 금지", () => {
  it("시스템 프롬프트에 어순·대명사·피동·직역투 금지 규칙이 들어간다", () => {
    expect(ANTHROPIC_SYSTEM).toContain("자연스러운 한국어 어문");
    expect(ANTHROPIC_SYSTEM).toContain(KOREAN_TRANSLATION_RULES[0]);
    expect(ANTHROPIC_SYSTEM).toMatch(/영어 어순/);
    expect(ANTHROPIC_SYSTEM).toMatch(/그것은·그것이·그들은·당신은/);
    expect(ANTHROPIC_SYSTEM).toMatch(/에 의해/);
    expect(ANTHROPIC_SYSTEM).toMatch(/에 관한/);
    // 2026-12-31 후속 — 불필요한 직역투 "이것은 ~한 방법입니다"를 명시적으로 지양한다
    expect(ANTHROPIC_SYSTEM).toMatch(/이것은 ~한 방법입니다/);
    expect(ANTHROPIC_SYSTEM).toMatch(/This is a way to/);
  });

  it("한국어 번역 요청에 자연스러운 한국어 어문과 원문 유지 지시를 넣는다", async () => {
    const f = vi.fn().mockResolvedValue(json({ content: [{ type: "text", text: "호르무즈 해협 봉쇄 경고" }] }));
    await translateWithProviders("Iran warns it may close the Strait of Hormuz", "ko", {
      env: { ANTHROPIC_API_KEY: "sk-ant-test" },
      fetchImpl: f as unknown as typeof fetch,
      userAgent: "t",
      paid: true,
    });
    const init = f.mock.calls[0][1] as RequestInit;
    const body = JSON.parse(String(init.body)) as { messages: Array<{ content: string }> };
    expect(body.messages[0].content).toContain("자연스러운 한국어 어문");
    expect(body.messages[0].content).toContain("번역투");
    expect(body.messages[0].content).toContain("Iran warns it may close the Strait of Hormuz");
  });
});

describe("상업 티어 — 비공식 gtx 폴백 차단 (노란불 3)", () => {
  it("COMMERCIAL_TIER_ENABLED=true 면 공식 키가 없어도 gtx 를 공급자 목록에 넣지 않는다", () => {
    expect(configuredProviders({ COMMERCIAL_TIER_ENABLED: "true" })).toEqual([]);
    expect(configuredProviders({ NEXT_PUBLIC_COMMERCIAL_TIER_ENABLED: "true" })).toEqual([]);
    expect(
      configuredProviders({ COMMERCIAL_TIER_ENABLED: "true", TRANSLATE_FREE_FALLBACK: "on" }),
    ).toEqual([]);
  });

  it("상업 티어 + 공식 키가 있으면 공식 공급자만 쓰고 gtx 는 넣지 않는다", () => {
    expect(
      configuredProviders({ COMMERCIAL_TIER_ENABLED: "true", DEEPL_API_KEY: "k" }),
    ).toEqual(["deepl"]);
    expect(
      configuredProviders(
        { COMMERCIAL_TIER_ENABLED: "true", ANTHROPIC_API_KEY: "sk-ant-x" },
        { paid: true },
      ),
    ).toEqual(["anthropic"]);
  });

  it("상업 티어에서는 gtx 엔드포인트를 실제로 부르지 않고 null(원문 유지) 을 돌려준다", async () => {
    const f = vi.fn();
    const r = await translateWithProviders("hello", "ko", {
      env: { COMMERCIAL_TIER_ENABLED: "true" },
      fetchImpl: f as unknown as typeof fetch,
      userAgent: "t",
    });
    expect(r).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });

  it("무료 티어에서는 지금처럼 gtx 폴백이 남는다", () => {
    expect(configuredProviders({})).toEqual(["gtx"]);
    expect(configuredProviders({ COMMERCIAL_TIER_ENABLED: "false" })).toEqual(["gtx"]);
  });
});
