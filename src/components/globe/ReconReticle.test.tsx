import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RECON_RETICLE_SIZE, ReconReticle } from "@/components/globe/ReconReticle";
import { makeReticleTarget } from "@/lib/showreel/reconReticle";

const TARGET = makeReticleTarget({
  id: "breaking:b1",
  lat: 26.6,
  lng: 56.3,
  label: "Tanker seized near Hormuz",
  source: "LiveUA",
  certainty: "unconfirmed",
  zoom: 15,
})!;

describe("ReconReticle — 열린 가운데 십자선 + 네 모서리 L 브래킷", () => {
  it("조준경 SVG·모서리 브래킷·목표 좌표·출처·등급 문구를 그린다", () => {
    const out = renderToStaticMarkup(
      createElement(ReconReticle, { en: false, target: TARGET, state: "locked" }),
    );
    expect(out).toContain("data-recon-reticle");
    expect(out).toContain('data-reticle-state="locked"');
    expect(out).toContain('data-reticle-certainty="unconfirmed"');
    expect(out).toContain('data-recon-reticle-svg');
    expect(out).toContain(`viewBox="0 0 ${RECON_RETICLE_SIZE} ${RECON_RETICLE_SIZE}"`);
    // 모서리 L 브래킷 4개
    expect(out.match(/<path d="M/g)?.length).toBe(4);
    // 목표 좌표·출처·등급
    expect(out).toContain("26.6000°N 56.3000°E");
    expect(out).toContain("Tanker seized near Hormuz");
    expect(out).toContain("LiveUA");
    expect(out).toContain("정확한 주소 미공개");
    expect(out).toContain("z 15.0");
    // 조준경은 클릭을 막지 않는다
    expect(out).toContain("pointer-events-none");
  });

  it("조준 중 상태와 추정 위치 등급은 따로 보인다", () => {
    const estimated = makeReticleTarget({
      id: "event:e1",
      lat: 49.99,
      lng: 36.23,
      label: "Clashes in Kharkiv",
      source: "GDELT/ACLED",
      certainty: "estimated",
    })!;
    const out = renderToStaticMarkup(
      createElement(ReconReticle, { en: false, target: estimated, state: "locking" }),
    );
    expect(out).toContain('data-reticle-state="locking"');
    expect(out).toContain("조준 중");
    expect(out).toContain("추정 위치");
    expect(out).not.toContain("z 15.0");
  });

  it("모션 감소·저사양이면 펄스를 멈춘다", () => {
    const calm = renderToStaticMarkup(
      createElement(ReconReticle, { en: false, target: TARGET, state: "locked", calm: true }),
    );
    expect(calm).toContain('data-reticle-pulse="off"');
    expect(calm).not.toContain("animate-pulse");
    const moving = renderToStaticMarkup(
      createElement(ReconReticle, { en: false, target: TARGET, state: "locked", calm: false }),
    );
    expect(moving).toContain('data-reticle-pulse="on"');
    expect(moving).toContain("animate-pulse");
    expect(moving).toContain("motion-reduce:animate-none");
  });

  it("CSS 변수 위치(쇼릴 오버레이)와 픽셀 위치를 모두 받는다", () => {
    const cssVar = renderToStaticMarkup(
      createElement(ReconReticle, {
        en: false,
        target: TARGET,
        state: "locked",
        position: { cssVarX: "--ret-x", cssVarY: "--ret-y" },
      }),
    );
    expect(cssVar).toContain("translate3d(var(--ret-x, 50vw), var(--ret-y, 50vh), 0)");
    const px = renderToStaticMarkup(
      createElement(ReconReticle, {
        en: false,
        target: TARGET,
        state: "locked",
        position: { x: 120.4, y: 80.6 },
      }),
    );
    expect(px).toContain("translate3d(120px, 81px, 0)");
  });

  it("영어 화면은 영어 상태·등급 문구", () => {
    const enTarget = makeReticleTarget({
      id: "x",
      lat: 10,
      lng: 20,
      label: "Target",
      source: "DVIDS",
      certainty: "exact",
    })!;
    const out = renderToStaticMarkup(createElement(ReconReticle, { en: true, target: enTarget, state: "locked" }));
    expect(out).toContain("LOCKED");
    expect(out).toContain("Coordinate stated in source text");
  });
});
