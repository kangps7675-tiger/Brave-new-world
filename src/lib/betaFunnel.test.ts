import { describe, expect, it, beforeEach } from "vitest";
import {
  A4_OPEN_COUNT_KEY,
  BETA_FUNNEL,
  DISMISS_COOLDOWN_MS,
  EMAIL_LEAD_DISMISSED_AT_KEY,
  EMAIL_LEAD_HANDLED_KEY,
  EARLY_BIRD_RESERVED_KEY,
  PRO_PREVIEW_KEY,
  dismissEmailLeadPrompt,
  getBetaFunnelServerSnapshot,
  getBetaFunnelSnapshot,
  isEmailLeadCoolingDown,
  noteCaseFile,
  readCaseOpenCount,
  CASE_OPEN_COUNT_KEY,
  isEarlyBirdReserved,
  isProPreviewUnlocked,
  markEarlyBirdReserved,
  markEmailLeadHandled,
  openProEarlyBirdModal,
  closeProEarlyBirdModal,
  polarCheckoutUrl,
  readA4OpenCount,
  recordA4Open,
  requestEmailLeadPrompt,
  resetBetaFunnelForTests,
  resolveEarlyBirdMode,
  shouldShowEmailLead,
  subscribeBetaFunnel,
  unlockProPreview,
  type BetaFunnelStorage,
} from "./betaFunnel";

function memoryStorage(): BetaFunnelStorage {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

const NOW = Date.parse("2026-12-19T15:00:00+09:00");

describe("베타 퍼널 · 확정 가격", () => {
  it("얼리버드 첫 2개월 $29/월, 정가 $49/월, A4 3회 트리거, 7일 쿨다운", () => {
    expect(BETA_FUNNEL.earlyBirdPriceUsd).toBe(29);
    expect(BETA_FUNNEL.earlyBirdMonths).toBe(2);
    expect(BETA_FUNNEL.regularPriceUsd).toBe(49);
    expect(BETA_FUNNEL.a4LeadThreshold).toBe(3);
    expect(BETA_FUNNEL.dismissCooldownDays).toBe(7);
    expect(DISMISS_COOLDOWN_MS).toBe(7 * 24 * 60 * 60 * 1000);
  });
});

describe("2단 · 사건 파일을 한 번 열었다 닫으면 이메일 리드", () => {
  beforeEach(() => resetBetaFunnelForTests());

  it("열기 전에는 묻지 않고, 한 번 열면 조건이 선다", () => {
    const storage = memoryStorage();
    expect(shouldShowEmailLead(NOW, storage)).toBe(false);
    noteCaseFile(true, { title: "t", verdict: "likely" }, storage);
    expect(readCaseOpenCount(storage)).toBe(1);
    expect(storage.getItem(CASE_OPEN_COUNT_KEY)).toBe("1");
    expect(shouldShowEmailLead(NOW, storage)).toBe(true);
  });

  it("같은 열림을 여러 번 알려도 한 번으로 센다", () => {
    const storage = memoryStorage();
    noteCaseFile(true, { title: "a" }, storage);
    noteCaseFile(true, { title: "b" }, storage);
    expect(readCaseOpenCount(storage)).toBe(1);
    noteCaseFile(false, null, storage);
    noteCaseFile(true, { title: "c" }, storage);
    expect(readCaseOpenCount(storage)).toBe(2);
  });

  it("닫기 쿨다운과 처리 표시를 그대로 따른다", () => {
    const storage = memoryStorage();
    noteCaseFile(true, { title: "t" }, storage);
    dismissEmailLeadPrompt(NOW, storage);
    expect(shouldShowEmailLead(NOW + 1000, storage)).toBe(false);
    expect(shouldShowEmailLead(NOW + DISMISS_COOLDOWN_MS, storage)).toBe(true);
    markEmailLeadHandled(storage);
    expect(shouldShowEmailLead(NOW + DISMISS_COOLDOWN_MS * 3, storage)).toBe(false);
  });
});

describe("2단 · A4 3번 열면 이메일 리드", () => {
  it("1·2번째에는 묻지 않고 3번째에 묻는다", () => {
    const storage = memoryStorage();
    expect(shouldShowEmailLead(NOW, storage)).toBe(false);
    expect(recordA4Open(storage)).toBe(1);
    expect(recordA4Open(storage)).toBe(2);
    expect(shouldShowEmailLead(NOW, storage)).toBe(false);
    expect(recordA4Open(storage)).toBe(3);
    expect(readA4OpenCount(storage)).toBe(3);
    expect(shouldShowEmailLead(NOW, storage)).toBe(true);
    expect(storage.getItem(A4_OPEN_COUNT_KEY)).toBe("3");
  });

  it("저장 값이 깨져 있으면 0으로 읽는다", () => {
    const storage = memoryStorage();
    storage.setItem(A4_OPEN_COUNT_KEY, "abc");
    expect(readA4OpenCount(storage)).toBe(0);
    storage.setItem(A4_OPEN_COUNT_KEY, "-4");
    expect(readA4OpenCount(storage)).toBe(0);
  });

  it("닫으면 7일 동안 조르지 않고, 7일이 지나면 다시 묻는다", () => {
    const storage = memoryStorage();
    recordA4Open(storage);
    recordA4Open(storage);
    recordA4Open(storage);
    dismissEmailLeadPrompt(NOW, storage);
    expect(storage.getItem(EMAIL_LEAD_DISMISSED_AT_KEY)).toBe(String(NOW));
    expect(isEmailLeadCoolingDown(NOW, storage)).toBe(true);
    expect(shouldShowEmailLead(NOW, storage)).toBe(false);
    expect(shouldShowEmailLead(NOW + DISMISS_COOLDOWN_MS - 1, storage)).toBe(false);
    expect(shouldShowEmailLead(NOW + DISMISS_COOLDOWN_MS, storage)).toBe(true);
    // 시계가 뒤로 가도 닫아 둔 것으로 본다
    expect(shouldShowEmailLead(NOW - 60_000, storage)).toBe(false);
  });

  it("「받기」로 신청 창까지 가면 다시 조르지 않는다", () => {
    const storage = memoryStorage();
    recordA4Open(storage);
    recordA4Open(storage);
    recordA4Open(storage);
    markEmailLeadHandled(storage);
    expect(storage.getItem(EMAIL_LEAD_HANDLED_KEY)).toBe("1");
    expect(shouldShowEmailLead(NOW, storage)).toBe(false);
    expect(shouldShowEmailLead(NOW + DISMISS_COOLDOWN_MS * 10, storage)).toBe(false);
  });

  it("저장소가 없어도(SSR·막힌 브라우저) 터지지 않는다", () => {
    expect(readA4OpenCount(null)).toBe(0);
    expect(shouldShowEmailLead(NOW, null)).toBe(false);
    expect(() => recordA4Open(null)).not.toThrow();
    expect(() => dismissEmailLeadPrompt(NOW, null)).not.toThrow();
  });
});

describe("3단 · Beta Pro Preview 무료 열기", () => {
  beforeEach(() => {
    resetBetaFunnelForTests();
  });

  it("처음에는 잠겨 있고, 열면 저장돼 다음에도 열려 있다", () => {
    const storage = memoryStorage();
    expect(isProPreviewUnlocked(storage)).toBe(false);
    unlockProPreview(storage);
    expect(storage.getItem(PRO_PREVIEW_KEY)).toBe("1");
    expect(isProPreviewUnlocked(storage)).toBe(true);
  });

  it("서버 첫 그림은 잠김·모달 닫힘으로 시작한다", () => {
    const snap = getBetaFunnelServerSnapshot();
    expect(snap.previewUnlocked).toBe(false);
    expect(snap.proModalOpen).toBe(false);
    expect(snap.leadPromptOpen).toBe(false);
    expect(snap.a4OpenCount).toBe(0);
  });

  it("얼리버드 창 열기·닫기가 구독자에게 알린다", () => {
    let calls = 0;
    const unsubscribe = subscribeBetaFunnel(() => {
      calls += 1;
    });
    openProEarlyBirdModal();
    expect(getBetaFunnelSnapshot().proModalOpen).toBe(true);
    closeProEarlyBirdModal();
    expect(getBetaFunnelSnapshot().proModalOpen).toBe(false);
    expect(calls).toBe(2);
    unsubscribe();
  });

  it("손잡이로 배너를 바로 띄운다", () => {
    expect(getBetaFunnelSnapshot().leadPromptOpen).toBe(false);
    requestEmailLeadPrompt();
    expect(getBetaFunnelSnapshot().leadPromptOpen).toBe(true);
    resetBetaFunnelForTests();
    expect(getBetaFunnelSnapshot().leadPromptOpen).toBe(false);
  });

  it("얼리버드 예약을 저장한다", () => {
    const storage = memoryStorage();
    expect(isEarlyBirdReserved(storage)).toBe(false);
    markEarlyBirdReserved(storage);
    expect(storage.getItem(EARLY_BIRD_RESERVED_KEY)).toBe("1");
    expect(isEarlyBirdReserved(storage)).toBe(true);
  });
});

describe("4단 · Polar.sh 체크아웃 자리 vs 이메일 예약", () => {
  it("체크아웃 주소가 없거나 비었으면 이메일 예약", () => {
    expect(polarCheckoutUrl(undefined)).toBeNull();
    expect(polarCheckoutUrl("")).toBeNull();
    expect(polarCheckoutUrl("   ")).toBeNull();
    expect(resolveEarlyBirdMode(undefined)).toBe("waitlist");
    expect(resolveEarlyBirdMode("")).toBe("waitlist");
  });

  it("http(s)가 아닌 주소는 받지 않는다", () => {
    expect(polarCheckoutUrl("javascript:alert(1)")).toBeNull();
    expect(polarCheckoutUrl("data:text/html,hi")).toBeNull();
    expect(polarCheckoutUrl("not a url")).toBeNull();
    expect(resolveEarlyBirdMode("ftp://polar.sh/checkout")).toBe("waitlist");
  });

  it("Polar.sh 체크아웃 주소가 있으면 체크아웃", () => {
    const url = "https://buy.polar.sh/polar_cl_beta_earlybird";
    expect(polarCheckoutUrl(url)).toBe(url);
    expect(polarCheckoutUrl(`  ${url}  `)).toBe(url);
    expect(resolveEarlyBirdMode(url)).toBe("checkout");
  });
});
