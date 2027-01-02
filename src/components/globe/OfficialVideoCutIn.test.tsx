import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OFFICIAL_PUBLIC_DOMAIN_VIDEOS } from "@/data/officialPublicDomainVideos";
import { OfficialVideoBadge, OfficialVideoCutIn } from "@/components/globe/OfficialVideoCutIn";
import {
  OFFICIAL_VIDEO_BADGE,
  OFFICIAL_VIDEO_LOCATION_WITHHELD,
  OFFICIAL_VIDEO_PUBLIC_DOMAIN_LABEL,
} from "@/lib/officialVideo/officialVideo";

const VIDEO = OFFICIAL_PUBLIC_DOMAIN_VIDEOS[0]!;

function renderCutIn(props: Partial<Parameters<typeof OfficialVideoCutIn>[0]> = {}) {
  return renderToStaticMarkup(createElement(OfficialVideoCutIn, { en: false, video: VIDEO, ...props }));
}

describe("OfficialVideoBadge — 「공식 영상 · PUBLIC DOMAIN」 칩", () => {
  it("검사 통과한 공식 영상만 배지를 그린다", () => {
    const out = renderToStaticMarkup(createElement(OfficialVideoBadge, { en: false, video: VIDEO }));
    expect(out).toContain("data-official-video-badge");
    expect(out).toContain(OFFICIAL_VIDEO_BADGE.ko);
    expect(out).toContain("PUBLIC DOMAIN");
    expect(out).toContain(`data-official-video-id="${VIDEO.dvidsId}"`);
  });

  it("영상이 없거나 검사를 못 넘으면 아무것도 그리지 않는다", () => {
    expect(renderToStaticMarkup(createElement(OfficialVideoBadge, { en: false, video: null }))).toBe("");
    expect(
      renderToStaticMarkup(
        createElement(OfficialVideoBadge, { en: false, video: { ...VIDEO, videoUrl: "https://evil.example/x.mp4" } }),
      ),
    ).toBe("");
  });

  it("영어 화면은 영어 배지", () => {
    const out = renderToStaticMarkup(createElement(OfficialVideoBadge, { en: true, video: VIDEO }));
    expect(out).toContain(OFFICIAL_VIDEO_BADGE.en);
  });
});

describe("OfficialVideoCutIn — 무음 기본 컷인 플레이어", () => {
  it("DVIDS MP4 를 muted·controls·playsInline 플레이어로 크게 띄운다", () => {
    const out = renderCutIn({ size: "prominent" });
    expect(out).toContain("data-official-video-cut-in");
    expect(out).toContain('data-official-video-size="prominent"');
    expect(out).toContain("data-official-video-player");
    expect(out).toContain(`src="${VIDEO.videoUrl}"`);
    expect(out).toContain(`poster="${VIDEO.posterUrl}"`);
    expect(out).toContain("controls");
    expect(out).toContain("playsinline");
    expect(out).toMatch(/<video[^>]*muted/);
    expect(out).toContain('preload="metadata"');
  });

  it("PUBLIC DOMAIN · 공식 공개 표기와 VIRIN·날짜·출처를 단다", () => {
    const out = renderCutIn();
    expect(out).toContain(OFFICIAL_VIDEO_PUBLIC_DOMAIN_LABEL);
    expect(out).toContain("VIRIN 270101-D-D0477-1002");
    expect(out).toContain("2027.01.01");
    expect(out).toContain("U.S. Central Command");
    expect(out).toContain(`href="${VIDEO.sourceUrl}"`);
    expect(out).toContain('rel="noopener noreferrer"');
  });

  it("위치를 밝히지 않은 공개 문안이면 「위치 미공개」를 단다", () => {
    const out = renderCutIn();
    expect(out).toContain('data-official-video-location="withheld"');
    expect(out).toContain(OFFICIAL_VIDEO_LOCATION_WITHHELD.ko);
  });

  it("영상이 없거나 검사를 못 넘으면 빈 상자 없이 아무것도 그리지 않는다", () => {
    expect(renderCutIn({ video: null })).toBe("");
    expect(renderCutIn({ video: { ...VIDEO, virin: "bad" } })).toBe("");
    expect(renderCutIn({ video: { ...VIDEO, license: "cc-by" } as unknown as typeof VIDEO })).toBe("");
  });

  it("영어 화면 문구", () => {
    const out = renderCutIn({ en: true, size: "prominent" });
    expect(out).toContain(OFFICIAL_VIDEO_LOCATION_WITHHELD.en);
    expect(out).toContain("DVIDS official page ↗");
  });
});
