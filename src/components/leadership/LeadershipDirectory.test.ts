import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// CSS 모듈은 이 저장소 테스트 환경에서 PostCSS를 타지 않게 비워 둔다. 클래스 이름만 있으면 된다.
vi.mock("./LeadershipDirectory.module.css", () => ({
  default: new Proxy({}, { get: (_target, key) => String(key) }),
}));
import { LEADERS } from "@/data/leadership";
import { PersonPanel } from "./PersonPanel";
import { LeadershipDirectory } from "./LeadershipDirectory";

/**
 * 화면이 실제로 그려지는지 보는 가드.
 *
 * 자료가 139명이라 손으로 확인하기 어렵다. 서버 렌더 한 번으로 네 파트와 카드, 인물 칸이
 * 예외 없이 그려지는지 본다. (네트워크는 useEffect 안에서만 부르므로 여기서는 타지 않는다.)
 */
describe("조직도 화면", () => {
  const html = renderToStaticMarkup(createElement(LeadershipDirectory));

  it("네 파트를 모두 그린다", () => {
    for (const part of ["행정부", "외교부", "국방부", "정보부처"]) {
      expect(html).toContain(part);
    }
  });

  it("기본 나라(미국)의 국가원수 카드를 그린다", () => {
    expect(html).toContain("도널드 트럼프");
    expect(html).toContain("마코 루비오");
    expect(html).toContain("존 랫클리프");
  });

  it("지역 탭과 나라 탭, 최근 교체 필터를 둔다", () => {
    expect(html).toContain("동아시아");
    expect(html).toContain("중동");
    expect(html).toContain("최근 교체만 보기");
    expect(html).toContain("최근 교체");
  });

  it("나가기와 한국 시사점 출구를 둔다", () => {
    expect(html).toContain('href="/landing"');
    expect(html).toContain('href="/korea"');
    expect(html).toContain('data-nav-exit-from="leadership"');
  });

  it("엠대시를 쓰지 않는다", () => {
    expect(html).not.toContain("—");
  });
});

describe("인물 칸", () => {
  it("후임 내정과 전임자를 함께 보여 준다", () => {
    const leader = LEADERS.find((l) => l.id === "cho")!;
    const html = renderToStaticMarkup(
      createElement(PersonPanel, {
        lang: "ko",
        now: Date.parse("2026-12-09T09:00:00Z"),
        leader,
        expert: null,
        mentions: null,
        onClose: () => {},
      }),
    );
    expect(html).toContain("조현");
    expect(html).toContain("임웅순");
    expect(html).toContain("조태열");
    expect(html).toContain("인사청문회");
    expect(html).toContain("최근 언급");
  });

  it("정밀 보고서 네 칸과 연결 인물 주소를 그린다", () => {
    const leader = LEADERS.find((l) => l.id === "rubio")!;
    const html = renderToStaticMarkup(
      createElement(PersonPanel, {
        lang: "ko",
        now: Date.parse("2026-12-09T09:00:00Z"),
        leader,
        expert: null,
        mentions: null,
        onClose: () => {},
      }),
    );
    expect(html).toContain("핵심 요약");
    expect(html).toContain("발언 / 동향 / 문서");
    expect(html).not.toContain("물리 움직임");
    expect(html).toContain("직전 인사 대비");
    expect(html).toContain("연결 인물");
    expect(html).toContain('href="/leadership?leader=trump"');
    expect(html).toContain("미확인");
  });

  it("영어 화면에는 한글이 새지 않는다", () => {
    const leader = LEADERS.find((l) => l.id === "clayton")!;
    const html = renderToStaticMarkup(
      createElement(PersonPanel, {
        lang: "en",
        now: Date.parse("2026-12-09T09:00:00Z"),
        leader,
        expert: null,
        mentions: null,
        onClose: () => {},
      }),
    );
    expect(html).toContain("Jay Clayton");
    expect(html).toContain("Tulsi Gabbard");
    expect(html).not.toMatch(/[가-힣]/);
  });
});
