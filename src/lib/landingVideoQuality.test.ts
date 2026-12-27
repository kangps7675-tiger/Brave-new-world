import { existsSync, readFileSync, statSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  LANDING_GLOBE_VIDEO_SRC,
  LANDING_VIDEO_4K_EFFECTIVE_PX,
  LANDING_VIDEO_DEFAULT_TIER,
  LANDING_VIDEO_FALLBACK_TIER,
  LANDING_VIDEO_FHD_EFFECTIVE_PX,
  LANDING_VIDEO_QHD_EFFECTIVE_PX,
  LANDING_VIDEO_TIER_ORDER,
  LANDING_VIDEO_TRACKS,
  detectLandingVideoTier,
  initialLandingVideoTier,
  landingVideoSrcForTier,
  previousLandingVideoTier,
  readLandingVideoQualitySignals,
  selectLandingVideoTier,
  type LandingVideoQualitySignals,
  type LandingVideoTier,
} from "@/lib/landingVideoQuality";
import { LanguageGateOverlay } from "@/components/LanguageGateOverlay";

const read = (rel: string) => readFileSync(rel, "utf8");

/** 기준 신호 — 고사양 데스크톱 + FHD 화면이면 1080p가 나온다 */
function signals(overrides: Partial<LandingVideoQualitySignals> = {}): LandingVideoQualitySignals {
  return {
    hardwareConcurrency: 8,
    deviceMemory: 8,
    effectiveType: "4g",
    saveData: false,
    screenWidth: 1920,
    devicePixelRatio: 1,
    liteMode: false,
    isMobile: false,
    ...overrides,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("랜딩 영상 화질 트랙 — 720p · 1080p · 1440p · 2160p 4단", () => {
  it("4개 트랙의 경로·해상도 계약이 순서대로 맞는다", () => {
    expect(LANDING_VIDEO_TIER_ORDER).toEqual(["720p", "1080p", "1440p", "2160p"]);
    expect(LANDING_VIDEO_FALLBACK_TIER).toBe("720p");
    // 첫 렌더·SSR 기본 트랙은 데스크톱 기본 화질인 1080p (2026-12-27, 필성 지시)
    expect(LANDING_VIDEO_DEFAULT_TIER).toBe("1080p");
    expect(LANDING_VIDEO_TRACKS[LANDING_VIDEO_DEFAULT_TIER].src).toBe("/media/landing-globe-360-1080p.mp4");
    expect(LANDING_GLOBE_VIDEO_SRC).toBe("/media/landing-globe-360.mp4");
    expect(LANDING_VIDEO_TRACKS["720p"].src).toBe("/media/landing-globe-360.mp4");
    expect(LANDING_VIDEO_TRACKS["1080p"].src).toBe("/media/landing-globe-360-1080p.mp4");
    expect(LANDING_VIDEO_TRACKS["1440p"].src).toBe("/media/landing-globe-360-1440p.mp4");
    expect(LANDING_VIDEO_TRACKS["2160p"].src).toBe("/media/landing-globe-360-2160p.mp4");
    expect(LANDING_VIDEO_TRACKS["720p"]).toMatchObject({ width: 1280, height: 720 });
    expect(LANDING_VIDEO_TRACKS["1080p"]).toMatchObject({ width: 1920, height: 1080 });
    expect(LANDING_VIDEO_TRACKS["1440p"]).toMatchObject({ width: 2560, height: 1440 });
    expect(LANDING_VIDEO_TRACKS["2160p"]).toMatchObject({ width: 3840, height: 2160 });
    for (const tier of LANDING_VIDEO_TIER_ORDER) {
      expect(landingVideoSrcForTier(tier)).toBe(LANDING_VIDEO_TRACKS[tier].src);
    }
  });

  it("모바일·데이터 절약·느린 회선은 항상 720p 경량 트랙을 고른다", () => {
    expect(selectLandingVideoTier(signals({ isMobile: true, screenWidth: 1440, devicePixelRatio: 3 }))).toBe("720p");
    expect(selectLandingVideoTier(signals({ saveData: true, screenWidth: 3840 }))).toBe("720p");
    expect(selectLandingVideoTier(signals({ effectiveType: "slow-2g" }))).toBe("720p");
    expect(selectLandingVideoTier(signals({ effectiveType: "2g" }))).toBe("720p");
    expect(selectLandingVideoTier(signals({ effectiveType: "3g" }))).toBe("720p");
    expect(selectLandingVideoTier(signals({ effectiveType: " 3G " }))).toBe("720p");
  });

  it("데스크톱은 저사양·liteMode·FHD 미만 화면이어도 1080p가 바닥이다", () => {
    expect(selectLandingVideoTier(signals({ liteMode: true }))).toBe("1080p");
    expect(selectLandingVideoTier(signals({ hardwareConcurrency: 2 }))).toBe("1080p");
    expect(selectLandingVideoTier(signals({ deviceMemory: 2 }))).toBe("1080p");
    expect(selectLandingVideoTier(signals({ screenWidth: 1600, devicePixelRatio: 1 }))).toBe("1080p");
    expect(selectLandingVideoTier(signals({ screenWidth: 1280, devicePixelRatio: 1.25 }))).toBe("1080p");
    // 저사양이라도 QHD·4K 트랙은 올라가지 않는다
    expect(
      selectLandingVideoTier(signals({ hardwareConcurrency: 2, deviceMemory: 2, screenWidth: 3840, devicePixelRatio: 1 })),
    ).toBe("1080p");
  });

  it("일반 데스크톱 + FHD급 화면(width × dpr ≥ 1920)은 1080p FHD를 고른다", () => {
    expect(selectLandingVideoTier(signals({ screenWidth: 1920, devicePixelRatio: 1 }))).toBe("1080p");
    // 맥북 등 1440 CSS px × 2배 = 2880이지만 코어 4·RAM 4는 중상급 미달 → 1080p
    expect(
      selectLandingVideoTier(
        signals({ screenWidth: 1440, devicePixelRatio: 2, hardwareConcurrency: 4, deviceMemory: 4 }),
      ),
    ).toBe("1080p");
    // deviceMemory·effectiveType을 제공하지 않는 브라우저(Safari·Firefox)도 막지 않는다
    expect(
      selectLandingVideoTier(
        signals({
          screenWidth: 1920,
          devicePixelRatio: 1,
          deviceMemory: null,
          effectiveType: null,
          hardwareConcurrency: 4,
        }),
      ),
    ).toBe("1080p");
    // 코어 수를 모르는 경우에도 화면·RAM이 충분하면 1080p
    expect(
      selectLandingVideoTier(
        signals({ hardwareConcurrency: null, deviceMemory: 8, screenWidth: 1920 }),
      ),
    ).toBe("1080p");
  });

  it("QHD급(≥ 2560) + 중상급(코어 ≥ 8, RAM ≥ 8GB) + 고속 회선은 1440p QHD를 고른다", () => {
    expect(
      selectLandingVideoTier(signals({ screenWidth: 2560, devicePixelRatio: 1 })),
    ).toBe("1440p");
    expect(
      selectLandingVideoTier(signals({ screenWidth: 1280, devicePixelRatio: 2 })),
    ).toBe("1440p");
    expect(
      selectLandingVideoTier(signals({ screenWidth: 1707, devicePixelRatio: 1.5 })),
    ).toBe("1440p");
    // 2560이지만 코어·RAM이 중상급 미달이면 1080p로 내려간다
    expect(
      selectLandingVideoTier(signals({ screenWidth: 2560, hardwareConcurrency: 4, deviceMemory: 8 })),
    ).toBe("1080p");
    expect(
      selectLandingVideoTier(signals({ screenWidth: 2560, hardwareConcurrency: 8, deviceMemory: 4 })),
    ).toBe("1080p");
    // 4K 화면이어도 결함이 있으면 1440p까지는 내려올 수 있다
    expect(
      selectLandingVideoTier(signals({ screenWidth: 3840, hardwareConcurrency: 6, deviceMemory: 8 })),
    ).toBe("1080p");
    expect(
      selectLandingVideoTier(signals({ screenWidth: 3840, hardwareConcurrency: 8, deviceMemory: 4 })),
    ).toBe("1080p");
  });

  it("4K급(≥ 3400) + 고사양(코어 ≥ 8, RAM ≥ 8GB) + 고속 회선은 2160p 4K UHD를 고른다", () => {
    expect(selectLandingVideoTier(signals({ screenWidth: 3840, devicePixelRatio: 1 }))).toBe("2160p");
    expect(selectLandingVideoTier(signals({ screenWidth: 1920, devicePixelRatio: 2 }))).toBe("2160p");
    // 맥북 프로 16"급(1728 × 2 = 3456) — 4K 임계 3400 이상
    expect(selectLandingVideoTier(signals({ screenWidth: 1728, devicePixelRatio: 2 }))).toBe("2160p");
    // 2160p를 막는 저사양이어도 바닥은 1080p
    expect(
      selectLandingVideoTier(signals({ screenWidth: 3840, hardwareConcurrency: 2, deviceMemory: 8 })),
    ).toBe("1080p");
    expect(
      selectLandingVideoTier(signals({ screenWidth: 3840, hardwareConcurrency: 4, deviceMemory: 4 })),
    ).toBe("1080p");
    // 3400 경계: 3399는 1440p, 3400은 2160p
    expect(selectLandingVideoTier(signals({ screenWidth: 3399, devicePixelRatio: 1 }))).toBe("1440p");
    expect(selectLandingVideoTier(signals({ screenWidth: 3400, devicePixelRatio: 1 }))).toBe("2160p");
    expect(LANDING_VIDEO_FHD_EFFECTIVE_PX).toBe(1920);
    expect(LANDING_VIDEO_QHD_EFFECTIVE_PX).toBe(2560);
    expect(LANDING_VIDEO_4K_EFFECTIVE_PX).toBe(3400);
  });

  it("첫 렌더 초기값(initialLandingVideoTier)은 데스크톱 일반 진입에서 바로 1080p다 — 감지 전 720p를 거치지 않는다", () => {
    // 서버 렌더(SSR) — 기기를 알 수 없으므로 데스크톱 기본값 1080p
    expect(typeof window).toBe("undefined");
    expect(initialLandingVideoTier()).toBe("1080p");

    const stubBrowser = (overrides: {
      navigator?: Record<string, unknown>;
      window?: Record<string, unknown>;
    }) => {
      vi.stubGlobal("document", { documentElement: { getAttribute: () => null } });
      vi.stubGlobal(
        "navigator",
        overrides.navigator ?? {
          hardwareConcurrency: 8,
          deviceMemory: 8,
          connection: { effectiveType: "4g", saveData: false },
          userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
          userAgentData: { mobile: false },
        },
      );
      vi.stubGlobal(
        "window",
        overrides.window ?? {
          screen: { width: 1920 },
          devicePixelRatio: 1,
          innerWidth: 1280,
        },
      );
    };

    // 데스크톱 일반 진입 → 첫 렌더부터 1080p
    stubBrowser({});
    expect(initialLandingVideoTier()).toBe("1080p");

    // 고사양 데스크톱은 첫 렌더부터 1440p·2160p
    stubBrowser({ window: { screen: { width: 2560 }, devicePixelRatio: 1, innerWidth: 1280 } });
    expect(initialLandingVideoTier()).toBe("1440p");
    stubBrowser({ window: { screen: { width: 3840 }, devicePixelRatio: 1, innerWidth: 1280 } });
    expect(initialLandingVideoTier()).toBe("2160p");

    // 모바일·데이터 절약·저속 회선은 첫 렌더부터 720p
    stubBrowser({
      navigator: {
        hardwareConcurrency: 8,
        deviceMemory: 8,
        connection: { effectiveType: "4g", saveData: false },
        userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari/537.36",
        userAgentData: { mobile: true },
      },
    });
    expect(initialLandingVideoTier()).toBe("720p");

    stubBrowser({
      navigator: {
        hardwareConcurrency: 8,
        deviceMemory: 8,
        connection: { effectiveType: "4g", saveData: true },
        userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        userAgentData: { mobile: false },
      },
    });
    expect(initialLandingVideoTier()).toBe("720p");

    stubBrowser({
      navigator: {
        hardwareConcurrency: 8,
        deviceMemory: 8,
        connection: { effectiveType: "3g", saveData: false },
        userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        userAgentData: { mobile: false },
      },
    });
    expect(initialLandingVideoTier()).toBe("720p");
  });

  it("재생 오류 폴백은 한 단계씩 내려가고 720p에서 멈춘다", () => {
    const chain: Array<LandingVideoTier | null> = [];
    let current: LandingVideoTier | null = "2160p";
    while (current) {
      chain.push(current);
      current = previousLandingVideoTier(current);
    }
    expect(chain).toEqual(["2160p", "1440p", "1080p", "720p"]);
    expect(previousLandingVideoTier("2160p")).toBe("1440p");
    expect(previousLandingVideoTier("1440p")).toBe("1080p");
    expect(previousLandingVideoTier("1080p")).toBe("720p");
    expect(previousLandingVideoTier("720p")).toBeNull();
  });

  it("브라우저 신호를 읽어 자동 감지한다 — 고사양 4K는 2160p, 데이터 절약은 720p", () => {
    vi.stubGlobal("navigator", {
      hardwareConcurrency: 12,
      deviceMemory: 8,
      connection: { effectiveType: "4g", saveData: false },
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
      userAgentData: { mobile: false },
    });
    vi.stubGlobal("window", {
      screen: { width: 1920 },
      devicePixelRatio: 2,
      innerWidth: 1200,
    });
    vi.stubGlobal("document", {
      documentElement: { getAttribute: () => null },
    });
    expect(readLandingVideoQualitySignals()).toMatchObject({
      hardwareConcurrency: 12,
      deviceMemory: 8,
      effectiveType: "4g",
      saveData: false,
      screenWidth: 1920,
      devicePixelRatio: 2,
      isMobile: false,
    });
    expect(detectLandingVideoTier()).toBe("2160p");

    vi.stubGlobal("navigator", {
      hardwareConcurrency: 12,
      deviceMemory: 8,
      connection: { effectiveType: "4g", saveData: true },
      userAgent: "Mozilla/5.0",
      userAgentData: { mobile: false },
    });
    expect(detectLandingVideoTier()).toBe("720p");

    vi.stubGlobal("navigator", {
      hardwareConcurrency: 8,
      deviceMemory: 8,
      connection: { effectiveType: "3g", saveData: false },
      userAgent: "Mozilla/5.0",
      userAgentData: { mobile: false },
    });
    expect(detectLandingVideoTier()).toBe("720p");
  });
});

/* ------------------------------------------------------------------ */
/* MP4 박스 파서 — 4개 트랙의 실제 픽셀 해상도·표시 길이·용량을 검증한다  */
/* ------------------------------------------------------------------ */

type Box = { type: string; payload: number; end: number };

function mp4Boxes(view: DataView, start: number, end: number): Box[] {
  const out: Box[] = [];
  let at = start;
  while (at + 8 <= end) {
    let size = view.getUint32(at);
    const type = String.fromCharCode(
      view.getUint8(at + 4),
      view.getUint8(at + 5),
      view.getUint8(at + 6),
      view.getUint8(at + 7),
    );
    let header = 8;
    if (size === 1) {
      size = Number(view.getBigUint64(at + 8));
      header = 16;
    } else if (size === 0) {
      size = end - at;
    }
    if (size < header) break;
    out.push({ type, payload: at + header, end: at + size });
    at += size;
  }
  return out;
}

function childBox(view: DataView, box: Box, type: string): Box | undefined {
  return mp4Boxes(view, box.payload, box.end).find((b) => b.type === type);
}

function childrenBoxes(view: DataView, box: Box, type: string): Box[] {
  return mp4Boxes(view, box.payload, box.end).filter((b) => b.type === type);
}

describe("랜딩 영상 4개 트랙 파일 — 실제 해상도·15.000초 정합·25MiB 상한", () => {
  const MAX_BYTES = 25 * 1024 * 1024;

  it("720p·1080p·1440p·2160p 파일이 모두 존재하고 25MiB 상한 안에 있다", () => {
    for (const tier of LANDING_VIDEO_TIER_ORDER) {
      const rel = `public${LANDING_VIDEO_TRACKS[tier].src}`;
      expect(existsSync(rel), rel).toBe(true);
      expect(statSync(rel).size, rel).toBeLessThan(MAX_BYTES);
      expect(statSync(rel).size, rel).toBeGreaterThan(1_000_000);
    }
    // 2160p도 Cloudflare Workers 단일 파일 상한(25MiB) 아래로 여유가 있다
    const uhd = statSync(`public${LANDING_VIDEO_TRACKS["2160p"].src}`).size;
    expect(uhd).toBeLessThan(MAX_BYTES);
    expect(MAX_BYTES - uhd).toBeGreaterThan(1_000_000);
  });

  it("각 트랙의 실제 비디오 픽셀 해상도가 라벨과 일치하고 비디오·오디오 표시 길이가 모두 15.000초다", () => {
    for (const tier of LANDING_VIDEO_TIER_ORDER) {
      const track = LANDING_VIDEO_TRACKS[tier];
      const buf = readFileSync(`public${track.src}`);
      const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
      const top = mp4Boxes(view, 0, buf.length);
      const moov = top.find((b) => b.type === "moov");
      expect(moov, `${tier} moov`).toBeDefined();

      const mvhd = childBox(view, moov!, "mvhd")!;
      const movieVersion = view.getUint8(mvhd.payload);
      const movieTimescale =
        movieVersion === 1
          ? view.getUint32(mvhd.payload + 20)
          : view.getUint32(mvhd.payload + 12);

      const presentedSeconds: Record<string, number> = {};
      let videoWidth = 0;
      let videoHeight = 0;
      for (const trak of childrenBoxes(view, moov!, "trak")) {
        const mdia = childBox(view, trak, "mdia")!;
        const hdlr = childBox(view, mdia, "hdlr")!;
        const handler = String.fromCharCode(
          view.getUint8(hdlr.payload + 8),
          view.getUint8(hdlr.payload + 9),
          view.getUint8(hdlr.payload + 10),
          view.getUint8(hdlr.payload + 11),
        );
        const tkhd = childBox(view, trak, "tkhd")!;
        const tkhdVersion = view.getUint8(tkhd.payload);
        const widthOffset = tkhdVersion === 1 ? 88 : 76;
        if (handler === "vide") {
          videoWidth = Math.round(view.getUint32(tkhd.payload + widthOffset) / 65536);
          videoHeight = Math.round(view.getUint32(tkhd.payload + widthOffset + 4) / 65536);
        }
        const edts = childBox(view, trak, "edts");
        const elst = edts ? childBox(view, edts, "elst") : undefined;
        let seconds: number;
        if (elst) {
          const version = view.getUint8(elst.payload);
          const segmentDuration =
            version === 1
              ? Number(view.getBigUint64(elst.payload + 8))
              : view.getUint32(elst.payload + 8);
          seconds = segmentDuration / movieTimescale;
        } else {
          const mdhd = childBox(view, mdia, "mdhd")!;
          const version = view.getUint8(mdhd.payload);
          const timescale = view.getUint32(mdhd.payload + (version === 1 ? 20 : 12));
          const duration = view.getUint32(mdhd.payload + (version === 1 ? 24 : 16));
          seconds = duration / timescale;
        }
        presentedSeconds[handler] = seconds;
      }
      expect(videoWidth, `${tier} width`).toBe(track.width);
      expect(videoHeight, `${tier} height`).toBe(track.height);
      expect(presentedSeconds.vide, `${tier} video duration`).toBeCloseTo(15, 6);
      expect(presentedSeconds.soun, `${tier} audio duration`).toBeCloseTo(15, 6);
    }
  });

  it("LanguageGateOverlay는 첫 렌더부터 데스크톱 기본 1080p로 시작하고 감지·오류 폴백을 배선한다", () => {
    const html = renderToStaticMarkup(
      createElement(LanguageGateOverlay, { lang: "ko", onSelect: () => undefined }),
    );
    // SSR(서버 렌더·기기 미상)은 데스크톱 기본값 1080p를 내고, 클라이언트는 첫 렌더부터 감지 결과를 쓴다
    expect(html).toContain(`src="${LANDING_VIDEO_TRACKS["1080p"].src}"`);
    expect(html).toContain('data-landing-video-tier="1080p"');
    const src = read("src/components/LanguageGateOverlay.tsx");
    expect(src).toContain("useState<LandingVideoTier>(initialLandingVideoTier)");
    expect(src).toContain("detectLandingVideoTier()");
    expect(src).toContain("setVideoTier(detectLandingVideoTier())");
    expect(src).toContain("landingVideoSrcForTier(videoTier)");
    expect(src).toContain("previousLandingVideoTier(current) ?? current");
    expect(src).toContain("onError={handleVideoError}");
    expect(src).toContain("data-landing-video-tier={videoTier}");
  });
});
