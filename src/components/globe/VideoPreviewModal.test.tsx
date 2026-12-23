import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { VideoCountBadge, VideoPreviewModal, VideoThumb } from "./VideoPreviewModal";
import { INTEL_VIDEO_LABEL, findIntelVideo } from "@/data/intelVideos";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");
const noop = () => {};

describe("VideoPreviewModal — 상황실・첩보전 영상 재생 창", () => {
  it("퍼블릭 도메인 클립은 <video controls preload=none>으로만 연다 (자동재생 없음)", () => {
    const clip = findIntelVideo("clip-ir-hormuz-niovi")!;
    const html = renderToStaticMarkup(createElement(VideoPreviewModal, { video: clip, en: false, onClose: noop }));

    expect(html).toContain("data-video-preview-backdrop");
    expect(html).toContain('data-video-id="clip-ir-hormuz-niovi"');
    expect(html).toContain('data-video-kind="clip"');
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('z-[900]');
    expect(html).toContain("data-video-close");

    expect(html).toContain("data-video-element");
    expect(html).toContain("<video");
    expect(html).toContain("controls");
    expect(html).toContain('preload="none"');
    expect(html).toContain("playsinline");
    expect(html).not.toContain("autoplay");
    expect(html).not.toContain("<iframe");
    expect(html).toContain(clip.videoUrl!);
    expect(html).toContain(clip.posterUrl);

    // 출처・라이선스・원문 링크를 창 안에 적는다
    expect(html).toContain("Public domain");
    expect(html).toContain("NAVCENT Public Affairs");
    expect(html).toContain("퍼블릭 도메인 · CC 클립");
    expect(html).toContain("원본 파일 문서 열기");
    expect(html).toContain('href="https://commons.wikimedia.org/wiki/File:Oil_tanker_Niovi_seized');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain("서버에 다시 올리지 않습니다");
  });

  it("공식 기관 YouTube는 클릭 전 임베드를 불러오지 않고 포스터·재생 버튼·원본 링크만 둔다", () => {
    const yt = findIntelVideo("yt-iaea-safeguards-inspection")!;
    const html = renderToStaticMarkup(createElement(VideoPreviewModal, { video: yt, en: false, onClose: noop }));

    expect(html).toContain('data-video-kind="youtube"');
    expect(html).toContain("공식 기관 YouTube");
    expect(html).toContain("data-video-youtube-play");
    expect(html).toContain("YouTube에서 재생");
    expect(html).toContain("누르기 전에는 임베드를 불러오지 않습니다");
    expect(html).toContain('data-video-poster');
    expect(html).toContain("https://i.ytimg.com/vi/QoVHru46GzQ/hqdefault.jpg");
    // 클릭 전에는 iframe·youtube-nocookie 주소가 HTML에 없다
    expect(html).not.toContain("<iframe");
    expect(html).not.toContain("youtube-nocookie.com/embed");
    // 원본 링크는 항상 있다
    expect(html).toContain('href="https://www.youtube.com/watch?v=QoVHru46GzQ"');
    expect(html).toContain("YouTube에서 열기");
    expect(html).toContain("Official YouTube channel");
    expect(html).toContain("IAEAvideo");
  });

  it("영어 화면 문구", () => {
    const clip = findIntelVideo("clip-cn-taiwan-transit")!;
    const html = renderToStaticMarkup(createElement(VideoPreviewModal, { video: clip, en: true, onClose: noop }));
    expect(html).toContain("Public domain / CC clip");
    expect(html).toContain("Close video (Esc)");
    expect(html).toContain("Source file page");
    expect(html).toContain("Streamed from the source archive");
  });

  it("video 가 null 이면 아무것도 그리지 않는다", () => {
    expect(renderToStaticMarkup(createElement(VideoPreviewModal, { video: null, en: false, onClose: noop }))).toBe("");
  });
});

describe("VideoThumb・VideoCountBadge", () => {
  it("VideoThumb 은 썸네일·제목·라이선스를 그리고 onPlay 가 있으면 단추가 된다", () => {
    const v = findIntelVideo("clip-ir-natanz-mop")!;
    const button = renderToStaticMarkup(createElement(VideoThumb, { video: v, en: false, onPlay: noop }));
    expect(button).toContain("data-video-card=\"clip-ir-natanz-mop\"");
    expect(button).toContain("<button");
    expect(button).toContain(v.posterUrl);
    expect(button).toContain("Public domain");
    expect(button).toContain("클립");

    const link = renderToStaticMarkup(createElement(VideoThumb, { video: v, en: false }));
    expect(link).toContain("<a");
    expect(link).toContain(v.sourceUrl);
    expect(link).toContain('rel="noopener noreferrer"');
  });

  it("VideoCountBadge 는 0이면 없고 1 이상이면 영상 라벨과 수를 그린다", () => {
    expect(renderToStaticMarkup(createElement(VideoCountBadge, { count: 0, en: false }))).toBe("");
    const html = renderToStaticMarkup(createElement(VideoCountBadge, { count: 3, en: false }));
    expect(html).toContain("data-video-badge");
    expect(html).toContain(`${INTEL_VIDEO_LABEL.ko} 3`);
    expect(INTEL_VIDEO_LABEL.ko).toBe("\u{1F3AC} 영상");
  });

  it("창 소스: useDialog・portal・alert 층・preload=none・youtubeEmbedUrl 을 쓴다", () => {
    const src = read("./VideoPreviewModal.tsx");
    expect(src).toContain("useDialog");
    expect(src).toContain("createPortal");
    expect(src).toContain('zc("alert")');
    expect(src).toContain('preload="none"');
    expect(src).toContain("youtubeEmbedUrl");
    expect(src).not.toContain("autoPlay");
    expect(src).not.toContain("next/image");
  });
});
