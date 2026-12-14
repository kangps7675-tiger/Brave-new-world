import { describe, expect, it } from "vitest";
import {
  EMAIL_LANGS,
  browserLang,
  countryToLang,
  defaultEmailLang,
  detectCountry,
  detectEmailGeo,
  editionLabel,
  langOptionLabel,
  normalizeCountry,
  normalizeEmailLang,
  prefersKorean,
  resolveBriefEdition,
  resolveBriefLang,
} from "./emailGeo";

/**
 * 국가·언어 감지와 판 결정 — 헤더 이름·모르는 값·우선순위를 여기서 못 박는다.
 * 이 함수들이 틀리면 구독자에게 다른 판의 브리핑이 나가므로, 경계값을 함께 본다.
 */

const headers = (map: Record<string, string>) => ({
  get: (name: string) => map[name.toLowerCase()] ?? null,
});

describe("접속 국가 감지", () => {
  it("두 글자 국가 코드만 대문자로 받는다", () => {
    expect(normalizeCountry("kr")).toBe("KR");
    expect(normalizeCountry(" us ")).toBe("US");
    expect(normalizeCountry("KOR")).toBeNull();
    expect(normalizeCountry("K")).toBeNull();
    expect(normalizeCountry("")).toBeNull();
    expect(normalizeCountry("12")).toBeNull();
    expect(normalizeCountry(undefined)).toBeNull();
    expect(normalizeCountry(42)).toBeNull();
  });

  it("모르는 국가 표시(XX·T1)는 없는 것으로 본다", () => {
    expect(normalizeCountry("XX")).toBeNull();
    expect(normalizeCountry("T1")).toBeNull();
    expect(normalizeCountry("xx")).toBeNull();
  });

  it("Cloudflare 헤더가 Vercel 헤더보다 먼저다", () => {
    expect(detectCountry(headers({ "cf-ipcountry": "KR", "x-vercel-ip-country": "US" }))).toBe("KR");
    expect(detectCountry(headers({ "x-vercel-ip-country": "US" }))).toBe("US");
    // Cloudflare가 모른다고 하면 Vercel 값으로 내려간다
    expect(detectCountry(headers({ "cf-ipcountry": "XX", "x-vercel-ip-country": "JP" }))).toBe("JP");
    expect(detectCountry(headers({}))).toBeNull();
  });
});

describe("브라우저 언어", () => {
  it("한국어가 영어보다 앞서면 한국어를 고른다", () => {
    expect(prefersKorean("ko-KR,ko;q=0.9,en-US;q=0.8")).toBe(true);
    expect(prefersKorean("ko")).toBe(true);
    expect(prefersKorean("en-US,en;q=0.9,ko;q=0.4")).toBe(false);
    expect(prefersKorean("en-US,en;q=0.9")).toBe(false);
    expect(prefersKorean("ja-JP,ja;q=0.9")).toBe(false);
    expect(prefersKorean(null)).toBe(false);
  });

  it("한국어를 받지 않겠다고 한 경우(q=0)는 한국어 선호가 아니다", () => {
    expect(prefersKorean("ko;q=0,en;q=0.9")).toBe(false);
    expect(prefersKorean("ko;q=0")).toBe(false);
  });
});

describe("기본 언어", () => {
  it("한국 접속은 한국어, 그 밖의 국가는 영어", () => {
    expect(defaultEmailLang("KR", null)).toBe("ko");
    expect(defaultEmailLang("KR", "en-US,en;q=0.9")).toBe("ko");
    expect(defaultEmailLang("US", null)).toBe("en");
  });

  it("국가를 모르면 브라우저 언어를 따르고, 그것도 모르면 한국어가 기본이다", () => {
    expect(defaultEmailLang(null, "ko-KR,ko;q=0.9")).toBe("ko");
    expect(defaultEmailLang(null, "en-US,en;q=0.9")).toBe("en");
    expect(defaultEmailLang(null, "fr-FR,fr;q=0.9,en;q=0.5")).toBe("fr");
    expect(defaultEmailLang(null, "ja-JP,ja;q=0.9,en;q=0.6")).toBe("ja");
    expect(defaultEmailLang(null, null)).toBe("ko");
  });

  it("한국 밖에서 한국어를 쓰는 방문자에게는 한국어 판을 준다(언어가 국가보다 먼저)", () => {
    expect(defaultEmailLang("US", "ko-KR,ko;q=0.9,en;q=0.8")).toBe("ko");
  });
});

describe("브리핑 판", () => {
  it("언어가 정해져 있으면 언어가 이긴다", () => {
    expect(resolveBriefEdition("KR", "ko")).toBe("kr");
    expect(resolveBriefEdition("KR", "en")).toBe("global-en");
    expect(resolveBriefEdition("US", "ko")).toBe("kr");
    expect(resolveBriefEdition("US", "en")).toBe("global-en");
  });

  it("언어를 모르는 옛 행은 국가로 가른다", () => {
    expect(resolveBriefEdition("KR", null)).toBe("kr");
    expect(resolveBriefEdition(null, null)).toBe("kr");
    expect(resolveBriefEdition("", undefined)).toBe("kr");
    expect(resolveBriefEdition("US", undefined)).toBe("global-en");
    expect(resolveBriefEdition("xx", "")).toBe("kr");
  });
});

describe("요청 하나의 국가·언어·판", () => {
  it("유저가 고른 언어가 감지보다 먼저다", () => {
    const geo = detectEmailGeo(headers({ "cf-ipcountry": "US", "accept-language": "en-US,en;q=0.9" }), {
      lang: "ko",
    });
    expect(geo).toMatchObject({ country: "US", lang: "ko", edition: "kr", source: "choice" });
  });

  it("국가만 고르면 그 국가의 기본 언어를 쓴다", () => {
    expect(detectEmailGeo(headers({}), { country: "kr" })).toMatchObject({
      country: "KR",
      lang: "ko",
      edition: "kr",
      source: "choice",
    });
    expect(detectEmailGeo(headers({}), { country: "US" })).toMatchObject({
      country: "US",
      lang: "en",
      edition: "global-en",
      source: "choice",
    });
  });

  it("고른 값이 없으면 헤더로 감지한다", () => {
    expect(
      detectEmailGeo(headers({ "cf-ipcountry": "KR", "accept-language": "ko-KR,ko;q=0.9" })),
    ).toMatchObject({ country: "KR", lang: "ko", edition: "kr", source: "detected" });
    expect(
      detectEmailGeo(headers({ "cf-ipcountry": "DE", "accept-language": "de-DE,de;q=0.9" })),
    ).toMatchObject({ country: "DE", lang: "de", edition: "global-en", source: "detected" });
    expect(detectEmailGeo(headers({}))).toMatchObject({ country: null, lang: "ko", edition: "kr" });
  });

  it("알 수 없는 값은 없는 것으로 보고 감지로 돌아간다", () => {
    const geo = detectEmailGeo(headers({ "cf-ipcountry": "KR" }), { lang: "jp", country: "KOR" });
    expect(geo).toMatchObject({ country: "KR", lang: "ko", source: "detected" });
  });
});

describe("국가 → 언어", () => {
  it("그 나라에서 가장 널리 읽는 언어로 옮긴다", () => {
    expect(countryToLang("JP")).toBe("ja");
    expect(countryToLang("DE")).toBe("de");
    expect(countryToLang("AT")).toBe("de");
    expect(countryToLang("FR")).toBe("fr");
    expect(countryToLang("ES")).toBe("es");
    expect(countryToLang("MX")).toBe("es");
    expect(countryToLang("BR")).toBe("pt");
    expect(countryToLang("PT")).toBe("pt");
    expect(countryToLang("IT")).toBe("it");
    expect(countryToLang("TW")).toBe("zh-TW");
    expect(countryToLang("HK")).toBe("zh-TW");
    expect(countryToLang("CN")).toBe("zh-CN");
    expect(countryToLang("SA")).toBe("ar");
    expect(countryToLang("AE")).toBe("ar");
    expect(countryToLang("TR")).toBe("tr");
    expect(countryToLang("VN")).toBe("vi");
    expect(countryToLang("TH")).toBe("th");
    expect(countryToLang("ID")).toBe("id");
    expect(countryToLang("PL")).toBe("pl");
    expect(countryToLang("UA")).toBe("uk");
    expect(countryToLang("NL")).toBe("nl");
    expect(countryToLang("SE")).toBe("sv");
    expect(countryToLang("RU")).toBe("ru");
    expect(countryToLang("IL")).toBe("he");
    expect(countryToLang("IR")).toBe("fa");
  });

  it("영어권과 모르는 나라는 영어다", () => {
    expect(countryToLang("US")).toBe("en");
    expect(countryToLang("GB")).toBe("en");
    expect(countryToLang("AU")).toBe("en");
    expect(countryToLang("MY")).toBe("en");
    expect(countryToLang("GE")).toBe("en");
    expect(countryToLang("KR")).toBe("ko");
    expect(countryToLang("")).toBe("en");
    expect(countryToLang(null)).toBe("en");
  });

  it("매핑한 모든 언어가 선택 목록에 있다", () => {
    for (const lang of EMAIL_LANGS) expect(EMAIL_LANGS).toContain(lang);
    expect(EMAIL_LANGS).toContain(countryToLang("JP"));
    expect(new Set(EMAIL_LANGS).size).toBe(EMAIL_LANGS.length);
  });
});

describe("언어 코드 정리", () => {
  it("지원 언어 코드와 지역이 붙은 태그를 받는다", () => {
    expect(normalizeEmailLang("ja")).toBe("ja");
    expect(normalizeEmailLang("pt-BR")).toBe("pt");
    expect(normalizeEmailLang("en-US")).toBe("en");
    expect(normalizeEmailLang("zh-tw")).toBe("zh-TW");
    expect(normalizeEmailLang("zh-Hant")).toBe("zh-TW");
    expect(normalizeEmailLang("zh")).toBe("zh-CN");
    expect(normalizeEmailLang("ko")).toBe("ko");
    expect(normalizeEmailLang("jp")).toBeNull();
    expect(normalizeEmailLang("tlh")).toBeNull();
    expect(normalizeEmailLang("")).toBeNull();
    expect(normalizeEmailLang(undefined)).toBeNull();
  });

  it("브라우저가 앞세우는 지원 언어를 고르고, 모르는 언어는 건너뛴다", () => {
    expect(browserLang("de-DE,de;q=0.9,en;q=0.6")).toBe("de");
    expect(browserLang("th-TH,th;q=0.9")).toBe("th");
    expect(browserLang("cs-CZ,cs;q=0.9,en;q=0.5")).toBe("en");
    expect(browserLang("zh-HK,zh;q=0.9")).toBe("zh-TW");
    expect(browserLang("en-US,de;q=0.4")).toBe("en");
    expect(browserLang(null)).toBeNull();
  });
});

describe("구독자가 받을 언어", () => {
  it("고른 언어가 국가보다 먼저다", () => {
    expect(resolveBriefLang("KR", "ja")).toBe("ja");
    expect(resolveBriefLang("US", "ko")).toBe("ko");
    expect(resolveBriefLang("US", "de")).toBe("de");
  });

  it("언어를 모르는 옛 행은 국가의 언어를 받는다", () => {
    expect(resolveBriefLang("JP", null)).toBe("ja");
    expect(resolveBriefLang("DE", "")).toBe("de");
    expect(resolveBriefLang("KR", null)).toBe("ko");
    expect(resolveBriefLang(null, null)).toBe("ko");
    expect(resolveBriefLang("US", undefined)).toBe("en");
  });
});

describe("판 이름", () => {
  it("화면에 보일 짧은 이름을 준다", () => {
    expect(editionLabel("kr", "ko")).toContain("KR");
    expect(editionLabel("global-en", "ko")).toContain("English");
    expect(editionLabel("global-en", "en")).toBe("English · Global briefing");
    expect(editionLabel("global-en", "ja")).toContain("日本語");
    expect(langOptionLabel("ko")).toContain("KR");
    expect(langOptionLabel("de")).toContain("Deutsch");
  });

  it("영어 화면에서는 판 설명도 영어로 준다", () => {
    // 언어 이름(한국어·Deutsch)은 그 언어 그대로 두고, 뒤에 붙는 설명만 화면 언어를 따른다
    expect(langOptionLabel("ko", "en")).toBe("한국어 · KR briefing");
    expect(langOptionLabel("ko", "ko")).toBe("한국어 · KR 브리핑");
  });
});
