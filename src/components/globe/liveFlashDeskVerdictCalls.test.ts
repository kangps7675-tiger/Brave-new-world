import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { StackItem } from "@/lib/incidentStack/build";

const calls = vi.hoisted(() => ({ count: 0 }));

vi.mock("@/lib/news/flashVerdictFor", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/news/flashVerdictFor")>();
  return {
    ...actual,
    flashVerdictFor: (...args: Parameters<typeof actual.flashVerdictFor>) => {
      calls.count += 1;
      return actual.flashVerdictFor(...args);
    },
  };
});

import { LiveFlashDesk } from "@/components/globe/LiveFlashDesk";
import type { NewsStreamItem } from "@/lib/news/types";

const now = Date.parse("2026-12-18T00:00:00Z");
const base = { source: "rss" as const, place: "우크라이나", lat: 50.4, lng: 30.5, sea: null };

const items: StackItem[] = Array.from({ length: 6 }, (_, i) => ({
  ...base,
  id: `item-${i}`,
  at: now - i * 60_000,
  title: `Strait of Hormuz closed after tanker seizure ${i}`,
  detail: `Strait of Hormuz closed after tanker seizure ${i}`,
}));

const newsPool: NewsStreamItem[] = [
  {
    id: "n1",
    title: "Strait of Hormuz closed after tanker seizure 0",
    link: "https://example.com/1",
    source: "Reuters",
    pubDate: new Date(now - 30_000).toISOString(),
    theater: "russia-ukraine",
    trustTier: 1,
  } as NewsStreamItem,
];

describe("LiveFlashDesk — 판정 계산은 항목당 한 번만 한다", () => {
  it("정렬용과 카드 표시용으로 두 번씩 전수 호출하지 않는다", () => {
    calls.count = 0;
    const html = renderToStaticMarkup(
      createElement(LiveFlashDesk, {
        lang: "ko",
        items,
        shipIds: new Set<string>(),
        selectedId: null,
        onSelect: () => undefined,
        onClose: () => undefined,
        onBackToInbox: () => undefined,
        onGoToLocation: () => undefined,
        newsPool,
      }),
    );
    expect(html).toContain("data-flash-card");
    // 기존에는 sorted/groups와 verdictById가 각각 전수 호출해 2×6=12회였다
    expect(calls.count).toBe(items.length);
  });
});
