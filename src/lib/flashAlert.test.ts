import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setLandingCurtainActive } from "@/lib/landingCurtainState";
import {
  BREAKING_BANNER_MS,
  FLASH_NEWS_REASON,
  clearFlashEdge,
  dismissFlashBanner,
  FLASH_EDGE_SOFT,
  FLASH_EDGE_STRONG,
  FLASH_SCAN_COLOR,
  flashTone,
  FLASH_PULSES,
  FLASH_PULSE_MS,
  FLASH_PRIORITY,
  FLASH_SAME_KIND_GAP_MS,
  flashPulseDelays,
  flashTotalMs,
  getFlashAlertState,
  pushFlashAlert,
  resetFlashAlert,
  setFlashAlertBootHold,
  shouldFlashEdge,
  subscribeFlashAlert,
  type FlashAlert,
} from "./flashAlert";

function edgeOf(kind: FlashAlert["kind"], at: number, title = "사건"): FlashAlert {
  return {
    id: `${kind}:${at}`,
    kind,
    title,
    source: null,
    category: null,
    market: null,
    macro: null,
    marketSurge: null,
    url: null,
    officialRecord: null,
    lat: null,
    lng: null,
    at,
  };
}

describe("번쩍임 시간", () => {
  it("급등·급락·실물시장 급변은 세 번, 속보는 여섯 번 튄다", () => {
    expect(FLASH_PULSES.surge).toBe(3);
    expect(FLASH_PULSES.drop).toBe(3);
    expect(FLASH_PULSES.breaking).toBe(6);
    expect(FLASH_PULSES.market_surge).toBe(3);
  });

  it("급등·급락은 1.2~1.3초, 속보는 2.5~3초 안에 끝난다. 초당 3회를 넘지 않는 선(광과민 안전)", () => {
    for (const kind of ["surge", "drop", "market_surge"] as const) {
      expect(flashTotalMs(kind)).toBeGreaterThanOrEqual(1_100);
      expect(flashTotalMs(kind)).toBeLessThanOrEqual(1_300);
    }
    expect(flashTotalMs("breaking")).toBeGreaterThanOrEqual(2_500);
    expect(flashTotalMs("breaking")).toBeLessThanOrEqual(3_000);
    // 1초에 3회를 넘는 섬광은 광과민 발작을 일으킨다 — 펄스 간격이 333ms 아래로 내려가면 안 된다
    for (const kind of ["surge", "drop", "breaking", "market_surge"] as const) {
      expect(FLASH_PULSE_MS[kind]).toBeGreaterThanOrEqual(334);
      expect(1_000 / FLASH_PULSE_MS[kind]).toBeLessThan(3);
    }
  });

  it("펄스는 겹치지 않게 한 번의 길이만큼씩 떨어진다", () => {
    expect(flashPulseDelays("surge")).toEqual([0, FLASH_PULSE_MS.surge, FLASH_PULSE_MS.surge * 2]);
    expect(flashPulseDelays("breaking")).toEqual([
      0,
      FLASH_PULSE_MS.breaking,
      FLASH_PULSE_MS.breaking * 2,
      FLASH_PULSE_MS.breaking * 3,
      FLASH_PULSE_MS.breaking * 4,
      FLASH_PULSE_MS.breaking * 5,
    ]);
  });

  it("속보 분류마다 «무슨 속보인가»를 한국어·영어로 갖고 있다", () => {
    for (const [category, label] of Object.entries(FLASH_NEWS_REASON)) {
      expect(category.length).toBeGreaterThan(0);
      expect(label.ko.length).toBeGreaterThan(0);
      expect(label.en.length).toBeGreaterThan(0);
      expect(label.ko).toMatch(/[가-힣]/);
      expect(label.en).not.toMatch(/[가-힣]/);
    }
  });

  it("색은 종류마다 다르다 — 급등 초록, 급락 붉은색, 속보 호박빛, 실물시장 급변 보라, 1차 공시 시안", () => {
    expect(FLASH_EDGE_STRONG.surge).toBe("#22C55E");
    expect(FLASH_EDGE_STRONG.drop).toBe("#F43F5E");
    expect(FLASH_EDGE_STRONG.breaking).toBe("#F59E0B");
    expect(FLASH_EDGE_STRONG.violet).toBe("#a855f7");
    expect(FLASH_EDGE_STRONG.cyan).toBe("#22D3EE");
    expect(FLASH_EDGE_SOFT.cyan).toBe("#67E8F9");
    expect(FLASH_SCAN_COLOR.cyan).toBe("rgba(34, 211, 238, 0.34)");
    const all = Object.values(FLASH_EDGE_STRONG).concat(Object.values(FLASH_EDGE_SOFT));
    for (const color of all) expect(color).toMatch(/^#[0-9A-F]{6}$/i);
  });

  it("긴급공시·무기수출(category filing)은 시안(cyan) 톤이다", () => {
    expect(FLASH_NEWS_REASON.filing).toEqual({ ko: "긴급공시·무기수출", en: "Corporate Filings · Arms Sales" });
    expect(flashTone({ kind: "breaking", category: "filing" })).toBe("cyan");
    expect(flashTone({ kind: "breaking", category: "filing", macro: {} })).toBe("cyan");
    expect(flashTone({ kind: "breaking", category: "strike" })).toBe("breaking");
    // 실물 시장 급변은 어떤 분류보다 먼저다
    expect(flashTone({ kind: "market_surge", category: "filing" })).toBe("violet");
  });

  it("market_surge는 보라(violet) 톤이다 — 거시(macro)가 붙어도 실물 급변이 먼저다", () => {
    expect(flashTone({ kind: "market_surge" })).toBe("violet");
    expect(flashTone({ kind: "market_surge", macro: {} })).toBe("violet");
    expect(flashTone({ kind: "breaking", macro: {} })).toBe("macro");
    expect(flashTone({ kind: "surge" })).toBe("surge");
  });

  it("실물시장 급변 배너는 세기 2 — 속보를 이기고 폴리마켓과 같은 세기다", () => {
    expect(FLASH_PRIORITY.market_surge).toBe(2);
    expect(shouldFlashEdge(edgeOf("market_surge", 1_100), edgeOf("breaking", 1_000), 1_100)).toBe(true);
    expect(shouldFlashEdge(edgeOf("market_surge", 1_100), edgeOf("surge", 1_000), 1_100)).toBe(false);
  });
});

describe("무엇을 먼저 그릴까", () => {
  it("아무것도 없으면 그린다", () => {
    expect(shouldFlashEdge(edgeOf("breaking", 1_000), null, 1_000)).toBe(true);
  });

  it("같은 종류가 곧바로 또 오면 삼킨다 — 한 사건이 여러 번 울리지 않게", () => {
    const current = edgeOf("surge", 1_000);
    expect(shouldFlashEdge(edgeOf("surge", 1_500), current, 1_500)).toBe(false);
    expect(shouldFlashEdge(edgeOf("surge", 1_000 + FLASH_SAME_KIND_GAP_MS), current, 1_000 + FLASH_SAME_KIND_GAP_MS)).toBe(true);
  });

  it("폴리마켓은 속보를 이긴다 — 앞의 배너가 남아 있어도 테두리는 폴리마켓 색으로", () => {
    const current = edgeOf("breaking", 1_000);
    expect(shouldFlashEdge(edgeOf("surge", 1_100), current, 1_100)).toBe(true);
    expect(shouldFlashEdge(edgeOf("drop", 1_100), current, 1_100)).toBe(true);
  });

  it("속보는 폴리마켓 테두리가 살아 있는 동안 끼어들지 못한다", () => {
    const current = edgeOf("drop", 1_000);
    expect(shouldFlashEdge(edgeOf("breaking", 1_200), current, 1_200)).toBe(false);
  });

  it("급등과 급락은 같은 세기 — 서로를 밀어내지 않지만 앞의 것이 끝나면 바뀐다", () => {
    const current = edgeOf("surge", 1_000);
    expect(shouldFlashEdge(edgeOf("drop", 1_100), current, 1_100)).toBe(false);
    expect(shouldFlashEdge(edgeOf("drop", 2_900), current, 2_900)).toBe(true);
  });

  it("시계가 뒤로 갔으면 앞의 것을 오래된 것으로 보지 않는다", () => {
    const current = edgeOf("breaking", 5_000);
    expect(shouldFlashEdge(edgeOf("breaking", 4_000, "다른 소식"), current, 4_000)).toBe(false);
  });
});

describe("알림 세우기", () => {
  beforeEach(() => {
    resetFlashAlert();
  });

  describe("랜딩 막이 떠 있을 때", () => {
    afterEach(() => setLandingCurtainActive(false));

    it("속보도 급등락도 세우지 않고, 막이 걷힌 뒤에 쌓아 둔 것을 띄우지도 않는다", () => {
      setLandingCurtainActive(true);
      expect(pushFlashAlert({ kind: "breaking", title: "호르무즈 통항 중단" }, 1_000)).toBeNull();
      expect(pushFlashAlert({ kind: "surge", title: "마켓 급등" }, 1_000)).toBeNull();
      setLandingCurtainActive(false);
      const state = getFlashAlertState();
      expect(state.banner).toBeNull();
      expect(state.edge).toBeNull();
    });

    it("막이 걷히면 다시 세운다", () => {
      setLandingCurtainActive(true);
      setLandingCurtainActive(false);
      expect(pushFlashAlert({ kind: "breaking", title: "호르무즈 통항 중단" }, 1_000)).not.toBeNull();
    });
  });

  it("제목이 비면 아무것도 세우지 않는다", () => {
    expect(pushFlashAlert({ kind: "breaking", title: "   " }, 1_000)).toBeNull();
    expect(getFlashAlertState().edge).toBeNull();
  });

  it("속보는 테두리와 배너를 함께 세운다", () => {
    const pushed = pushFlashAlert(
      {
        kind: "breaking",
        title: "호르무즈 통항 중단",
        source: "Reuters",
        category: "strike",
        lat: 26.5,
        lng: 56.2,
      },
      1_000,
    );
    expect(pushed).not.toBeNull();
    const state = getFlashAlertState();
    expect(state.edge?.title).toBe("호르무즈 통항 중단");
    expect(state.banner?.source).toBe("Reuters");
    expect(state.banner?.category).toBe("strike");
    expect(state.banner?.lat).toBe(26.5);
    expect(state.edgeSeq).toBe(1);
    expect(state.bannerSeq).toBe(1);
  });

  it("폴리마켓은 테두리만 — 배너 자리는 건드리지 않는다", () => {
    pushFlashAlert({ kind: "breaking", title: "속보 하나" }, 1_000);
    pushFlashAlert({ kind: "surge", title: "호르무즈 봉쇄 확률" }, 3_000);
    const state = getFlashAlertState();
    expect(state.edge?.kind).toBe("surge");
    expect(state.banner?.title).toBe("속보 하나");
  });

  it("폴리마켓이 속보를 이겨도 배너는 제 시간을 채운다", () => {
    pushFlashAlert({ kind: "breaking", title: "속보 하나" }, 1_000);
    pushFlashAlert({ kind: "drop", title: "확률 급락" }, 1_100);
    expect(getFlashAlertState().banner?.title).toBe("속보 하나");
    expect(BREAKING_BANNER_MS).toBe(10_000);
  });

  it("같은 속보가 곧바로 다시 와도 배너를 두 번 세우지 않는다", () => {
    pushFlashAlert({ kind: "breaking", title: "같은 소식" }, 1_000);
    pushFlashAlert({ kind: "breaking", title: "같은 소식" }, 1_300);
    expect(getFlashAlertState().bannerSeq).toBe(1);
  });

  it("좌표가 숫자가 아니면 null로 둔다 — 지도에 엉뚱한 점을 찍지 않는다", () => {
    pushFlashAlert(
      { kind: "breaking", title: "좌표 없는 소식", lat: Number.NaN, lng: Number.POSITIVE_INFINITY },
      1_000,
    );
    expect(getFlashAlertState().banner?.lat).toBeNull();
    expect(getFlashAlertState().banner?.lng).toBeNull();
  });

  it("스파크라인은 유한한 점이 2개 이상일 때만 싣고, 모자라거나 깨지면 null로 둔다", () => {
    pushFlashAlert(
      { kind: "breaking", title: "스파크 있는 속보", sparkline: [74, 72.5, 71.8, 70.1] },
      1_000,
    );
    expect(getFlashAlertState().banner?.sparkline).toEqual([74, 72.5, 71.8, 70.1]);

    resetFlashAlert();
    pushFlashAlert({ kind: "breaking", title: "점 하나뿐인 속보", sparkline: [74] }, 1_000);
    expect(getFlashAlertState().banner?.sparkline).toBeNull();

    resetFlashAlert();
    pushFlashAlert({ kind: "breaking", title: "깨진 점 속보", sparkline: [74, Number.NaN] }, 1_000);
    expect(getFlashAlertState().banner?.sparkline).toBeNull();
  });

  it("속보에 짝이 맞은 예측 마켓을 함께 실었다 — 배너의 둘째 줄", () => {
    pushFlashAlert(
      {
        kind: "breaking",
        title: "이란 호르무즈 조건부 통항 발표",
        market: {
          question: "호르무즈 해협 봉쇄",
          probability: 0.42,
          change: 0.14,
          url: "https://polymarket.com/event/hormuz",
        },
      },
      1_000,
    );
    const market = getFlashAlertState().banner?.market;
    expect(market).toEqual({
      question: "호르무즈 해협 봉쇄",
      probability: 0.42,
      change: 0.14,
      url: "https://polymarket.com/event/hormuz",
    });
  });

  it("마켓이 없으면 시장 줄은 null — 짝을 지어내지 않는다", () => {
    pushFlashAlert({ kind: "breaking", title: "속보 하나" }, 1_000);
    expect(getFlashAlertState().banner?.market).toBeNull();
    expect(getFlashAlertState().banner?.macro).toBeNull();
  });

  it("매크로 배너 한 벌은 그대로 실리고, 일정 id가 없으면 버린다", () => {
    const row = {
      event: {
        id: "ecb-2026-12",
        kind: "ecb" as const,
        label: { ko: "ECB 금리", en: "ECB rate" },
        date: "2026-12-17",
        daysUntil: 1,
      },
      match: null,
      liveProbability: null,
    };
    pushFlashAlert(
      { kind: "breaking", title: "내일 ECB 금리 발표 · D-1", macro: { trigger: "imminent", row } },
      1_000,
    );
    const banner = getFlashAlertState().banner;
    expect(banner?.macro?.trigger).toBe("imminent");
    expect(banner?.macro?.row.event.id).toBe("ecb-2026-12");

    resetFlashAlert();
    pushFlashAlert(
      {
        kind: "breaking",
        title: "빈 매크로",
        macro: { trigger: "imminent", row: { ...row, event: { ...row.event, id: "" } } },
      },
      2_000,
    );
    expect(getFlashAlertState().banner?.macro).toBeNull();
  });

  it("확률이 0~1 밖이거나 질문이 비면 시장 줄을 버린다 — 「142%」가 배너에 서면 안 된다", () => {
    pushFlashAlert(
      { kind: "breaking", title: "속보 하나", market: { question: "봉쇄", probability: 1.42, change: null, url: null } },
      1_000,
    );
    expect(getFlashAlertState().banner?.market?.probability).toBeNull();

    resetFlashAlert();
    pushFlashAlert(
      { kind: "breaking", title: "속보 둘", market: { question: "   ", probability: 0.4, change: 0.1, url: null } },
      1_000,
    );
    expect(getFlashAlertState().banner?.market).toBeNull();
  });

  it("구독자에게 바뀐 것을 알린다", () => {
    let calls = 0;
    const off = subscribeFlashAlert(() => {
      calls += 1;
    });
    pushFlashAlert({ kind: "breaking", title: "소식" }, 1_000);
    expect(calls).toBe(1);
    off();
    pushFlashAlert({ kind: "surge", title: "급등" }, 3_000);
    expect(calls).toBe(1);
  });
});

describe("알림 내리기", () => {
  beforeEach(() => {
    resetFlashAlert();
  });

  it("배너만 내리고 테두리는 남긴다", () => {
    pushFlashAlert({ kind: "breaking", title: "소식" }, 1_000);
    dismissFlashBanner();
    const state = getFlashAlertState();
    expect(state.banner).toBeNull();
    expect(state.edge).not.toBeNull();
  });

  it("그 사이에 새 배너가 섰으면 옛 id로는 내리지 않는다", () => {
    pushFlashAlert({ kind: "breaking", title: "첫 소식" }, 1_000);
    const firstId = getFlashAlertState().banner?.id;
    pushFlashAlert({ kind: "breaking", title: "둘째 소식" }, 5_000);
    dismissFlashBanner(firstId);
    expect(getFlashAlertState().banner?.title).toBe("둘째 소식");
  });

  it("테두리도 같은 방식으로 내린다", () => {
    pushFlashAlert({ kind: "surge", title: "급등" }, 1_000);
    clearFlashEdge();
    expect(getFlashAlertState().edge).toBeNull();
    expect(getFlashAlertState().banner).toBeNull();
  });
});

describe("테두리 색 갈래 (flashTone)", () => {
  it("매크로가 붙은 알림은 종류와 상관없이 macro, 나머지는 종류 그대로다", () => {
    expect(flashTone({ kind: "breaking", macro: { trigger: "imminent" } })).toBe("macro");
    expect(flashTone({ kind: "surge", macro: { trigger: "spike" } })).toBe("macro");
    expect(flashTone({ kind: "breaking", macro: null })).toBe("breaking");
    expect(flashTone({ kind: "drop" })).toBe("drop");
  });
  it("macro 색은 파란 계열이고 지정학 속보 색과 다르다", () => {
    expect(FLASH_EDGE_STRONG.macro).not.toBe(FLASH_EDGE_STRONG.breaking);
    expect(FLASH_EDGE_SOFT.macro).not.toBe(FLASH_EDGE_SOFT.breaking);
    expect(FLASH_SCAN_COLOR.macro).toMatch(/^rgba\(69, 137, 255/);
  });
});

describe("국책·인프라 투자 금색 톤 (gold)", () => {
  beforeEach(() => {
    resetFlashAlert();
  });

  it("분류가 capex인 속보는 금색(gold)이고 호박빛 속보(breaking)와 다르다", () => {
    expect(flashTone({ kind: "breaking", category: "capex" })).toBe("gold");
    expect(flashTone({ kind: "breaking", category: "flash" })).toBe("breaking");
    expect(flashTone({ kind: "breaking" })).toBe("breaking");
    // 거시 배너가 붙으면 macro가 먼저다 — 시장 흐름이 우선
    expect(flashTone({ kind: "breaking", macro: {}, category: "capex" })).toBe("macro");
  });

  it("금색은 밝은 금(#EAB308 / #FACC15)이고 속보의 호박빛과 구별된다", () => {
    expect(FLASH_EDGE_STRONG.gold).toBe("#EAB308");
    expect(FLASH_EDGE_SOFT.gold).toBe("#FACC15");
    expect(FLASH_EDGE_STRONG.gold).not.toBe(FLASH_EDGE_STRONG.breaking);
    expect(FLASH_EDGE_SOFT.gold).not.toBe(FLASH_EDGE_SOFT.breaking);
    expect(FLASH_SCAN_COLOR.gold).toMatch(/^rgba\(234, 179, 8/);
    expect(FLASH_NEWS_REASON.capex).toEqual({ ko: "국책·인프라 투자", en: "Strategic Capex" });
  });

  it("pushFlashAlert에 capex 분류가 실리면 배너·테두리 알림이 금색이다", () => {
    const pushed = pushFlashAlert(
      {
        kind: "breaking",
        title: "Meta breaks ground on $2 billion AI data center in Louisiana",
        category: "capex",
      },
      1_000,
    );
    expect(pushed?.category).toBe("capex");
    expect(flashTone(pushed!)).toBe("gold");
    expect(getFlashAlertState().banner?.category).toBe("capex");
    expect(getFlashAlertState().edge?.category).toBe("capex");
  });
});

describe("부팅 로딩 중 Flash 보류 (2026-12-19)", () => {
  beforeEach(() => {
    resetFlashAlert();
  });
  afterEach(() => {
    setFlashAlertBootHold(false);
  });

  it("로딩 중에는 배너·테두리를 세우지 않는다", () => {
    setFlashAlertBootHold(true);
    const pushed = pushFlashAlert({ kind: "breaking", title: "로딩 중에 들어온 속보" }, 2_000);
    expect(pushed).toBeNull();
    expect(getFlashAlertState().banner).toBeNull();
    expect(getFlashAlertState().edge).toBeNull();
  });

  it("로딩이 걷히면 뒤에 들어온 속보는 그대로 Flash로 선다", () => {
    setFlashAlertBootHold(true);
    expect(pushFlashAlert({ kind: "breaking", title: "로딩 중 속보" }, 2_000)).toBeNull();
    setFlashAlertBootHold(false);
    const pushed = pushFlashAlert({ kind: "breaking", title: "로딩 뒤 새 속보" }, 3_000);
    expect(pushed).not.toBeNull();
    expect(getFlashAlertState().banner?.title).toBe("로딩 뒤 새 속보");
  });
});
