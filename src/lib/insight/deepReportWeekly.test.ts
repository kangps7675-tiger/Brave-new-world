import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DEEP_REPORT_CRON,
  DEEP_REPORT_WINDOW_DAYS,
  kstDay,
  selectWeeklyRecipients,
  weeklyCategoryFor,
  weeklyIdempotencyKey,
} from "./deepReportWeekly";
import { categoryForWeekday, DEEP_REPORT_CATEGORIES } from "../deepReportCategories";
import { buildDeepReportMail } from "./deepReportMail";

/**
 * 정기 심층 보고서의 규칙만 따로 본다 — 요일 매핑, 대상 필터, 중복 방지 키.
 * 실제 발송 순서(D1·Resend)는 workers/cron-ingest/src/emailDeepReportWeekly.test.ts 가 진짜 SQLite로 끝까지 돌린다.
 */

const TOKEN = "a".repeat(64);

describe("요일별 정기 심층 보고서 — 규칙", () => {
  it("한국시간 요일 하나에 분야 하나 — 월=외교, 화=제재, 수=군사, 목=전장, 금=핵, 토=해양·사이버·우주, 일=정치", () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((w) => weeklyCategoryFor(w))).toEqual([
      "politics",
      "diplomacy",
      "sanctions",
      "military",
      "battlefield",
      "nuclear",
      "domains",
    ]);
    // 실제 표(deepReportCategories)와 어긋나지 않는다
    for (const weekday of [0, 1, 2, 3, 4, 5, 6]) {
      expect(DEEP_REPORT_CATEGORIES.find((c) => c.id === weeklyCategoryFor(weekday))?.weekday).toBe(weekday);
      expect(weeklyCategoryFor(weekday)).toBe(categoryForWeekday(weekday));
    }
  });

  it("크론 시각(22:30 UTC)은 이미 다음 날 한국시간 07:30 — 날짜와 요일을 한국시간으로 잡는다", () => {
    // 2026-12-10 22:30 UTC = 2026-12-11(금) 07:30 KST
    expect(kstDay(Date.parse("2026-12-10T22:30:00Z"))).toEqual({ dateKey: "2026-12-11", weekday: 5 });
    // 2026-12-13 22:30 UTC = 2026-12-14(월) 07:30 KST
    expect(kstDay(Date.parse("2026-12-13T22:30:00Z"))).toEqual({ dateKey: "2026-12-14", weekday: 1 });
    // 한국시간 자정 직전은 아직 그날이다
    expect(kstDay(Date.parse("2026-12-10T14:59:00Z"))).toEqual({ dateKey: "2026-12-10", weekday: 4 });
  });

  it("오늘 분야를 고른 사람만 고른다 — 분야가 다르거나, 심층을 끄거나, 확인 전이면 빠진다", () => {
    const rows = [
      { email: "a@x.test", lang: "ko", deep_categories: "nuclear", deep_unsub_token: TOKEN },
      { email: "b@x.test", lang: "ko", deep_categories: "diplomacy,nuclear", deep_unsub_token: TOKEN },
      { email: "c@x.test", lang: "ko", deep_categories: "military", deep_unsub_token: TOKEN },
      { email: "d@x.test", lang: "ko", deep_categories: "", deep_unsub_token: TOKEN },
      { email: "e@x.test", lang: "ko", deep_categories: "nuclear", deep_unsub_token: null },
      { email: "not-an-email", lang: "ko", deep_categories: "nuclear", deep_unsub_token: TOKEN },
    ];
    expect(selectWeeklyRecipients(rows, "nuclear").map((r) => r.email)).toEqual(["a@x.test", "b@x.test"]);
    // 'military' 안에 'nuclear'이 들어 있지 않다 — 쉼표 문자열 부분일치로 새지 않는다
    expect(selectWeeklyRecipients([{ email: "f@x.test", lang: "ko", deep_categories: "military_power", deep_unsub_token: TOKEN }], "military")).toHaveLength(0);
  });

  it("중복 방지 키는 날짜·분야·구독자로 하나 — 같은 날 같은 사람에게 두 통이 되지 않는다", () => {
    expect(weeklyIdempotencyKey("2026-12-11", "nuclear", "abc123")).toBe("deep-weekly-2026-12-11-nuclear-abc123");
    expect(weeklyIdempotencyKey("2026-12-11", "nuclear", "abc123")).toBe(weeklyIdempotencyKey("2026-12-11", "nuclear", "abc123"));
    expect(weeklyIdempotencyKey("2026-12-11", "nuclear", "abc123")).not.toBe(weeklyIdempotencyKey("2026-12-11", "military", "abc123"));
    expect(weeklyIdempotencyKey("2026-12-11", "nuclear", "abc123")).not.toBe(weeklyIdempotencyKey("2026-12-18", "nuclear", "abc123"));
  });

  it("크론 식이 wrangler 트리거·아침 브리핑과 어긋나지 않는다", () => {
    const toml = readFileSync("wrangler.ingest.toml", "utf8");
    expect(DEEP_REPORT_CRON).toBe("30 22 * * *");
    expect(toml).toContain(`"${DEEP_REPORT_CRON}"`);
    // 아침 브리핑(0 22)과 같은 시각이면 두 통이 몰린다 — 30분 떨어져 있어야 한다
    expect(DEEP_REPORT_CRON).not.toBe("0 22 * * *");
    expect(DEEP_REPORT_WINDOW_DAYS).toBe(7);
  });
});

describe("요일별 정기 심층 보고서 — 이메일 모양 (1번 시안)", () => {
  it("터미널 머리띠는 WEEKLY INTEL, CTA는 실시간 터미널로 간다", () => {
    const mail = buildDeepReportMail({
      category: "nuclear",
      lang: "ko",
      news: [],
      docs: [],
      now: Date.parse("2026-12-10T22:30:00Z"),
      publicBase: "https://site.test",
      unsubscribeUrl: "https://site.test/email/unsubscribe?token=deep",
    });
    // #02040a 다크 헤더 + 고정폭 배지 CROSSCHECKGLOBE // WEEKLY INTEL
    expect(mail.html).toContain("background:#02040a");
    expect(mail.html).toContain(">CROSSCHECKGLOBE<");
    expect(mail.html).toContain(">WEEKLY INTEL<");
    // 가독성 다크 본문 — #111827 바탕에 #f8fafc 제목
    expect(mail.html).toContain("background:#111827");
    expect(mail.html).toContain("#f8fafc");
    expect(mail.html).toContain("cv-headlineTitle");
    // CTA — 실시간 호가창·고래 알림 터미널
    expect(mail.html).toContain('href="https://site.test/?enter=1"');
    expect(mail.html).toContain("실시간 호가창·고래 알림 터미널 열기");
    // 해지 링크는 그대로
    expect(mail.html).toContain("token=deep");
  });
});
