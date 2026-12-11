import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { LandingSignup } from "@/components/landing/LandingSignup";
import { MobileEmailSignup } from "@/components/mobile/MobileEmailSignup";
import { EMAIL_HONEYPOT_FIELD, EMAIL_HONEYPOT_PROPS } from "@/lib/emailHoneypot";

/**
 * 모바일 자동완성 오탐 방지 — 숨은 칸 이름이 `company`면 삼성 인터넷·크롬이 회사명을 채워
 * 서버 스팸 필터에 걸린다(200 ok인데 메일은 안 감). 이름과 속성이 되돌아가지 않게 지킨다.
 */

const rendered = {
  mobile: renderToString(createElement(MobileEmailSignup, { en: false })),
  landing: renderToString(createElement(LandingSignup)),
};

describe("이메일 신청 폼의 숨은 칸", () => {
  it("이름이 자동완성 휴리스틱(company·organization·name·email)과 겹치지 않는다", () => {
    expect(EMAIL_HONEYPOT_FIELD).toBe("cv_hp_ref");
    for (const heuristic of ["company", "organization", "name", "email", "phone", "address"]) {
      expect(EMAIL_HONEYPOT_FIELD).not.toBe(heuristic);
    }
  });

  it("모바일·랜딩 폼 모두 새 이름과 자동완성 차단 속성으로 그린다", () => {
    for (const html of [rendered.mobile, rendered.landing]) {
      expect(html).toContain('name="cv_hp_ref"');
      expect(html).not.toContain('name="company"');
      expect(html).toMatch(/autocomplete="new-password"/i);
      expect(html).toContain('tabindex="-1"');
      expect(html).toContain('aria-hidden="true"');
      expect(html).toContain('data-lpignore="true"');
      expect(html).toContain('data-1p-ignore="true"');
      expect(html).toContain('data-bwignore="true"');
    }
  });

  it("숨은 칸 값은 그대로 서버의 company 필드로 보낸다(스팸 필터 유지)", () => {
    for (const path of [
      "src/components/mobile/MobileEmailSignup.tsx",
      "src/components/landing/LandingSignup.tsx",
    ]) {
      const src = readFileSync(path, "utf8");
      expect(src).toContain(`company: String(data.get(EMAIL_HONEYPOT_FIELD) ?? "")`);
      expect(src).toContain("EMAIL_HONEYPOT_PROPS");
      // 예전 이름으로 되돌아가지 않았는지
      expect(src).not.toContain('data.get("company")');
    }
    expect(EMAIL_HONEYPOT_PROPS.name).toBe(EMAIL_HONEYPOT_FIELD);
  });
});
