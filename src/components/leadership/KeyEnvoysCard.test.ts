import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { KEY_ENVOYS } from "@/data/keyEnvoys";
import type { LeadershipFeedItem } from "@/lib/leadership/types";
import { KeyEnvoysCard } from "./KeyEnvoysCard";

/**
 * 「비공식 특사 · 핵심 협상 창구」 섹션의 서버 렌더 가드.
 *
 * 뱃지(비공식 특사/공식 협상 대표), 공식 직함과 협상 역할의 분리, 출처 URL·기준일,
 * 최근 보도 매칭, 빈 상태의 정직한 문구를 본다.
 */

const items: LeadershipFeedItem[] = [
  {
    id: "n1",
    kind: "news",
    title: "벨라루스 접경 포로 교환 현장에 미 특사 파견",
    originalTitle: "Witkoff and Kushner attend prisoner swap on Belarus border",
    url: "https://news.example/belarus",
    source: "BBC News",
    at: "2026-12-16T11:30:00Z",
  },
  {
    id: "n2",
    kind: "news",
    title: "Kushner briefs senators on Russia-Ukraine talks",
    originalTitle: "Kushner briefs senators on Russia-Ukraine talks",
    url: "https://news.example/senate",
    source: "AP News",
    at: "2026-12-02T10:00:00Z",
  },
  {
    id: "n3",
    kind: "news",
    title: "Ferry service resumes in the Aegean",
    originalTitle: "Ferry service resumes in the Aegean",
    url: "https://news.example/aegean",
    source: "Reuters",
    at: "2026-12-18T10:00:00Z",
  },
];

function render(over: { lang?: "ko" | "en"; feedState?: "loading" | "ok" | "failed"; list?: LeadershipFeedItem[] } = {}) {
  return renderToStaticMarkup(
    createElement(KeyEnvoysCard, {
      lang: over.lang ?? "ko",
      items: over.list ?? items,
      feedState: over.feedState ?? "ok",
    }),
  );
}

describe("특사 카드", () => {
  it("섹션 제목과 기준일, 인원 수를 그린다", () => {
    const html = render();
    expect(html).toContain("data-key-envoys-section");
    expect(html).toContain("비공식 특사 · 핵심 협상 창구");
    expect(html).toContain("기준일 2026-12-22");
    expect(html).toContain(`${KEY_ENVOYS.length}명`);
  });

  it("시드 인물을 모두 그리고 비공식 특사와 공식 협상 대표 배지를 나눈다", () => {
    const html = render();
    for (const envoy of KEY_ENVOYS) {
      expect(html).toContain(`data-envoy-id="${envoy.id}"`);
      expect(html).toContain(envoy.nameKo);
    }
    expect(html).toContain('data-envoy-id="kushner" data-envoy-kind="unofficial"');
    expect(html).toContain('data-envoy-id="witkoff" data-envoy-kind="official"');
    expect(html).toContain("비공식 특사");
    expect(html).toContain("공식 협상 대표");
  });

  it("공식 직함과 협상 역할을 따로 적고 출처 URL과 asOf를 붙인다", () => {
    const html = render();
    expect(html).toContain("공식 직함");
    expect(html).toContain("실제 협상 역할(공개 보도 기준)");
    expect(html).toContain("출처 귀속");
    expect(html).toContain("기준 2026-12-16");
    expect(html).toContain("공식 정부 직함 없음");
    expect(html).toContain('href="https://www.bbc.co.uk/news/articles/cwdr18prkzj2o"');
    expect(html).toContain('href="https://www.cnn.com/2026/02/18/politics/witkoff-kushner-iran-ukraine-geneva-analysis"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("BBC News · 2026. 12. 16.");
  });

  it("제목에 이름이 나온 최근 보도만 출처·날짜·원문 링크로 붙인다", () => {
    const html = render();
    expect(html).toContain('data-envoy-trail-url="https://news.example/belarus"');
    expect(html).toContain("벨라루스 접경 포로 교환 현장에 미 특사 파견");
    expect(html).toContain("BBC News");
    expect(html).toContain("2026. 12. 16.");
    // 같은 기사가 위트코프와 쿠슈너 두 카드에 각각 한 번씩 붙는다
    expect(html.split('data-envoy-trail-url="https://news.example/belarus"').length - 1).toBe(2);
    // 쿠슈너만 나온 기사는 한 카드에만 붙는다
    expect(html.split('data-envoy-trail-url="https://news.example/senate"').length - 1).toBe(1);
    // 관계없는 기사는 어느 카드에도 붙지 않는다
    expect(html).not.toContain("https://news.example/aegean");
    // 제목에 이름이 없는 사람의 카드는 빈 상태를 정직하게 적는다
    expect(html).toContain("최근 수신된 공개 보도 없음");
  });

  it("속보를 아직 받는 중이거나 못 받았으면 없는 것처럼 적지 않는다", () => {
    const loading = render({ list: [], feedState: "loading" });
    expect(loading).toContain("공개 보도를 받는 중입니다.");
    expect(loading).not.toContain("최근 수신된 공개 보도 없음");

    const failed = render({ list: [], feedState: "failed" });
    expect(failed).toContain("공개 보도를 받지 못해 확인하지 못했습니다.");
    expect(failed).not.toContain("최근 수신된 공개 보도 없음");

    const ok = render({ list: [], feedState: "ok" });
    expect(ok).toContain("최근 수신된 공개 보도 없음");
    expect(ok).not.toContain("data-envoy-trail-url");
  });

  it("영어 화면에서는 영어 이름·뱃지·빈 상태 문구를 쓴다", () => {
    const html = render({ lang: "en", list: [], feedState: "ok" });
    expect(html).toContain("Key envoys &amp; backchannels");
    expect(html).toContain("Unofficial envoy");
    expect(html).toContain("Official negotiator");
    expect(html).toContain("Official title");
    expect(html).toContain("Negotiation role (public reporting)");
    expect(html).toContain("No recent public reporting received");
    expect(html).toContain("Steve Witkoff");
  });

  it("엠대시를 쓰지 않는다", () => {
    expect(render()).not.toContain("—");
    expect(render({ lang: "en" })).not.toContain("—");
  });
});
