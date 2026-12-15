import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StackItemParchment } from "@/components/globe/StackItemParchment";
import type { StackItem } from "@/lib/incidentStack/build";

const base: StackItem = {
  id: "ukmto:1",
  source: "ukmto",
  at: Date.parse("2026-12-15T08:34:00Z"),
  title: "UKMTO · Strait of Hormuz",
  place: "",
  lat: 26.2,
  lng: 56.3,
  sea: null,
  detail: "An LNG tanker was struck by an unknown projectile.",
  sourceLabel: "UKMTO",
};

function html(item: StackItem, lang: "ko" | "en" = "ko") {
  return renderToStaticMarkup(
    createElement(StackItemParchment, {
      lang,
      items: [item],
      index: 0,
      onIndexChange: () => {},
      onDismiss: () => {},
      onGoToLocation: () => {},
      onOpenPolymarket: () => {},
    }),
  );
}

describe("불꽃 카드의 판정 배지", () => {
  it("판정이 있으면 배지와 뜻을 싣는다", () => {
    const out = html({ ...base, flameVerdict: "likely", flameUkmtoBacked: true });
    expect(out).toContain('data-flame-verdict="likely"');
    expect(out).toContain("유력");
    expect(out).toContain("UKMTO 공격 경보");
  });
  it("자료 없음도 그대로 보인다", () => {
    const out = html({ ...base, source: "rss", flameVerdict: "nodata" });
    expect(out).toContain('data-flame-verdict="nodata"');
    expect(out).toContain("자료 없음");
    expect(out).not.toContain("UKMTO 공격 경보가 있어");
  });
  it("판정이 없는 항목에는 배지를 달지 않는다", () => {
    expect(html(base)).not.toContain("data-flame-verdict");
  });
});
