import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BriefCardDownloadButton } from "@/components/globe/BriefCardDownloadButton";
import type { BriefCardInput } from "@/lib/briefCardCanvas";

const input: Omit<BriefCardInput, "includeWatermark"> = {
  title: "호르무즈 해협 유조선 통항 봉쇄",
  region: "호르무즈 해협",
  lat: 26.58,
  lng: 56.25,
  observedAt: Date.parse("2026-12-26T11:38:00Z"),
  axes: ["항공·해상", "GPS"],
  observations: [{ label: "급유기", value: "12대" }],
  sources: ["UKMTO"],
  lang: "ko",
};

function render(props: Partial<Parameters<typeof BriefCardDownloadButton>[0]> = {}): string {
  return renderToStaticMarkup(createElement(BriefCardDownloadButton, { input, ...props }));
}

describe("BriefCardDownloadButton — 1클릭 16:9 브리프 카드 PNG 버튼", () => {
  it("SSR 첫 그림은 FREE 기본값 — 워터마크 포함 버튼이 선다", () => {
    const html = render();
    expect(html).toContain("data-brief-card-download");
    expect(html).toContain('data-brief-card-watermark="on"');
    expect(html).toContain("data-brief-card-download-button");
    expect(html).toContain("16:9 브리프 PNG ↓");
    expect(html).toContain("워터마크 포함");
    expect(html).toContain('data-brief-card-status="idle"');
    // 아직 아무것도 저장하지 않았다 — 결과 문구가 없다
    expect(html).not.toContain("data-brief-card-message");
  });

  it("includeWatermark=false(Pro 미리보기)면 워터마크 없음으로 선다", () => {
    const html = render({ includeWatermark: false });
    expect(html).toContain('data-brief-card-watermark="off"');
    expect(html).toContain("워터마크 없음");
    expect(html).not.toContain("워터마크 포함");
  });

  it("영어 화면은 한글 없이 영어 라벨만 그린다", () => {
    const html = render({ lang: "en", input: { ...input, lang: "en" } });
    expect(html).toContain("16:9 brief PNG ↓");
    expect(html).toContain("with watermark");
    expect(html).not.toMatch(/[가-힣]/);

    const noWm = render({ lang: "en", includeWatermark: false, input: { ...input, lang: "en" } });
    expect(noWm).toContain("no watermark");
    expect(noWm).not.toMatch(/[가-힣]/);
  });

  it("클릭하면 페이로드를 조립해 PNG 로 저장한다 — 외부 호출·이미지 서버 코드가 없다", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("./BriefCardDownloadButton.tsx", import.meta.url), "utf8");
    expect(src).toContain("buildBriefCardPayload");
    expect(src).toContain("downloadBriefCardPng");
    expect(src).toContain("includeWatermark: watermark");
    expect(src).not.toMatch(/fetch\s*\(/);
    expect(src).not.toMatch(/https?:\/\//);
    // 실패 문구는 실제 결과를 그대로 보여 준다
    expect(src).toContain("result.ok");
    expect(src).toContain("setMessage(result.error)");
  });
});
