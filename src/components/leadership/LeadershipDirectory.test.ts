import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// CSS 모듈은 이 저장소 테스트 환경에서 PostCSS를 타지 않게 비워 둔다. 클래스 이름만 있으면 된다.
vi.mock("./LeadershipDirectory.module.css", () => ({
  default: new Proxy({}, { get: (_target, key) => String(key) }),
}));
import { LEADERS, LEADERSHIP_AS_OF } from "@/data/leadership";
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

  it("비공식 특사·핵심 협상 창구 섹션을 함께 그린다", () => {
    expect(html).toContain("data-key-envoys-section");
    expect(html).toContain("비공식 특사 · 핵심 협상 창구");
    expect(html).toContain("스티브 위트코프");
    expect(html).toContain("재러드 쿠슈너");
  });

  it("지역 탭과 나라 탭, 최근 교체 필터를 둔다", () => {
    expect(html).toContain("동아시아");
    expect(html).toContain("중동");
    expect(html).toContain("국제기구");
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

  it("상단 확인일과 하단 대조일이 같은 기준일을 쓴다", () => {
    expect(html).toContain(`현직 확인 ${LEADERSHIP_AS_OF}`);
    expect(html).toContain(`${LEADERSHIP_AS_OF}에 대조했습니다`);
    expect(html).not.toContain("2026-12-09에 대조했습니다");
  });

  it("인물 교체 동향에 오늘보다 미래 날짜를 적지 않는다", () => {
    // 지명일이 청문회 예정일로 바뀌면 "2026. 12. 14."가 목록 맨 위에 뜨던 문제(2026-12-13)
    expect(html).not.toContain("2026. 12. 14.");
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

  it("이름으로 찾은 발언·동향을 여러 건, 요약과 원문 링크까지 그린다", () => {
    const leader = LEADERS.find((l) => l.id === "rubio")!;
    const record = (id: string, kind: "statement" | "activity", title: string, at: string, extra: Record<string, unknown> = {}) => ({
      id,
      kind,
      at,
      source: "Reuters",
      title,
      url: `https://n.example/${id}`,
      ...extra,
    });
    const html = renderToStaticMarkup(
      createElement(PersonPanel, {
        lang: "ko",
        now: Date.parse("2026-12-09T09:00:00Z"),
        leader,
        expert: null,
        mentions: null,
        onClose: () => {},
        latest: {
          state: "ok",
          statement: record("s1", "statement", "Rubio says Hormuz must stay open", "2026-12-09T10:00:00Z", {
            summary: "호르무즈 해협 통항은 계속 열려 있어야 한다고 말했다.",
          }),
          activity: record("a1", "activity", "Rubio meets Gulf ministers", "2026-12-08T10:00:00Z"),
          statements: [
            record("s1", "statement", "Rubio says Hormuz must stay open", "2026-12-09T10:00:00Z", {
              summary: "호르무즈 해협 통항은 계속 열려 있어야 한다고 말했다.",
            }),
            record("s2", "statement", "Rubio warns Iran over enrichment", "2026-12-07T10:00:00Z"),
            record("s3", "statement", "Rubio: talks can resume", "2026-12-05T10:00:00Z"),
          ],
          activities: [
            record("a1", "activity", "Rubio meets Gulf ministers", "2026-12-08T10:00:00Z"),
            record("a2", "activity", "Rubio visits Riyadh", "2026-12-04T10:00:00Z"),
          ],
        },
      }),
    );
    // 세 건의 발언과 두 건의 동향이 모두 나온다
    expect(html).toContain("Rubio says Hormuz must stay open");
    expect(html).toContain("Rubio warns Iran over enrichment");
    expect(html).toContain("Rubio: talks can resume");
    expect(html).toContain("Rubio visits Riyadh");
    // 요약과 원문 링크도 함께 보인다
    expect(html).toContain("호르무즈 해협 통항은 계속 열려 있어야 한다고 말했다.");
    expect(html).toContain("원문 열기");
    expect(html.match(/data-record-url/g)?.length).toBe(5);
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
