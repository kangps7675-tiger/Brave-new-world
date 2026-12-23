import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { MobileDeepReportView } from "@/components/mobile/MobileDeepReportView";
import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsStreamItem } from "@/lib/news/types";
import { WEB_BRIEF_SECTIONS } from "@/lib/deepReport/webBrief";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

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

/** 판정에 쓰인 기사 한 건 — 각주 [1]과 출처 줄이 이 기사에서 나온다 */
const newsPool = [
  {
    id: "news-1",
    title: item.title,
    link: "https://example.org/hormuz",
    source: "reuters",
    publisher: "Reuters",
    pubDate: "2026-12-09T09:00:00Z",
    theater: "middle-east" as const,
    trustTier: 1 as const,
    summary: "유조선 두 척이 호르무즈 해협 인근에서 피격됐다.",
  },
  {
    id: "news-2",
    title: item.title,
    link: "https://example.org/hormuz-2",
    source: "ap",
    publisher: "Associated Press",
    pubDate: "2026-12-09T09:20:00Z",
    theater: "middle-east" as const,
    trustTier: 1 as const,
    summary: "현지 당국은 호르무즈 해협 인근 유조선 피격으로 선원 두 명이 다쳤다고 밝혔다.",
  },
  {
    id: "news-3",
    title: item.title,
    link: "https://example.org/hormuz-3",
    source: "afp",
    publisher: "Agence France-Presse",
    pubDate: "2026-12-09T09:30:00Z",
    theater: "middle-east" as const,
    trustTier: 1 as const,
    summary: "예멘 후티 반군은 호르무즈 해협에서 발생한 유조선 공격의 배후를 부인했다.",
  },
] as unknown as NewsStreamItem[];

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

  it("보고서를 바로 펼치면 안내·요약·다섯 장·한계·출처 차례로 선다", () => {
    const html = render({ initialAnchor: { kind: "case", id: "flash-1" }, newsPool });
    expect(html).toContain("data-deep-report");
    // 상단 안내 — 기준일과 근거·인용 건수
    expect(html).toContain("data-deep-notice");
    expect(html).toContain("기준일");
    expect(html).toContain("초록 (Abstract)");
    expect(html).toContain("CrossCheckGlobe");
    expect(html).toContain("근거 0건 중 0건 확인");
    // 다섯 장은 웹 `WEB_BRIEF_SECTIONS`와 같은 이름·같은 순서
    for (const section of WEB_BRIEF_SECTIONS) expect(html).toContain(section.ko);
    const positions = WEB_BRIEF_SECTIONS.map((section) => html.indexOf(`data-deep-sec="${section.id}"`));
    expect(positions.every((at) => at > 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    // 장 안의 곁가지 — 사진·추세·교차 막대·지켜볼 점
    expect(html).toContain("data-deep-photos");
    expect(html).toContain("data-deep-trend");
    expect(html).toContain("data-deep-signals");
    expect(html).toContain("앞으로 확인할 신호");
    // 한계와 참고문헌
    expect(html).toContain("이 보고서의 한계");
    expect(html).toContain("data-deep-sources");
    expect(html).toContain("참고문헌");
    expect(html).toContain("Reuters");
    // 목록으로 돌아가는 길이 남아 있다
    expect(html).toContain("목록으로 돌아가기");
  });

  it("각주 번호와 출처 줄이 이어지고 근거 URL을 단다", () => {
    const html = render({ initialAnchor: { kind: "case", id: "flash-1" }, newsPool });
    expect(html).toContain("deep-src-1");
    expect(html).toContain('aria-label="source 1"');
    expect(html).toContain("https://example.org/hormuz");
    expect(html).toContain("Reuters");
  });

  it("영어 보고서도 다섯 장 이름이 영어로 선다", () => {
    const html = render({ initialAnchor: { kind: "case", id: "flash-1" }, newsPool, en: true });
    for (const section of WEB_BRIEF_SECTIONS) expect(html).toContain(section.en);
    expect(html).toContain("Limits of this report");
    expect(html).not.toContain("이 보고서의 한계");
  });

  it("검증된 본문·인용문이 부족하면 보고서를 만들지 않고 부족하다고 밝힌다", () => {
    const html = render({ initialAnchor: { kind: "case", id: "flash-1" }, newsPool: [] });
    expect(html).toContain("data-deep-insufficient");
    expect(html).toContain("검증된 본문·인용문이 있는 자료가 부족해 요약을 생성하지 않았습니다");
    expect(html).toContain("본문이나 인용문을 확인할 수 있는 자료가 모자랍니다");
    expect(html).not.toContain("Thesis and market pricing");
    expect(html).not.toContain("이 보고서의 한계");
  });

  it("1차 공식 원문 A4 묶음이 따로 서고, 받기 전에는 없다고 적는다", () => {
    const html = render({});
    expect(html).toContain("1차 공식 원문 · A4");
    expect(html).toContain("미 재무부(OFAC)·연방관보·미 국방부·국방부 조달·미 상무부 산업안보국(BIS)·UN 안보리·국제원자력기구(IAEA)");
    expect(html).toContain("받아 둔 1차 공식 원문이 아직 없습니다.");
    expect(html.indexOf("정부·국제기구가 낸 문서")).toBeLessThan(html.indexOf("1차 공식 원문 · A4"));
    expect(html.indexOf("1차 공식 원문 · A4")).toBeLessThan(html.indexOf("연구기관·싱크탱크 분석"));
  });

  it("연구기관 목록은 양피지 리더로 바로 읽게 하고, 출처 줄에도 리더 단추를 둔다", () => {
    const src = read("./MobileDeepReportView.tsx");
    // 목록 줄을 누르면 양피지 리더가 열린다
    expect(src).toContain("openThinkTankReader({");
    expect(src).toContain("data-deep-open-reader");
    expect(src).toContain("data-deep-source-reader");
    expect(src).toContain("OfficialRecordA4Modal");
    expect(src).toContain("data-deep-official-a4-row");
  });
});
