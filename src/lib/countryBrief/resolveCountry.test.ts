import { describe, expect, it } from "vitest";
import { resolveCountryFromHeaders, resolveCountryFromLanguages, resolveInitialCountry } from "./resolveCountry";

/** 요청 헤더와 브라우저 언어로 처음 펼칠 나라를 고른다 */

const headers = (map: Record<string, string>) => ({
  get: (name: string) => map[name.toLowerCase()] ?? null,
});

describe("처음 펼칠 나라", () => {
  it("헤더가 알려 주면 그 나라 — Cloudflare가 먼저, 없으면 Vercel", () => {
    expect(resolveCountryFromHeaders(headers({ "cf-ipcountry": "JP" }))).toBe("JP");
    expect(resolveCountryFromHeaders(headers({ "x-vercel-ip-country": "de" }))).toBe("DE");
    expect(resolveCountryFromHeaders(headers({ "cf-ipcountry": "KR", "x-vercel-ip-country": "US" }))).toBe("KR");
  });

  it("모르는 값과 지원하지 않는 나라는 없는 것으로 본다", () => {
    expect(resolveCountryFromHeaders(headers({ "cf-ipcountry": "XX" }))).toBeNull();
    expect(resolveCountryFromHeaders(headers({ "cf-ipcountry": "T1" }))).toBeNull();
    expect(resolveCountryFromHeaders(headers({ "cf-ipcountry": "FR" }))).toBeNull();
    expect(resolveCountryFromHeaders(headers({}))).toBeNull();
  });

  it("브라우저 언어는 지역을 먼저 본다 — en-GB는 영국, zh-TW는 대만", () => {
    expect(resolveCountryFromLanguages(["en-GB"])).toBe("GB");
    expect(resolveCountryFromLanguages(["zh-TW"])).toBe("TW");
    expect(resolveCountryFromLanguages(["zh-Hant"])).toBe("TW");
    expect(resolveCountryFromLanguages(["ja-JP", "en-US"])).toBe("JP");
    expect(resolveCountryFromLanguages(["ko-KR"])).toBe("KR");
    expect(resolveCountryFromLanguages(["hi-IN"])).toBe("IN");
  });

  it("아는 언어가 없으면 다음 언어를 본다", () => {
    expect(resolveCountryFromLanguages(["fr-FR", "de-DE"])).toBe("DE");
    expect(resolveCountryFromLanguages(["fr-FR"])).toBeNull();
  });

  it("헤더가 없으면 언어, 그것도 없으면 화면 언어를 따르다", () => {
    expect(resolveInitialCountry({ headers: headers({ "cf-ipcountry": "IN" }), languages: ["ja-JP"] })).toBe("IN");
    expect(resolveInitialCountry({ languages: ["ja-JP"] })).toBe("JP");
    expect(resolveInitialCountry({})).toBe("KR");
    expect(resolveInitialCountry({ lang: "en" })).toBe("US");
  });
});
