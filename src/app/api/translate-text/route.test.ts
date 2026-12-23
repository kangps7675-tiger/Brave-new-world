import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetRateLimitBucketsForTests } from "@/lib/apiRateLimit";
import { __clearTranslationCacheForTests } from "@/lib/koreanTranslate";
import { resetLlmResultCacheForTests } from "@/lib/llm/llmResultCache";
import { resetTranslateGuardForTests } from "@/lib/translateGuard";

/**
 * POST /api/translate-text — 번역 프록시 비용 방어.
 *
 *  - 같은 글이 요청 안에 여러 번 있어도 번역기는 한 번만 부른다.
 *  - 이미 목표 언어로 쓰인 글은 번역기(이름·과금)로 보내지 않고 그대로 돌려준다.
 *  - 너무 긴 글은 번역하지 않는다.
 */

const SAVED = { ...process.env };

async function post(body: unknown, ip: string): Promise<{ translations: string[] }> {
  const { POST } = await import("./route");
  const req = new Request("http://localhost/api/translate-text", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
  const res = await POST(req);
  expect(res.status).toBe(200);
  return (await res.json()) as { translations: string[] };
}

describe("POST /api/translate-text", () => {
  beforeEach(() => {
    __resetRateLimitBucketsForTests();
    resetLlmResultCacheForTests();
    resetTranslateGuardForTests();
    __clearTranslationCacheForTests();
    vi.spyOn(console, "log").mockImplementation(() => {});
  });
  afterEach(() => {
    process.env = { ...SAVED };
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("같은 글은 한 번만 번역하고, 이미 한국어인 글은 공급자에게 보내지 않는다", async () => {
    process.env.DEEPL_API_KEY = "k:fx";
    const fetchMock = vi.fn(
      async () => ({ ok: true, json: async () => ({ translations: [{ text: "항구 공격" }] }) }) as unknown as Response,
    );
    vi.stubGlobal("fetch", fetchMock);

    const data = await post(
      { texts: ["Attack on the harbour", "Attack on the harbour", "이미 한국어인 문장입니다"], lang: "ko" },
      "203.0.113.10",
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(data.translations).toEqual(["항구 공격", "항구 공격", "이미 한국어인 문장입니다"]);
  });

  it("영어 대상에서 이미 영어인 글은 공급자에게 보내지 않는다", async () => {
    process.env.DEEPL_API_KEY = "k:fx";
    const fetchMock = vi.fn(
      async () => ({ ok: true, json: async () => ({ translations: [{ text: "Korean sentence here" }] }) }) as unknown as Response,
    );
    vi.stubGlobal("fetch", fetchMock);

    const data = await post({ texts: ["Already English sentence", "한국어 문장입니다"], lang: "en" }, "203.0.113.11");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(data.translations[0]).toBe("Already English sentence");
    expect(data.translations[1]).toBe("Korean sentence here");
  });

  it("요청 하나의 글자 수 상한을 넘는 글은 번역하지 않는다", async () => {
    process.env.DEEPL_API_KEY = "k:fx";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const long = "Long sentence ".repeat(200); // 2,800자 > 1,200자
    const data = await post({ texts: [long], lang: "ko" }, "203.0.113.12");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(data.translations).toEqual([long]);
  });
});
