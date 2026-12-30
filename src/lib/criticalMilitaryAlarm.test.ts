import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CRITICAL_ASSET_SURGE_PCT,
  CRITICAL_PREDICTION_MARKET_CHANGE,
  isCriticalMilitaryAlarmAlert,
  type CriticalMilitaryAlarmInput,
} from "./criticalMilitaryAlarm";
import {
  MILITARY_ALARM_COOLDOWN_MS,
  MILITARY_ALARM_LAST_KEY,
  canPlayMilitaryAlarmAt,
  militaryAlarmCooldownRemainingMs,
  playCriticalMilitaryAlarm,
  resetMilitaryAlarmCooldownForTests,
} from "./militaryAlarmCooldown";
import { resetMilitaryAlarmSound } from "./militaryAlarmSound";

function alertOf(over: Partial<CriticalMilitaryAlarmInput> = {}): CriticalMilitaryAlarmInput {
  return {
    kind: "breaking",
    title: "t",
    text: null,
    category: null,
    theaterConvergence: null,
    market: null,
    marketSurge: null,
    physicalAnomaly: null,
    ...over,
  };
}

const movedMarket = (change: number) => ({
  question: "Will the US strike Cuba?",
  probability: 0.6,
  change,
  url: null,
});

const surge = (changePercent: number) => ({
  symbol: "CL=F",
  changePercent,
  price: 80,
  probability: null,
  question: null,
});

const convergence = (axisCount: number, tier: "elevated" | "critical" = "critical") => ({
  flashpointId: "taiwan",
  flashpointNameKo: "대만해협",
  flashpointNameEn: "Taiwan Strait",
  tier,
  axisCount,
  axisLabelsKo: ["항적", "전자전", "보도"],
  axisLabelsEn: ["ADS-B", "EW", "Press"],
  titleKo: "[대만해협 · 수렴 경보]",
  titleEn: "[Taiwan Strait · Convergence alert]",
  factKo: "",
  factEn: "",
});

describe("초긴급 지정학 속보 판정 — isCriticalMilitaryAlarmAlert", () => {
  describe("참 — 직접 군사 타격·공습·도시 함락·핵/방사능/영공 폐쇄급", () => {
    it("미사일 공습으로 사상자가 난 직접 타격", () => {
      expect(
        isCriticalMilitaryAlarmAlert(alertOf({ title: "Russian missile strike hits Kyiv, 5 killed" })),
      ).toBe(true);
    });

    it("아바나항 정밀 타격 — 영문·국문 제목", () => {
      expect(
        isCriticalMilitaryAlarmAlert(
          alertOf({ title: "US precision strike on Havana port military facility" }),
        ),
      ).toBe(true);
      expect(isCriticalMilitaryAlarmAlert(alertOf({ title: "미군, 쿠바 아바나항 정밀 타격" }))).toBe(
        true,
      );
    });

    it("확인된 타격(strike) 분류 — 제목이 키네틱 문맥", () => {
      expect(
        isCriticalMilitaryAlarmAlert(
          alertOf({ category: "strike", title: "Drone hits refinery in southern Russia" }),
        ),
      ).toBe(true);
    });

    it("전선 도시 함락 — 기존 isCityFallText 규칙", () => {
      expect(
        isCriticalMilitaryAlarmAlert(alertOf({ title: "Pokrovsk falls to Russian forces" })),
      ).toBe(true);
      expect(isCriticalMilitaryAlarmAlert(alertOf({ title: "러시아군 포크로우스크 함락" }))).toBe(
        true,
      );
    });

    it("핵 실험·핵 경보·원전 피격·방사능 유출", () => {
      expect(isCriticalMilitaryAlarmAlert(alertOf({ title: "North Korea conducts nuclear test" }))).toBe(
        true,
      );
      expect(isCriticalMilitaryAlarmAlert(alertOf({ title: "Russia raises nuclear alert level" }))).toBe(
        true,
      );
      expect(
        isCriticalMilitaryAlarmAlert(
          alertOf({ title: "Russian drone strikes Zaporizhzhia nuclear plant" }),
        ),
      ).toBe(true);
      expect(isCriticalMilitaryAlarmAlert(alertOf({ title: "Radiation leak reported near plant" }))).toBe(
        true,
      );
    });

    it("영공 폐쇄·비행금지구역·해협 봉쇄", () => {
      expect(
        isCriticalMilitaryAlarmAlert(
          alertOf({ title: "Iraq closes its airspace after overnight strikes" }),
        ),
      ).toBe(true);
      expect(isCriticalMilitaryAlarmAlert(alertOf({ title: "이란, 영공 폐쇄" }))).toBe(true);
      expect(isCriticalMilitaryAlarmAlert(alertOf({ title: "No-fly zone declared over northern Iraq" }))).toBe(
        true,
      );
      expect(isCriticalMilitaryAlarmAlert(alertOf({ title: "Iran closes Strait of Hormuz" }))).toBe(true);
    });

    it("공식·교차확인된 탄도미사일·ICBM 발사", () => {
      expect(
        isCriticalMilitaryAlarmAlert(
          alertOf({ category: "ballistic_icbm", title: "North Korea fires ballistic missile" }),
        ),
      ).toBe(true);
    });

    it("핵실험장·핵시설 반경 천발 지진 물리 신호", () => {
      expect(
        isCriticalMilitaryAlarmAlert(
          alertOf({
            title: "원인 미확인 — 핵실험장 반경 천발 지진",
            physicalAnomaly: { kind: "nuclear-site-seismic" } as CriticalMilitaryAlarmInput["physicalAnomaly"],
          }),
        ),
      ).toBe(true);
    });
  });

  describe("참 — 복수 출처·수렴 경보와 시장 급변 동반", () => {
    it("전선 수렴 경보 — 3개 이상 독립 축(3축 elevated·4축 critical 모두)", () => {
      expect(
        isCriticalMilitaryAlarmAlert(
          alertOf({ title: "[대만해협 · 수렴 경보] 3개 독립 축 동시 이상", theaterConvergence: convergence(3, "elevated") }),
        ),
      ).toBe(true);
      expect(
        isCriticalMilitaryAlarmAlert(
          alertOf({ title: "[대만해협 · 수렴 경보] 4개 독립 축 동시 이상", theaterConvergence: convergence(4, "critical") }),
        ),
      ).toBe(true);
    });

    it("짝을 이룬 예측 마켓의 24시간 변동이 10%p 이상", () => {
      expect(
        isCriticalMilitaryAlarmAlert(
          alertOf({
            title: "US announces new sanctions on Cuba",
            market: movedMarket(-CRITICAL_PREDICTION_MARKET_CHANGE),
          }),
        ),
      ).toBe(true);
    });

    it("실물 자산 등락률이 ±2% 이상", () => {
      expect(
        isCriticalMilitaryAlarmAlert(
          alertOf({
            title: "US announces new sanctions on Cuba",
            marketSurge: surge(CRITICAL_ASSET_SURGE_PCT),
          }),
        ),
      ).toBe(true);
    });
  });

  describe("거짓 — 일반 지정학 속보는 모스만", () => {
    it("일반 외교·협상", () => {
      expect(
        isCriticalMilitaryAlarmAlert(alertOf({ title: "US and Iran hold talks on nuclear deal" })),
      ).toBe(false);
      expect(isCriticalMilitaryAlarmAlert(alertOf({ title: "미·이란 핵 협상 재개" }))).toBe(false);
    });

    it("발언·전망", () => {
      expect(
        isCriticalMilitaryAlarmAlert(
          alertOf({ title: "Zelensky says Ukraine will not cede territory" }),
        ),
      ).toBe(false);
      expect(
        isCriticalMilitaryAlarmAlert(
          alertOf({ title: "Analysts say Russia may launch a new offensive" }),
        ),
      ).toBe(false);
      expect(isCriticalMilitaryAlarmAlert(alertOf({ title: "Putin warns of long war" }))).toBe(false);
    });

    it("비난·규탄 기사", () => {
      expect(
        isCriticalMilitaryAlarmAlert(
          alertOf({ title: "Ukraine condemns Russian strike on kindergarten" }),
        ),
      ).toBe(false);
      expect(isCriticalMilitaryAlarmAlert(alertOf({ title: "러시아, 우크라이나 공습 규탄" }))).toBe(false);
    });

    it("훈련·연습", () => {
      expect(
        isCriticalMilitaryAlarmAlert(alertOf({ title: "Russia launches military drills near border" })),
      ).toBe(false);
      expect(
        isCriticalMilitaryAlarmAlert(alertOf({ title: "러시아군, 대규모 공습 훈련 실시" })),
      ).toBe(false);
      expect(
        isCriticalMilitaryAlarmAlert(alertOf({ title: "NATO holds nuclear exercise" })),
      ).toBe(false);
    });

    it("단순 교전 — 총격·충돌 보도", () => {
      expect(
        isCriticalMilitaryAlarmAlert(alertOf({ title: "Clashes on border leave two injured" })),
      ).toBe(false);
      expect(isCriticalMilitaryAlarmAlert(alertOf({ title: "국경에서 소규모 교전 발생" }))).toBe(false);
    });

    it("체포·수사 기사", () => {
      expect(
        isCriticalMilitaryAlarmAlert(
          alertOf({ title: "Ukraine arrests official over missile strike plot" }),
        ),
      ).toBe(false);
      expect(
        isCriticalMilitaryAlarmAlert(alertOf({ title: "우크라이나, 공습 모의 혐의로 공무원 체포" })),
      ).toBe(false);
    });

    it("일상 포격·소음·루머", () => {
      expect(
        isCriticalMilitaryAlarmAlert(alertOf({ title: "Routine shelling continues along the front" })),
      ).toBe(false);
      expect(
        isCriticalMilitaryAlarmAlert(alertOf({ title: "Ukrainian forces shell border village, unconfirmed report" })),
      ).toBe(false);
    });

    it("핵 위협·우려 — 예고·전망 검사가 핵 판정보다 먼저라 초긴급이 아니다", () => {
      expect(isCriticalMilitaryAlarmAlert(alertOf({ title: "North Korea's nuclear threat grows" }))).toBe(
        false,
      );
      expect(isCriticalMilitaryAlarmAlert(alertOf({ title: "이란 핵 위협 고조" }))).toBe(false);
      expect(isCriticalMilitaryAlarmAlert(alertOf({ title: "북한 핵 위협 고조" }))).toBe(false);
      expect(isCriticalMilitaryAlarmAlert(alertOf({ title: "Iran's nuclear threat is growing" }))).toBe(
        false,
      );
    });

    it("strikes/struck/targeted 맨낱말 — 무역·시세 「타격」 기사는 초긴급이 아니다", () => {
      expect(isCriticalMilitaryAlarmAlert(alertOf({ title: "China strikes back at US tariffs" }))).toBe(
        false,
      );
      expect(isCriticalMilitaryAlarmAlert(alertOf({ title: "Oil strikes new high on OPEC output cuts" }))).toBe(
        false,
      );
      expect(isCriticalMilitaryAlarmAlert(alertOf({ title: "Taiwan targeted by new US chip export curbs" }))).toBe(
        false,
      );
    });

    it("경제적 타격처럼 무력 충돌이 아닌 표현", () => {
      expect(
        isCriticalMilitaryAlarmAlert(alertOf({ title: "제재로 러시아 경제적 타격" })),
      ).toBe(false);
    });

    it("지정학 계열이지만 초긴급이 아닌 물리 신호 — GPS 재밍·전력망·BGP", () => {
      expect(
        isCriticalMilitaryAlarmAlert(
          alertOf({
            title: "원인 미확인 — 이란 GPS 재밍 급증",
            physicalAnomaly: { kind: "gps-jam" } as CriticalMilitaryAlarmInput["physicalAnomaly"],
          }),
        ),
      ).toBe(false);
      expect(
        isCriticalMilitaryAlarmAlert(alertOf({ title: "BGP 경로 급감 · 이란", category: "flash" })),
      ).toBe(false);
    });

    it("작은 시장 변동 — 문턱 아래", () => {
      expect(
        isCriticalMilitaryAlarmAlert(
          alertOf({
            title: "US and Iran hold talks",
            market: movedMarket(CRITICAL_PREDICTION_MARKET_CHANGE - 0.01),
          }),
        ),
      ).toBe(false);
      expect(
        isCriticalMilitaryAlarmAlert(
          alertOf({
            title: "US and Iran hold talks",
            marketSurge: surge(CRITICAL_ASSET_SURGE_PCT - 0.1),
          }),
        ),
      ).toBe(false);
    });

    it("수렴 축이 3개 미만이거나 지정학 속보(breaking)가 아닌 Flash", () => {
      expect(
        isCriticalMilitaryAlarmAlert(
          alertOf({ title: "[수렴] 2개 축", theaterConvergence: convergence(2) }),
        ),
      ).toBe(false);
      expect(
        isCriticalMilitaryAlarmAlert(
          alertOf({ kind: "market_surge", title: "Oil spikes", marketSurge: surge(6) }),
        ),
      ).toBe(false);
      expect(
        isCriticalMilitaryAlarmAlert(alertOf({ kind: "surge", title: "Russian missile strike hits Kyiv" })),
      ).toBe(false);
    });
  });
});

/* ── 전역 30분 쿨다운 ─────────────────────────────────────────────── */

type FakeStore = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
};

function fakeStore(initial: Record<string, string> = {}): FakeStore {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? (map.get(key) as string) : null),
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
  };
}

function installAudio(options: { store?: FakeStore; blocked?: boolean } = {}) {
  const store = options.store ?? fakeStore();
  const instances: Array<{ played: number; fire: (type: string) => void }> = [];

  class FakeAudio {
    src: string;
    volume = 1;
    preload = "";
    currentTime = 0;
    played = 0;
    private listeners = new Map<string, Array<() => void>>();
    constructor(src: string) {
      this.src = src;
      instances.push(this as unknown as (typeof instances)[number]);
    }
    addEventListener(type: string, cb: () => void) {
      const list = this.listeners.get(type) ?? [];
      list.push(cb);
      this.listeners.set(type, list);
    }
    fire(type: string) {
      for (const cb of this.listeners.get(type) ?? []) cb();
    }
    play() {
      this.played += 1;
      return Promise.resolve();
    }
  }

  vi.stubGlobal("window", {
    localStorage: store,
    dispatchEvent: () => true,
    ...(options.blocked ? { __vgMobileAudioBlocked: true } : {}),
  });
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("Audio", FakeAudio);
  return { instances, store };
}

describe("군용 비상경보 전역 30분 쿨다운 — militaryAlarmCooldown", () => {
  beforeEach(() => {
    resetMilitaryAlarmCooldownForTests();
    resetMilitaryAlarmSound();
  });

  afterEach(() => {
    resetMilitaryAlarmCooldownForTests();
    resetMilitaryAlarmSound();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("처음엔 울리고, 30분 안의 다음 초긴급은 조용히 건너뛴다 — 30분이 차면 다시 운다", () => {
    const audio = installAudio();
    const t0 = 1_000_000;
    expect(canPlayMilitaryAlarmAt(t0)).toBe(true);
    expect(playCriticalMilitaryAlarm(t0)).toBe(true);
    expect(audio.instances).toHaveLength(1);
    expect(audio.instances[0]!.played).toBe(1);

    expect(canPlayMilitaryAlarmAt(t0 + MILITARY_ALARM_COOLDOWN_MS - 1)).toBe(false);
    expect(playCriticalMilitaryAlarm(t0 + MILITARY_ALARM_COOLDOWN_MS - 1)).toBe(false);
    expect(audio.instances[0]!.played).toBe(1);

    // 4초가 끝나도 30분 전에는 다시 울리지 않는다
    audio.instances[0]!.fire("ended");
    expect(playCriticalMilitaryAlarm(t0 + 5_000)).toBe(false);
    expect(audio.instances[0]!.played).toBe(1);

    expect(militaryAlarmCooldownRemainingMs(t0 + MILITARY_ALARM_COOLDOWN_MS - 1)).toBe(1);
    expect(canPlayMilitaryAlarmAt(t0 + MILITARY_ALARM_COOLDOWN_MS)).toBe(true);
    expect(playCriticalMilitaryAlarm(t0 + MILITARY_ALARM_COOLDOWN_MS)).toBe(true);
    expect(audio.instances[0]!.played).toBe(2);
  });

  it("울린 시각을 localStorage에 남겨 새 창에서도 30분 쿨다운을 지킨다", () => {
    const t0 = 2_000_000;
    const store = fakeStore();
    installAudio({ store });
    expect(playCriticalMilitaryAlarm(t0)).toBe(true);
    expect(store.getItem(MILITARY_ALARM_LAST_KEY)).toBe(String(t0));

    // 메모리 기억을 비우지 않은 채로 저장 값만 새로 읽는 상황을 흉내 낸다 —
    // 저장 키가 있으면 그 시각을 기준으로 막는다
    const store2 = fakeStore({ [MILITARY_ALARM_LAST_KEY]: String(t0) });
    vi.stubGlobal("window", { localStorage: store2, dispatchEvent: () => true });
    expect(canPlayMilitaryAlarmAt(t0 + 1_000)).toBe(false);
    expect(canPlayMilitaryAlarmAt(t0 + MILITARY_ALARM_COOLDOWN_MS)).toBe(true);
  });

  it("저장 값이 깨졌으면 없는 것으로 보고, 시계가 30분 넘게 뒤로 갔을 때도 막지 않는다", () => {
    const store = fakeStore({ [MILITARY_ALARM_LAST_KEY]: "not-a-number" });
    installAudio({ store });
    expect(canPlayMilitaryAlarmAt(5_000)).toBe(true);

    const t0 = 10_000_000;
    expect(playCriticalMilitaryAlarm(t0)).toBe(true);
    // 시계가 1시간 뒤로 갔다 — 깨진 값으로 보고 새로 울릴 수 있다
    expect(canPlayMilitaryAlarmAt(t0 - 3_600_000)).toBe(true);
    // 10분만 뒤로 갔으면 아직 쿨다운 안이다
    expect(canPlayMilitaryAlarmAt(t0 - 600_000)).toBe(false);
  });

  it("창·저장소·Audio가 없는 SSR·노드에서는 던지지 않고 false — 쿨다운도 쓰지 않는다", () => {
    vi.unstubAllGlobals();
    expect(typeof window).toBe("undefined");
    expect(canPlayMilitaryAlarmAt(10_000)).toBe(true);
    expect(() => playCriticalMilitaryAlarm(10_000)).not.toThrow();
    expect(playCriticalMilitaryAlarm(10_000)).toBe(false);
    expect(militaryAlarmCooldownRemainingMs(10_000)).toBe(0);
    expect(canPlayMilitaryAlarmAt(Number.NaN)).toBe(false);
  });

  it("모바일 소리 차단이 켜져 있으면 울리지 않고 쿨다운도 쓰지 않는다", () => {
    const audio = installAudio({ blocked: true });
    expect(playCriticalMilitaryAlarm(10_000)).toBe(false);
    expect(audio.instances).toHaveLength(0);
    // 막혀서 못 울렸으니 쿨다운은 그대로 비어 있다
    expect(canPlayMilitaryAlarmAt(10_000)).toBe(true);
  });
});
