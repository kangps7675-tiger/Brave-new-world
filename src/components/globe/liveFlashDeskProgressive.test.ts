import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LiveFlashDesk } from "@/components/globe/LiveFlashDesk";
import type { StackItem } from "@/lib/incidentStack/build";

/**
 * 우측 「속보」 창 — 2026-12-26 대개편.
 * 시그널 보드·UKMTO·국방부·군사동향은 하단 「시그널」 서랍으로 내려갔고,
 * 우측 첫 화면은 속보 카드 목록이다. 앞쪽 몇 장만 먼저 그리고 나머지는 프레임을 넘겨 이어 그린다.
 */

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
const now = Date.now();
const base = { source: "rss" as const, place: "이란", lat: 35.4, lng: 51.2, sea: null };

function items(count: number): StackItem[] {
  return Array.from({ length: count }, (_, i) => ({
    ...base,
    id: `item-${i}`,
    at: now - i * 60_000,
    title: `Strait of Hormuz closed after tanker seizure ${i}`,
  }));
}

function render(count: number): string {
  return renderToStaticMarkup(
    createElement(LiveFlashDesk, {
      lang: "en",
      items: items(count),
      shipIds: new Set<string>(),
      selectedId: null,
      onSelect: () => undefined,
      onClose: () => undefined,
      onBackToInbox: () => undefined,
      onGoToLocation: () => undefined,
    }),
  );
}

function count(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

describe("속보 창 · 최대 100건 상한", () => {
  it("150건이어도 첫 화면은 앞쪽 일부만 그리고, 더 보기 안내가 최대 100건 상한을 적는다", () => {
    const html = render(150);
    const cards = count(html, 'data-flash-card="true"');
    expect(cards).toBe(8);
    expect(html).toContain("data-desk-more");
    expect(html).toContain("92 more coming in"); // min(150, 100) - 8
    expect(html).not.toContain("data-desk-capped");
  });

  it("100건 이하는 예전처럼 남은 장수를 세고 상한 안내를 띄우지 않는다", () => {
    const html = render(60);
    expect(html).toContain("52 more coming in"); // 60 - 8
    expect(html).not.toContain("data-desk-capped");
  });

  it("번역 범위는 늘리지 않는다 — 그린 제목 + 앞 40건 요약 상한, 상한 100건", () => {
    const src = read("./LiveFlashDesk.tsx");
    expect(src).toContain("const SUMMARY_TR_LIMIT = 40;");
    expect(src).toContain("const totalRows = capDeskRows(listCount);");
    expect(src).toContain("Math.min(revealRows, SUMMARY_TR_LIMIT)");
    expect(src).toContain("listItems.slice(0, revealRows).map((i) => i.title)");
    expect(src).toContain("DESK_MAX_ROWS");
    // useTr 는 한 번만, 목록 제목·요약 상한 안에서만 돈다
    expect(src.match(/const tr = useTr\(/g)?.length).toBe(1);
  });
});

describe("속보 창 · 첫 화면", () => {
  it("속보 카드 목록을 그린다 — 60건이면 앞쪽 일부만 먼저 그리고 나머지는 이어 그린다", () => {
    const html = render(60);
    const cards = count(html, 'data-flash-card="true"');
    expect(cards).toBeGreaterThan(0);
    expect(cards).toBeLessThan(60);
    expect(html).toContain("data-desk-more");
    expect(html).toContain("more coming in");
    expect(html).toContain("Strait of Hormuz closed after tanker seizure 0");
  });

  it("시그널 보드·1차 원문은 우측에서 빠지고 속보 카테고리 칩만 남는다", () => {
    const html = render(60);
    expect(html).not.toContain("data-flash-signal-board");
    expect(html).not.toContain("PRIMARY RECORD");
    expect(html).not.toContain("data-flash-inbox-primary-feed");
    expect(html).toContain("data-desk-signal-tabs");
    for (const id of ["all", "macro", "energy", "trade", "security"]) {
      expect(html).toContain(`data-desk-cat-tab="${id}"`);
    }
    // UKMTO·국방부·군사동향 칩은 하단 시그널 서랍으로 갔다
    expect(html).not.toContain('data-desk-cat-tab="ukmto"');
    expect(html).not.toContain('data-desk-cat-tab="defense"');
    expect(html).not.toContain('data-desk-cat-tab="mil"');
  });

  it("FLASHES 머리말에 건수를 적는다", () => {
    const html = render(3);
    expect(html).toContain("FLASHES");
    expect(html).toContain('data-desk-total="true">3');
  });
});
