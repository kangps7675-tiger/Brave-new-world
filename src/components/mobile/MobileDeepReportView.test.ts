import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { MobileDeepReportView } from "@/components/mobile/MobileDeepReportView";
import type { StackItem } from "@/lib/incidentStack/build";

const item: StackItem = {
  id: "flash-1",
  source: "liveua",
  at: Date.parse("2026-12-09T10:00:00Z"),
  title: "호르무즈 해협 인근 유조선 피격",
  place: "호르무즈",
  lat: 26.6,
  lng: 56.3,
  sea: "hormuz",
  detail: "유조선 두 척이 피격됐다는 보도.",
};

const render = (props: Record<string, unknown>) =>
  renderToString(createElement(MobileDeepReportView, { en: false, items: [item], newsPool: [], onBack: () => {}, ...props }));

describe("모바일 심층 보고서 렌더 스모크", () => {
  it("목록에 진도·낱말 풀이·세 묶음이 보인다", () => {
    const html = render({});
    expect(html).toContain("심층 보고서");
    expect(html).toContain("오늘 확인한 근거 0건");
    expect(html).toContain("이 기기에만 저장");
    expect(html).toContain("여기 나오는 낱말 먼저 알기");
    expect(html).toContain("오늘 올라온 사건");
    // 장기 사안이 맨 위 — 받기 전에는 기본 목록(고정 4개 + 기본 1자리)
    expect(html).toContain("장기 사안");
    expect(html).toContain("고정 4개와 달마다 바뀌는 1자리");
    expect(html).toContain("러시아-우크라이나 전쟁");
    expect(html.indexOf("data-deep-issues")).toBeLessThan(html.indexOf("오늘 올라온 사건"));
    expect(html).toContain("정부·국제기구가 낸 문서");
    expect(html).toContain("연구기관·싱크탱크 분석");
    expect(html).toContain("호르무즈 해협 인근 유조선 피격");
    // 자료가 없으면 없다고 적는다
    expect(html).toContain("받아 둔 정부·국제기구 문서가 아직 없습니다");
  });

  it("영어 화면은 한국어를 남기지 않는다", () => {
    const html = render({ en: true });
    expect(html).toContain("Today&#x27;s events");
    expect(html).toContain("Long-running issues");
    expect(html).toContain("Evidence checked today: 0");
    expect(html).not.toContain("오늘 올라온 사건");
    expect(html).not.toContain("장기 사안");
    expect(html).not.toContain("오늘 확인한 근거");
  });

  it("장기 사안을 바로 펼치면 사안 보고서가 열리고 목록은 숨는다", () => {
    const html = render({ initialIssueId: "taiwan-strait" });
    expect(html).toContain('data-mobile-issue="taiwan-strait"');
    expect(html).toContain("쌓인 자료를 불러오는 중입니다");
    expect(html).not.toContain("data-deep-list");
  });

  it("보고서를 바로 펼치면 차례(결론·미확인·관보·연구기관·이어서)가 나온다", () => {
    const html = render({ initialAnchor: { kind: "case", id: "flash-1" } });
    expect(html).toContain("data-deep-report");
    expect(html).toContain("핵심 결론");
    expect(html).toContain("아직 모르는 것");
    expect(html).toContain("정부 관보·공식 문서");
    expect(html).toContain("싱크탱크·연구기관 근거");
    expect(html).toContain("이어서 읽기");
    expect(html).toContain("근거 0건 중 0건 확인");
    expect(html).toContain("CONFLICT-VIEW");
    // 근거가 비면 '직접 맞물린 근거 없음'으로 남긴다 — 비슷한 분야 글로 채우지 않는다
    expect(html).toContain("직접 맞물린 관보·공식 문서 없음");
    expect(html).toContain("직접 맞물린 연구글 없음");
    // 목록으로 돌아가는 길이 남아 있다
    expect(html).toContain("목록");
  });
});
