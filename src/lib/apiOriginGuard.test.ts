import { afterEach, describe, expect, it } from "vitest";
import {
  isAllowedApiOrigin,
  isCrossSiteApiRequest,
  rejectCrossSiteApiRequest,
} from "@/lib/apiOriginGuard";

const SAVED = { ...process.env };

function req(url: string, headers: Record<string, string> = {}): Request {
  return new Request(url, { method: "POST", headers });
}

describe("apiOriginGuard", () => {
  afterEach(() => {
    process.env = { ...SAVED };
  });

  it("Origin·Sec-Fetch-Site 가 모두 없는 비브라우저 요청은 통과", () => {
    expect(isCrossSiteApiRequest(req("https://crosscheckglobe.com/api/translate-text"))).toBe(false);
    expect(rejectCrossSiteApiRequest(req("https://crosscheckglobe.com/api/translate-text"))).toBeNull();
  });

  it("같은 출처(호스트 일치) 요청은 통과", () => {
    const r = req("https://crosscheckglobe.com/api/translate-text", {
      origin: "https://crosscheckglobe.com",
      "sec-fetch-site": "same-origin",
    });
    expect(isCrossSiteApiRequest(r)).toBe(false);
  });

  it("허용된 운영 출처(www)는 통과", () => {
    const r = req("https://crosscheckglobe.com/api/claude/why-matters", {
      origin: "https://www.crosscheckglobe.com",
      "sec-fetch-site": "same-site",
    });
    expect(isCrossSiteApiRequest(r)).toBe(false);
  });

  it("비-www 와 옛 주소(conflict-view.vercel.app) 출처도 허용 목록에 있다", () => {
    const r = req("https://www.crosscheckglobe.com/api/ask-layers", {
      origin: "https://conflict-view.vercel.app",
    });
    expect(isAllowedApiOrigin("https://crosscheckglobe.com", r)).toBe(true);
    expect(isAllowedApiOrigin("https://www.crosscheckglobe.com", r)).toBe(true);
    expect(isAllowedApiOrigin("https://conflict-view.vercel.app", r)).toBe(true);
  });

  it("옛 도메인(verdictglobe.com · www.verdictglobe.com) 출처도 호환으로 허용한다", () => {
    const r = req("https://www.crosscheckglobe.com/api/ask-layers", {
      origin: "https://www.verdictglobe.com",
    });
    expect(isAllowedApiOrigin("https://verdictglobe.com", r)).toBe(true);
    expect(isAllowedApiOrigin("https://www.verdictglobe.com", r)).toBe(true);
    expect(isCrossSiteApiRequest(r)).toBe(false);
  });

  it("허용 목록 밖 Origin 은 차단하고 403 응답을 준다", () => {
    const r = req("https://crosscheckglobe.com/api/translate-text", {
      origin: "https://evil.example",
    });
    expect(isCrossSiteApiRequest(r)).toBe(true);
    const res = rejectCrossSiteApiRequest(r)!;
    expect(res.status).toBe(403);
    return res.json().then((json) => {
      expect((json as { error: string }).error).toBe("cross_site_blocked");
    });
  });

  it("Sec-Fetch-Site: cross-site 는 Origin 이 없어도 차단", () => {
    const r = req("https://crosscheckglobe.com/api/dossier-claims", { "sec-fetch-site": "cross-site" });
    expect(isCrossSiteApiRequest(r)).toBe(true);
  });

  it("Origin: null(샌드박스 iframe)은 차단", () => {
    const r = req("https://crosscheckglobe.com/api/dossier-claims", { origin: "null" });
    expect(isCrossSiteApiRequest(r)).toBe(true);
  });

  it("미리보기 배포 호스트와 같은 Origin 은 통과", () => {
    const r = req("https://feature-x.vercel.app/api/ask-layers", {
      origin: "https://feature-x.vercel.app",
      "sec-fetch-site": "same-origin",
    });
    expect(isCrossSiteApiRequest(r)).toBe(false);
  });

  it("VERDICTGLOBE_ALLOWED_ORIGINS 로 추가 출처를 열 수 있다", () => {
    process.env.VERDICTGLOBE_ALLOWED_ORIGINS = "https://app.example.com";
    const r = req("https://crosscheckglobe.com/api/ask-layers", { origin: "https://app.example.com" });
    expect(isAllowedApiOrigin("https://app.example.com", r)).toBe(true);
  });
});
