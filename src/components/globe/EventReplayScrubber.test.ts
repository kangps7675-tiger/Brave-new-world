import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { EventReplayScrubber } from "@/components/globe/EventReplayScrubber";
import { ParchmentDossier } from "@/components/globe/ParchmentDossier";
import type { OfficialDocMeta } from "@/data/officialDocs";
import type { RelatedArticle } from "@/lib/officialDocs/match";
import type { StackItem } from "@/lib/incidentStack/build";
import { REPLAY_FORBIDDEN_PHRASES } from "@/lib/eventReplay";

const ANCHOR = Date.parse("2026-12-20T15:00:00Z");

const doc = (id: string, publishedAt: string, title = `Doc ${id}`): OfficialDocMeta => ({
  id,
  issuerIds: ["us"],
  kind: "factsheet",
  weight: "unilateral",
  title,
  publishedAt,
  sourceUrl: `https://x.gov/${id}`,
  fetchedAt: "2026-12-20",
  sha256: "a".repeat(64),
  language: "en",
  relatedTags: ["hormuz"],
  terms: "t",
});

const article = (over: Partial<RelatedArticle>): RelatedArticle => ({
  title: "Hormuz seizure report",
  url: "https://wire.com/1",
  source: "Wire",
  at: ANCHOR,
  tier: 1,
  label: null,
  ...over,
});

type ScrubberProps = Parameters<typeof EventReplayScrubber>[0];

function html(props: Partial<ScrubberProps> & { en: boolean; anchorAt: number }): string {
  return renderToStaticMarkup(createElement(EventReplayScrubber, props as ScrubberProps));
}

describe("EventReplayScrubber — 7일 전 리플레이 시간축 바", () => {
  it("한국어 — 제목·안내·D-7…D-day 눈금·재생 단추를 그리고 D-day 칸에 사건을 놓는다", () => {
    const out = html({
      en: false,
      anchorAt: ANCHOR,
      eventTitle: "Bandar Abbas port strike",
      eventSource: "Reuters",
      includeEvent: true,
    });
    expect(out).toContain("data-dossier-replay");
    expect(out).toContain("7일 전 리플레이");
    expect(out).toContain("공개 타임스탬프 기준 시간순 나열 · 인과관계 단정 아님");
    expect(out).toContain("▶");
    expect(out).toContain("재생");
    for (const label of ["D-7", "D-6", "D-5", "D-4", "D-3", "D-2", "D-1", "D-day"]) {
      expect(out).toContain(`data-dossier-replay-day="${label}"`);
    }
    expect(out).toContain('data-dossier-replay-panel');
    expect(out).toContain('data-day="D-day"');
    expect(out).toContain("Bandar Abbas port strike");
    expect(out).toContain('data-dossier-replay-item="event"');
    expect(out).toContain("2026-12-20 UTC");
    // 첫 화면에서는 사건이 있는 D-day만 채워져 있고 앞선 7일은 빈 날이다
    expect(out).toContain('data-dossier-replay-day="D-7" data-count="0" data-empty="1"');
    expect(out).toContain('data-dossier-replay-day="D-day" data-count="1" data-empty="0"');
  });

  it("영어 — 안내와 단추를 영어로 그린다", () => {
    const out = html({ en: true, anchorAt: ANCHOR, eventTitle: "Port strike", includeEvent: true });
    expect(out).toContain("7-day replay · D-7 → D-day");
    expect(out).toContain("Chronological list of public timestamps · not a causal claim");
    expect(out).toContain("Play");
    expect(out).toContain("D-day");
  });

  it("기록이 없는 날은 「기록 없음 (미수신 포함)」으로 정직하게 비운다", () => {
    const out = html({ en: false, anchorAt: ANCHOR, includeEvent: false });
    expect(out).toContain('data-dossier-replay-panel');
    expect(out).toContain('data-empty="1"');
    expect(out).toContain("data-dossier-replay-empty");
    expect(out).toContain("기록 없음 (미수신 포함)");
    expect(out).not.toContain("data-dossier-replay-item");

    const enOut = html({ en: true, anchorAt: ANCHOR, includeEvent: false });
    expect(enOut).toContain("No record (includes not received)");
  });

  it("날짜만 확인된 공식 문서는 해당 D-n 칸에만 세고, 시각 미확인 항목은 빼고 수를 밝힌다", () => {
    const out = html({
      en: false,
      anchorAt: ANCHOR,
      includeEvent: false,
      docs: [doc("d1", "2026-12-18"), doc("missing", "")],
      articles: [article({ at: Date.parse("2026-12-16T09:00:00Z") })],
    });
    // 2026-12-18 = D-2, 2026-12-16 = D-4
    expect(out).toContain('data-dossier-replay-day="D-2" data-count="1" data-empty="0"');
    expect(out).toContain('data-dossier-replay-day="D-4" data-count="1" data-empty="0"');
    expect(out).toContain('data-dossier-replay-day="D-1" data-count="0" data-empty="1"');
    // 발행 날짜가 빈 문서는 어느 칸에도 들어가지 않고 제외 수로만 남는다
    expect(out).toContain("data-dossier-replay-dropped");
    expect(out).toContain("제외: 시각 미확인 1건");
  });

  it("기준 시각이 숫자가 아니면 아무것도 그리지 않는다", () => {
    const out = html({ en: false, anchorAt: Number.NaN, eventTitle: "x" });
    expect(out).toBe("");
  });

  it("화면 문구에 금지 문구가 없다", () => {
    const out = html({
      en: false,
      anchorAt: ANCHOR,
      eventTitle: "Port strike",
      docs: [doc("d1", "2026-12-18")],
      articles: [article({})],
    });
    for (const phrase of REPLAY_FORBIDDEN_PHRASES) {
      expect(out).not.toContain(phrase);
    }
  });
});

describe("ParchmentDossier — 사건 파일 안에 7일 전 리플레이가 붙는다", () => {
  const liveuaItem: StackItem = {
    id: "liveua:7day-replay",
    source: "liveua",
    at: Date.parse("2026-12-20T08:00:00Z"),
    title: "Strike reported near the port",
    place: "Bandar Abbas",
    lat: 27.18,
    lng: 56.28,
    sea: null,
    liveua: {
      id: "ev-replay",
      regionId: "iran",
      resid: 1,
      theater: "middle-east",
      lat: 27.18,
      lng: 56.28,
      title: "Strike reported near the port",
      body: "Local reports of a strike near the port",
      sourceUrl: "https://liveuamap.com/en/2026/x",
      publishedAt: "2026-12-20T08:00:00Z",
      tags: [],
    },
  };

  it("단신 사건 파일에도 리플레이 바가 D-7…D-day 눈금과 안내 문구로 렌더된다", () => {
    const out = renderToStaticMarkup(
      createElement(ParchmentDossier, { en: false, item: liveuaItem, place: "flash", onClose: () => {} }),
    );
    expect(out).toContain("data-dossier-replay");
    expect(out).toContain("7일 전 리플레이 · D-7 → D-day");
    expect(out).toContain("공개 타임스탬프 기준 시간순 나열 · 인과관계 단정 아님");
    expect(out).toContain('data-dossier-replay-day="D-day" data-count="1" data-empty="0"');
    expect(out).toContain("data-dossier-replay-toggle");
  });
});
