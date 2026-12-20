import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  LeadTimeRecordBoard,
  LeadTimeTrackRecordModal,
} from "@/components/globe/LeadTimeTrackRecordModal";
import type { LeadTimeCase, LeadTimeRecordPayload } from "@/lib/leadTimeRecord";

/**
 * 선행 적중 기록 창 — 값이 없을 때와 있을 때 무엇을 적는지, 영어 화면에 한글이 새지 않는지.
 * 값은 서버(`/api/lead-time-record`)가 준 것만 그린다.
 */

const T0 = Date.parse("2026-12-20T00:00:00Z");
const MIN = 60_000;

const CASE: LeadTimeCase = {
  id: "market:0xmarket1:1797724800000",
  kind: "market",
  eventGroup: "market",
  titleKo: "호르무즈 봉쇄 확률 +8.2%p 급등",
  titleEn: "Hormuz closure odds +8.2%p surge",
  provider: "Polymarket",
  signalAt: T0,
  matchedNewsAt: T0 + 12 * MIN,
  detectedAt: T0 + 15 * MIN,
  leadMs: 12 * MIN,
  leadMinutes: 12,
  ahead: true,
  newsTitle: "Hormuz traffic halted after warnings",
  newsSource: "Reuters",
  newsUrl: "https://example.com/news-1",
  signalUrl: "https://polymarket.com/event/hormuz",
  relation: "signal_followup",
  insightKo: "시장 확률이 12분 먼저 +8.2%p 상승한 뒤 같은 사안 보도가 나와, 일부 현장 정보가 먼저 반영됐을 가능성이 있습니다.",
  insightEn: "Market odds rose +8.2%p 12m before the same-issue report — some information may have been priced in first.",
  moveDirection: "spike",
  moveDelta: 0.082,
};

function livePayload(): LeadTimeRecordPayload {
  return {
    ok: true,
    fetchedAt: new Date(T0 + 30 * MIN).toISOString(),
    status: "live",
    total: 1,
    cases: [CASE],
    summary: {
      verifiedCount: 1,
      aheadCount: 1,
      averageLeadMinutes: 12,
      medianLeadMinutes: 12,
      maxLeadMinutes: 12,
      byKind: { market: 1, energy: 0, firms: 0, physical: 0 },
    },
  };
}

function zeroPayload(): LeadTimeRecordPayload {
  return {
    ok: true,
    fetchedAt: new Date(T0 + 30 * MIN).toISOString(),
    status: "collecting",
    total: 0,
    cases: [],
    summary: {
      verifiedCount: 0,
      aheadCount: 0,
      averageLeadMinutes: null,
      medianLeadMinutes: null,
      maxLeadMinutes: null,
      byKind: { market: 0, energy: 0, firms: 0, physical: 0 },
    },
  };
}

function board(props: Partial<Parameters<typeof LeadTimeRecordBoard>[0]> = {}): string {
  return renderToStaticMarkup(
    createElement(LeadTimeRecordBoard, {
      data: null,
      loading: false,
      failed: false,
      en: false,
      ...props,
    }),
  );
}

describe("LeadTimeRecordBoard — 정직한 세 상태", () => {
  it("읽는 중에는 읽는다고 적는다", () => {
    const html = board({ loading: true });
    expect(html).toContain("data-lead-time-loading");
    expect(html).toContain("실측 기록을 읽는 중");
  });

  it("저장소를 못 읽었으면 「0건」과 섞지 않고 실패라고 적는다", () => {
    const html = board({ failed: true });
    expect(html).toContain("data-lead-time-failed");
    expect(html).toContain("기록을 받지 못했습니다. 「0건」과는 다릅니다.");
    expect(html).not.toContain("실측 매칭 수집 중");
  });

  it("0건이면 「실측 매칭 수집 중 (0건)」과 — 평균을 적고 사례를 지어내지 않는다", () => {
    const html = board({ data: zeroPayload() });
    expect(html).toContain("data-lead-time-zero");
    expect(html).toContain("실측 매칭 수집 중 (0건)");
    expect(html).toContain("누적 검증 건수");
    expect(html).toContain("평균 선행 시간");
    expect(html).toContain("—");
    expect(html).not.toContain("data-lead-time-item");
  });

  it("발동 기록이 있으면 요약과 타임라인·원문 링크·연관 가능성 문구를 그린다", () => {
    const html = board({ data: livePayload() });
    expect(html).toContain('data-lead-time-status="live"');
    expect(html).toContain("호르무즈 봉쇄 확률 +8.2%p 급등");
    expect(html).toContain("선행 신호");
    expect(html).toContain("후속 속보");
    expect(html).toContain("+12분 선행");
    expect(html).toContain("+12분");
    expect(html).toContain("원문 열기 ↗");
    expect(html).toContain('href="https://example.com/news-1"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("후속 속보와 연관 가능성 (미확인)");
    expect(html).toContain("평시 가동·별개 사안일 가능성 있음");
    expect(html).toContain("가능성이 있습니다");
    expect(html).not.toContain("실측 매칭 수집 중");
    expect(html).toContain('data-lead-time-item="market:0xmarket1:1797724800000"');
  });

  it("영어 화면에는 한글이 없다 — 0건·실패·목록 모두", () => {
    const zero = renderToStaticMarkup(
      createElement(LeadTimeRecordBoard, {
        data: zeroPayload(),
        loading: false,
        failed: false,
        en: true,
      }),
    );
    expect(zero).toContain("Collecting real matched records (0)");
    expect(zero).not.toMatch(/[가-힣]/);

    const failed = renderToStaticMarkup(
      createElement(LeadTimeRecordBoard, {
        data: null,
        loading: false,
        failed: true,
        en: true,
      }),
    );
    expect(failed).toContain("This is not the same as zero cases.");
    expect(failed).not.toMatch(/[가-힣]/);

    const live = renderToStaticMarkup(
      createElement(LeadTimeRecordBoard, {
        data: livePayload(),
        loading: false,
        failed: false,
        en: true,
      }),
    );
    expect(live).toContain("+12m ahead");
    expect(live).toContain("Open article ↗");
    expect(live).toContain("Possible link (unconfirmed)");
    expect(live).toContain("Hormuz closure odds +8.2%p surge");
    expect(live).not.toMatch(/[가-힣]/);
  });
});

describe("LeadTimeTrackRecordModal — 닫힘·열림", () => {
  it("닫혀 있으면 아무것도 그리지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(LeadTimeTrackRecordModal, { open: false, onClose: () => {}, lang: "ko" }),
    );
    expect(html).toBe("");
  });

  it("열려 있으면 접근 가능한 대화상자와 제목·개인정보 미노출 안내를 그린다", () => {
    const html = renderToStaticMarkup(
      createElement(LeadTimeTrackRecordModal, { open: true, onClose: () => {}, lang: "ko" }),
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain("선행 적중 기록");
    expect(html).toContain("뉴스보다 먼저 튄 신호");
    expect(html).toContain("구독자 식별자·푸시 주소 같은 개인정보는 저장·노출하지 않습니다");
    expect(html).toContain("실측 기록을 읽는 중");
    expect(html).toContain("data-lead-time-close");
  });
});
