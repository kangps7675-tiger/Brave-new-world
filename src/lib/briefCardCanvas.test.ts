import { describe, expect, it } from "vitest";
import {
  BRIEF_CARD_BASELINE_PENDING,
  BRIEF_CARD_HEIGHT,
  BRIEF_CARD_UNCONFIRMED,
  BRIEF_CARD_WATERMARK,
  BRIEF_CARD_WIDTH,
  baselineObservation,
  briefCardFileName,
  briefCardInputFromConvergence,
  briefCardVisibleText,
  buildBriefCardPayload,
  downloadBriefCardPng,
  findInvestmentAdviceTerms,
  formatBriefCardCoords,
  formatBriefCardKst,
  formatBriefCardUtc,
  hasInvestmentAdvice,
  renderBriefCardPng,
  stripInvestmentAdvice,
  tankerObservation,
  type BriefCardInput,
} from "./briefCardCanvas";

const AT = Date.parse("2026-12-26T11:38:00Z");

/** Canvas 2D 를 흉내 내는 가짜 — 그려진 글자와 호출만 기록한다 */
function makeMockCanvas() {
  const texts: string[] = [];
  const calls: { method: string; args: unknown[] }[] = [];
  const ctx: Record<string, unknown> = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    globalAlpha: 1,
    save() {},
    restore() {},
    scale(...args: unknown[]) {
      calls.push({ method: "scale", args });
    },
    fillRect() {},
    strokeRect() {},
    clearRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    rect() {},
    stroke() {},
    fill() {},
    setLineDash() {},
    clip() {},
    fillText(text: string, ...args: unknown[]) {
      texts.push(String(text));
      calls.push({ method: "fillText", args: [text, ...args] });
    },
    measureText(text: string) {
      return { width: String(text).length * 8 };
    },
  };
  const raw = {
    width: 0,
    height: 0,
    getContext(kind: string) {
      return kind === "2d" ? ctx : null;
    },
    toBlob(cb: (blob: Blob | null) => void, type?: string) {
      cb(new Blob(["png"], { type: type ?? "image/png" }));
    },
  };
  return {
    canvas: raw as unknown as HTMLCanvasElement,
    raw,
    ctx: ctx as unknown as CanvasRenderingContext2D,
    texts,
    calls,
  };
}

function sampleInput(overrides: Partial<BriefCardInput> = {}): BriefCardInput {
  return {
    title: "호르무즈 해협 유조선 통항 봉쇄",
    region: "호르무즈 해협",
    lat: 26.58,
    lng: 56.25,
    observedAt: AT,
    axes: ["항공·해상", "GPS", "탄착군"],
    observations: [
      tankerObservation(12),
      baselineObservation(null),
      { label: "GPS 교란", value: "관측 3건" },
    ],
    weatherWindow: { label: "기상 창", detail: "12/27 06:00–12:00 KST · 시정 5km" },
    sources: ["UKMTO", "Reuters"],
    includeWatermark: true,
    lang: "ko",
    ...overrides,
  };
}

describe("브리프 카드 페이로드 조립 — 있는 값만 싣고 빈 칸은 미확인", () => {
  it("제목·지역·좌표·UTC/KST·수렴 축·관측·기상 창·출처를 그대로 싣는다", () => {
    const p = buildBriefCardPayload(sampleInput());
    expect(p.title).toBe("호르무즈 해협 유조선 통항 봉쇄");
    expect(p.region).toBe("호르무즈 해협");
    expect(p.lat).toBe(26.58);
    expect(p.lng).toBe(56.25);
    expect(p.observedAt).toBe(AT);
    expect(p.observedUtc).toBe("2026-12-26 11:38 UTC");
    expect(p.observedKst).toBe("2026-12-26 20:38 KST");
    expect(p.axes).toEqual(["항공·해상", "GPS", "탄착군"]);
    expect(p.observations).toEqual([
      { label: "급유기", value: "12대" },
      { label: "평소 대비", value: BRIEF_CARD_BASELINE_PENDING },
      { label: "GPS 교란", value: "관측 3건" },
    ]);
    expect(p.weatherWindow).toEqual({ label: "기상 창", detail: "12/27 06:00–12:00 KST · 시정 5km" });
    expect(p.sources).toEqual(["UKMTO", "Reuters"]);
    expect(p.includeWatermark).toBe(true);
    expect(p.filename).toBe("ccg-brief-20261226-1138.png");
    expect(p.caveat).toContain("투자 권유 아님");
  });

  it("값이 없으면 미확인·기준선 수집 중으로 적고 지어내지 않는다", () => {
    const p = buildBriefCardPayload({}, AT);
    expect(p.title).toBe("제목 미확인");
    expect(p.region).toBe("지역 미확인");
    expect(p.lat).toBeNull();
    expect(p.lng).toBeNull();
    expect(p.observedAt).toBeNull();
    expect(p.observedUtc).toBe("시각 미확인");
    expect(p.observedKst).toBe("시각 미확인");
    expect(p.axes).toEqual([]);
    expect(p.observations).toEqual([]);
    expect(p.weatherWindow).toBeNull();
    expect(p.sources).toEqual(["출처 미확인"]);
    expect(p.filename).toBe("ccg-brief-20261226-1138.png");
    expect(p.includeWatermark).toBe(true);
  });

  it("급유기 대수·평시 대비 배수 — 없으면 미확인·기준선 수집 중", () => {
    expect(tankerObservation(4)).toEqual({ label: "급유기", value: "4대", missing: BRIEF_CARD_UNCONFIRMED });
    expect(tankerObservation(null)).toEqual({ label: "급유기", value: null, missing: BRIEF_CARD_UNCONFIRMED });
    expect(baselineObservation(2.4)).toEqual({ label: "평소 대비", value: "2.4x", missing: BRIEF_CARD_BASELINE_PENDING });
    expect(baselineObservation(undefined)).toEqual({
      label: "평소 대비",
      value: null,
      missing: BRIEF_CARD_BASELINE_PENDING,
    });

    const p = buildBriefCardPayload(
      { observations: [tankerObservation(null), baselineObservation(3)] },
      AT,
    );
    expect(p.observations).toEqual([
      { label: "급유기", value: "미확인" },
      { label: "평소 대비", value: "3x" },
    ]);
  });

  it("기상 창이 비면 통째로 뺀다 — 빈 칸을 만들지 않는다", () => {
    expect(buildBriefCardPayload({ weatherWindow: { label: "기상 창", detail: "  " } }, AT).weatherWindow).toBeNull();
    expect(buildBriefCardPayload({ weatherWindow: null }, AT).weatherWindow).toBeNull();
    expect(buildBriefCardPayload({ weatherWindow: { detail: "시정 5km" } }, AT).weatherWindow).toEqual({
      label: "기상 창",
      detail: "시정 5km",
    });
  });

  it("좌표가 범위를 벗어나거나 숫자가 아니면 null 로 두고 좌표 미확인", () => {
    const p = buildBriefCardPayload({ lat: 120, lng: 56 }, AT);
    expect(p.lat).toBeNull();
    expect(p.lng).toBe(56);
    expect(buildBriefCardPayload({ lat: Number.NaN, lng: Number.POSITIVE_INFINITY }, AT).lat).toBeNull();
    expect(formatBriefCardCoords(null, null)).toBe("좌표 미확인");
    expect(formatBriefCardCoords(26.58, 56.25)).toBe("26.58°N 56.25°E");
    expect(formatBriefCardCoords(-34.36, 18.47)).toBe("34.36°S 18.47°E");
    expect(formatBriefCardCoords(-12.5, -77.1)).toBe("12.50°S 77.10°W");
    expect(formatBriefCardCoords(null, null, "en")).toBe("Coordinates unconfirmed");
  });

  it("includeWatermark 기본값은 true(FREE) — false 만 워터마크를 뺀다", () => {
    expect(buildBriefCardPayload({ title: "x" }, AT).includeWatermark).toBe(true);
    expect(buildBriefCardPayload({ title: "x", includeWatermark: false }, AT).includeWatermark).toBe(false);
  });

  it("시각 표기는 UTC+9 고정 — 서버 시간대와 무관하게 같은 글자", () => {
    expect(formatBriefCardUtc(AT)).toBe("2026-12-26 11:38 UTC");
    expect(formatBriefCardKst(AT)).toBe("2026-12-26 20:38 KST");
    expect(formatBriefCardUtc(AT, "en")).toBe("2026-12-26 11:38 UTC");
    expect(formatBriefCardUtc(null)).toBe("시각 미확인");
    expect(formatBriefCardUtc(null, "en")).toBe("Time unconfirmed");
    expect(briefCardFileName(AT)).toBe("ccg-brief-20261226-1138.png");
  });
});

describe("투자 권유 문구 필터 — 매수·매도·목표주가가 카드에 들어오지 않는다", () => {
  it("금지어를 찾아낸다", () => {
    expect(findInvestmentAdviceTerms("지금 매수 추천, 목표주가 상향")).toEqual(
      expect.arrayContaining(["매수", "목표주가"]),
    );
    expect(hasInvestmentAdvice("Strong Buy rating issued")).toBe(true);
    expect(hasInvestmentAdvice("sell side target price")).toBe(true);
    expect(hasInvestmentAdvice("브렌트유 선물 가격과 운임 지수")).toBe(false);
    expect(hasInvestmentAdvice("투자 권유가 아닙니다")).toBe(false);
  });

  it("stripInvestmentAdvice 는 금지어만 지운다", () => {
    expect(stripInvestmentAdvice("A사 매수 추천")).not.toMatch(/매수/);
    expect(stripInvestmentAdvice("Buy now")).not.toMatch(/\bbuy\b/i);
    expect(stripInvestmentAdvice("UKMTO 경보")).toBe("UKMTO 경보");
  });

  it("금지어가 들어온 입력도 카드 글자에는 남지 않는다", () => {
    const p = buildBriefCardPayload(
      {
        title: "A사 매수 추천 — 목표주가 상향",
        observations: [{ label: "의견", value: "매도 의견" }],
        detail: "애널리스트가 매수를 권했다",
        sources: ["Strong Buy report"],
        lang: "ko",
      },
      AT,
    );
    const text = briefCardVisibleText(p);
    expect(findInvestmentAdviceTerms(text)).toEqual([]);
    expect(text).not.toMatch(/매수|매도|목표주가/);
    expect(text).not.toMatch(/\b(buy|sell|target price)\b/i);
  });

  it("평범한 카드의 모든 글자에는 금지어가 없다", () => {
    const text = briefCardVisibleText(buildBriefCardPayload(sampleInput()));
    expect(findInvestmentAdviceTerms(text)).toEqual([]);
    expect(text).not.toMatch(/매수|매도|목표주가|추천주|유망주|수혜주/);
  });
});

describe("Canvas 렌더 — 1280×720 벡터, 워터마크는 FREE 만", () => {
  it("기본 1280×720 PNG Blob 을 돌려주고 카드 값을 그린다", async () => {
    const payload = buildBriefCardPayload(sampleInput());
    const mock = makeMockCanvas();
    const blob = await renderBriefCardPng(payload, BRIEF_CARD_WIDTH, BRIEF_CARD_HEIGHT, {
      createCanvas: () => mock.canvas,
    });
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe("image/png");
    expect(mock.raw.width).toBe(1280);
    expect(mock.raw.height).toBe(720);
    expect(mock.calls.find((c) => c.method === "scale")?.args).toEqual([1, 1]);

    const drawn = mock.texts.join("\n");
    expect(drawn).toContain(payload.title);
    expect(drawn).toContain("호르무즈 해협");
    expect(drawn).toContain("항공·해상");
    expect(drawn).toContain("12대");
    expect(drawn).toContain(BRIEF_CARD_BASELINE_PENDING);
    expect(drawn).toContain("26.58°N 56.25°E");
    expect(drawn).toContain("2026-12-26 11:38 UTC");
    expect(drawn).toContain("2026-12-26 20:38 KST");
    expect(drawn).toContain("UKMTO · Reuters");
    expect(drawn).toContain(BRIEF_CARD_WATERMARK);
    expect(drawn).toContain("관측 사실만 표시");
    expect(findInvestmentAdviceTerms(drawn)).toEqual([]);
  });

  it("PRO(워터마크 없음)는 CROSSCHECKGLOBE.COM 을 그리지 않고, 크기를 바꾸면 scale 로 맞춘다", async () => {
    const payload = buildBriefCardPayload(sampleInput({ includeWatermark: false }));
    const mock = makeMockCanvas();
    await renderBriefCardPng(payload, 640, 360, { createCanvas: () => mock.canvas });
    expect(mock.texts).not.toContain(BRIEF_CARD_WATERMARK);
    expect(mock.calls.find((c) => c.method === "scale")?.args).toEqual([0.5, 0.5]);
    expect(mock.raw.width).toBe(640);
    expect(mock.raw.height).toBe(360);
  });

  it("기상 창이 없으면 그리지 않고, 좌표가 없으면 좌표 미확인을 그린다", async () => {
    const payload = buildBriefCardPayload(
      { title: "지명 미상 속보", observations: [{ label: "관측", value: "1건" }], sources: ["UKMTO"] },
      AT,
    );
    const mock = makeMockCanvas();
    await renderBriefCardPng(payload, 1280, 720, { createCanvas: () => mock.canvas });
    const drawn = mock.texts.join("\n");
    expect(drawn).not.toContain("기상 창");
    expect(drawn).toContain("좌표 미확인");
    expect(drawn).toContain("지명 미상 속보");
    expect(drawn).not.toMatch(/°[NSEW]/);
  });

  it("영어 카드는 한글이 한 글자도 없다", async () => {
    const payload = buildBriefCardPayload(
      {
        lang: "en",
        title: "Hormuz tanker transit halted",
        region: "Strait of Hormuz",
        lat: 26.58,
        lng: 56.25,
        observedAt: AT,
        axes: ["Air·sea", "GPS"],
        observations: [{ label: "Tankers", value: "12" }],
        sources: ["UKMTO"],
        detail: "Observed axes only",
      },
      AT,
    );
    const mock = makeMockCanvas();
    await renderBriefCardPng(payload, 1280, 720, { createCanvas: () => mock.canvas });
    const drawn = mock.texts.join("\n");
    expect(drawn).not.toMatch(/[가-힣]/);
    expect(drawn).toContain(BRIEF_CARD_WATERMARK);
    expect(drawn).toContain("Not investment advice");
    expect(findInvestmentAdviceTerms(drawn)).toEqual([]);
  });

  it("수렴 경보 → 브리프 카드 입력: 축 이름·독립 축 수·등급만 싣는다", () => {
    const input = briefCardInputFromConvergence({
      convergence: {
        flashpointId: "fp-taiwan-strait",
        flashpointNameKo: "대만해협",
        flashpointNameEn: "Taiwan Strait",
        tier: "critical",
        axisCount: 4,
        axisLabelsKo: ["항공·해상", "GPS", "탄착군", "공식발표"],
        axisLabelsEn: ["Air·sea", "GPS", "Strike", "Official"],
        titleKo: "[대만해협 · 수렴 경보] 4개 독립 축 동시 이상 (항공·해상 · GPS · 탄착군 · 공식발표)",
        titleEn: "[Taiwan Strait · Convergence alert] 4 independent axes active (Air·sea · GPS · Strike · Official)",
        factKo: "항공·해상 — 군용기 3대 · GPS — 교란 1건",
        factEn: "Air·sea — 3 military aircraft · GPS — 1 jamming report",
      },
      lat: 24.32,
      lng: 120.85,
      observedAt: AT,
      source: "CrossCheckGlobe 수렴 레이더",
      lang: "ko",
    });
    const payload = buildBriefCardPayload({ ...input, includeWatermark: true }, AT);
    expect(payload.axes).toEqual(["항공·해상", "GPS", "탄착군", "공식발표"]);
    expect(payload.observations).toEqual([
      { label: "독립 축", value: "4개" },
      { label: "경보 등급", value: "고강도" },
    ]);
    expect(payload.detail).toContain("군용기 3대");
    expect(payload.filename).toBe("ccg-brief-20261226-1138.png");
    expect(findInvestmentAdviceTerms(briefCardVisibleText(payload))).toEqual([]);
  });
});

describe("PNG 저장 — 실패하면 지어낸 성공 대신 실제 원인을 돌려준다", () => {
  it("브라우저가 아닌 환경(document 없음)에서는 실패 결과를 돌려준다", async () => {
    const payload = buildBriefCardPayload(sampleInput(), AT);
    const mock = makeMockCanvas();
    const result = await downloadBriefCardPng(payload, { deps: { createCanvas: () => mock.canvas } });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("저장하지 못했습니다");
      expect(result.error).toContain("파일 저장을 지원하지 않습니다");
    }
  });

  it("Canvas 자체를 열 수 없으면 그 원인을 그대로 적는다", async () => {
    const payload = buildBriefCardPayload(sampleInput(), AT);
    const result = await downloadBriefCardPng(payload);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("브라우저에서만");
  });

  it("크기가 0 이하면 렌더를 거부한다", async () => {
    const payload = buildBriefCardPayload(sampleInput(), AT);
    const mock = makeMockCanvas();
    await expect(
      renderBriefCardPng(payload, 0, 720, { createCanvas: () => mock.canvas }),
    ).rejects.toThrow("크기가 올바르지 않습니다");
  });
});

describe("외부 호출 0건 — 소스에 네트워크·이미지 타일 코드가 없다", () => {
  it("briefCardCanvas.ts 는 fetch·Image·drawImage 를 쓰지 않는다", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("./briefCardCanvas.ts", import.meta.url), "utf8");
    expect(src).not.toMatch(/fetch\s*\(/);
    expect(src).not.toMatch(/new\s+Image\s*\(/);
    expect(src).not.toMatch(/drawImage\s*\(/);
    expect(src).not.toMatch(/https?:\/\//);
    expect(src).toContain("canvas.toBlob");
    expect(src).toContain("CROSSCHECKGLOBE.COM");
  });
});
