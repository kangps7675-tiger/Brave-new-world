import { describe, expect, it } from "vitest";
import {
  HTML_LANG_HEADER,
  htmlLangForRequest,
  parseHtmlLangHeader,
  pathLanguagePreset,
} from "@/lib/htmlLang";

describe("htmlLang — 문서(<html lang>) 언어 판정", () => {
  it("헤더 이름은 x-cv-html-lang 하나만 쓴다", () => {
    expect(HTML_LANG_HEADER).toBe("x-cv-html-lang");
  });

  it("글로벌 루트 / 와 초크포인트 문서는 영어다", () => {
    expect(htmlLangForRequest("/")).toBe("en");
    expect(htmlLangForRequest("/chokepoints")).toBe("en");
    expect(htmlLangForRequest("/chokepoints/strait-of-malacca")).toBe("en");
    expect(htmlLangForRequest("/investigate")).toBe("en");
  });

  it("/en 은 영어, /ko·/korea 는 한국어다", () => {
    expect(htmlLangForRequest("/en")).toBe("en");
    expect(htmlLangForRequest("/en/")).toBe("en");
    expect(htmlLangForRequest("/ko")).toBe("ko");
    expect(htmlLangForRequest("/ko/")).toBe("ko");
    expect(htmlLangForRequest("/korea")).toBe("ko");
    expect(htmlLangForRequest("/korea/anything")).toBe("ko");
  });

  it("한국어 전용 화면(/leadership·/missile-tracker)은 ko, 한국어 기본 이중 언어 화면은 쿼리로 갈린다", () => {
    expect(htmlLangForRequest("/leadership")).toBe("ko");
    expect(htmlLangForRequest("/missile-tracker")).toBe("ko");
    expect(htmlLangForRequest("/sources")).toBe("ko");
    expect(htmlLangForRequest("/sources?lang=en")).toBe("en");
    expect(htmlLangForRequest("/sources", new URLSearchParams("lang=en"))).toBe("en");
    expect(htmlLangForRequest("/corrections")).toBe("ko");
    expect(htmlLangForRequest("/corrections?lang=en")).toBe("en");
    expect(htmlLangForRequest("/lead-record?lang=en")).toBe("en");
  });

  it("?lang=en|ko 는 경로 프리셋이 없는 주소에서만 문서 언어를 고른다", () => {
    expect(htmlLangForRequest("/?lang=ko")).toBe("ko");
    expect(htmlLangForRequest("/?lang=en")).toBe("en");
    expect(htmlLangForRequest("/", new URLSearchParams("lang=ko"))).toBe("ko");
    // 경로가 이미 언어를 말하면(/en·/ko) 쿼리가 뒤집지 않는다
    expect(htmlLangForRequest("/en?lang=ko")).toBe("en");
    expect(htmlLangForRequest("/ko?lang=en")).toBe("ko");
    // 이상한 값은 무시
    expect(htmlLangForRequest("/", "?lang=jp")).toBe("en");
  });

  it("경로 프리셋은 /en·/ko 세그먼트에만 걸린다 (/english·/korea 는 아님)", () => {
    expect(pathLanguagePreset("/en")).toBe("en");
    expect(pathLanguagePreset("/en/scene")).toBe("en");
    expect(pathLanguagePreset("/ko")).toBe("ko");
    expect(pathLanguagePreset("/english")).toBeNull();
    expect(pathLanguagePreset("/korea")).toBeNull();
    expect(pathLanguagePreset("/")).toBeNull();
    expect(pathLanguagePreset(null)).toBeNull();
  });

  it("미들웨어 헤더 값이 없거나 이상하면 영어 기본값", () => {
    expect(parseHtmlLangHeader("ko")).toBe("ko");
    expect(parseHtmlLangHeader(" KO ")).toBe("ko");
    expect(parseHtmlLangHeader("en")).toBe("en");
    expect(parseHtmlLangHeader(null)).toBe("en");
    expect(parseHtmlLangHeader(undefined)).toBe("en");
    expect(parseHtmlLangHeader("fr")).toBe("en");
  });
});
