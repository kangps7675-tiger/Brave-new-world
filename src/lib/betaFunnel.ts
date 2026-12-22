/**
 * 베타 4단 계단식 퍼널의 상태·설정 한곳.
 *
 *  1단 · 무벽 체험         랜딩 → `/?enter=1` 그대로 (이 파일과 무관)
 *  2단 · 이메일 리드        사건 파일을 한 번 열었다 닫으면 화면 가운데 이메일 창 (7일 닫기 쿨다운).
 *                          A4 1차 원문을 3번 열어도 같은 창이 뜬다
 *  3단 · Pro 신호 맛보기 잠금 실제 상단 지표는 보여 주고 전체 이력·드릴다운만 잠근다
 *  4단 · Polar.sh 결제 자리  얼리버드 첫 2개월 $29/월 → 이후 $49/월
 *
 * 확정된 조건(2026-12-19): 얼리버드 첫 2개월 $29/월, 그 뒤 정가 $49/월.
 * 결제 링크(`NEXT_PUBLIC_POLAR_CHECKOUT_URL`)가 아직 없으면 이메일 예약(웨이트리스트)으로 받고,
 * 링크가 들어오면 같은 자리가 Polar.sh 체크아웃으로 바뀐다.
 *
 * 저장소(localStorage)는 화면이 없는 곳(SSR·테스트)에서 null 이 될 수 있다 — 전부 안전하게 읽고 쓴다.
 */

export type BetaFunnelStorage = Pick<Storage, "getItem" | "setItem">;

export const BETA_FUNNEL = {
  /** A4 1차 원문을 몇 번 열면 이메일 리드를 묻는가 */
  a4LeadThreshold: 3,
  /** 사건 파일을 몇 번 열었다 닫으면 이메일 리드를 묻는가 */
  caseLeadThreshold: 1,
  /** 배너를 닫았을 때 다시 묻기까지 쉬는 기간 */
  dismissCooldownDays: 7,
  /** 얼리버드 가격 (첫 2개월) */
  earlyBirdPriceUsd: 29,
  /** 얼리버드 기간 (개월) */
  earlyBirdMonths: 2,
  /** 이후 정가 */
  regularPriceUsd: 49,
} as const;

export const DISMISS_COOLDOWN_MS = BETA_FUNNEL.dismissCooldownDays * 24 * 60 * 60 * 1000;

export const A4_OPEN_COUNT_KEY = "vg_a4_open_count";
export const CASE_OPEN_COUNT_KEY = "vg_case_open_count";
export const EMAIL_LEAD_DISMISSED_AT_KEY = "vg_email_lead_dismissed_at";
export const EMAIL_LEAD_HANDLED_KEY = "vg_email_lead_handled";
export const PRO_PREVIEW_KEY = "vg_pro_preview_unlocked";
export const EARLY_BIRD_RESERVED_KEY = "vg_earlybird_reserved";

function safeLocalStorage(): BetaFunnelStorage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function readRaw(storage: BetaFunnelStorage | null, key: string): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function writeRaw(storage: BetaFunnelStorage | null, key: string, value: string): void {
  if (!storage) return;
  try {
    storage.setItem(key, value);
  } catch {
    // 저장소가 막혀 있어도 화면은 그대로 돌아간다
  }
}

function readInt(storage: BetaFunnelStorage | null, key: string): number {
  const raw = readRaw(storage, key);
  if (!raw) return 0;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function readFlag(storage: BetaFunnelStorage | null, key: string): boolean {
  return readRaw(storage, key) === "1" || readRaw(storage, key) === "true";
}

/** 지금까지 A4 1차 원문을 연 횟수 */
export function readA4OpenCount(storage: BetaFunnelStorage | null = safeLocalStorage()): number {
  return readInt(storage, A4_OPEN_COUNT_KEY);
}

/** A4 1차 원문을 한 번 연 것으로 세고, 새 횟수를 돌려준다 */
export function recordA4Open(storage: BetaFunnelStorage | null = safeLocalStorage()): number {
  const next = readA4OpenCount(storage) + 1;
  writeRaw(storage, A4_OPEN_COUNT_KEY, String(next));
  refresh();
  return next;
}

/** 지금까지 사건 파일을 연 횟수 */
export function readCaseOpenCount(storage: BetaFunnelStorage | null = safeLocalStorage()): number {
  return readInt(storage, CASE_OPEN_COUNT_KEY);
}

export type LeadCaseContext = { title: string; verdict?: string | null };

/**
 * 사건 파일이 열리고 닫히는 것을 알린다. 열릴 때 횟수를 세고 제목을 기억하며,
 * 파일이 떠 있는 동안에는 이메일 창을 띄우지 않는다(보던 화면을 가리지 않으려고).
 * 닫힌 뒤에 조건이 맞으면 창이 뜬다.
 */
export function noteCaseFile(
  open: boolean,
  context: LeadCaseContext | null = null,
  storage: BetaFunnelStorage | null = safeLocalStorage(),
): void {
  if (open === caseFileOpen) {
    if (open && context) leadCase = context;
    return;
  }
  caseFileOpen = open;
  if (open) {
    if (context) leadCase = context;
    writeRaw(storage, CASE_OPEN_COUNT_KEY, String(readCaseOpenCount(storage) + 1));
  }
  refresh();
}

/** 배너를 닫은 뒤 7일이 지나지 않았는가 */
export function isEmailLeadCoolingDown(
  now: number = Date.now(),
  storage: BetaFunnelStorage | null = safeLocalStorage(),
): boolean {
  const dismissedAt = readInt(storage, EMAIL_LEAD_DISMISSED_AT_KEY);
  if (dismissedAt <= 0) return false;
  const elapsed = now - dismissedAt;
  // 시계가 뒤로 가도 닫은 것으로 본다
  return elapsed < DISMISS_COOLDOWN_MS;
}

/**
 * 이메일 리드 창을 띄울 때인가 — A4를 3번 이상 열었거나 사건 파일을 한 번 이상 열었고, 닫기 쿨다운 중이 아니고,
 * 이미 처리(신청 창을 열어 봄)한 적이 없을 때.
 */
export function shouldShowEmailLead(
  now: number = Date.now(),
  storage: BetaFunnelStorage | null = safeLocalStorage(),
): boolean {
  const enough =
    readA4OpenCount(storage) >= BETA_FUNNEL.a4LeadThreshold ||
    readCaseOpenCount(storage) >= BETA_FUNNEL.caseLeadThreshold;
  if (!enough) return false;
  if (readFlag(storage, EMAIL_LEAD_HANDLED_KEY)) return false;
  if (isEmailLeadCoolingDown(now, storage)) return false;
  return true;
}

/** 배너 닫기 — 7일 쿨다운을 건다 */
export function dismissEmailLeadPrompt(
  now: number = Date.now(),
  storage: BetaFunnelStorage | null = safeLocalStorage(),
): void {
  writeRaw(storage, EMAIL_LEAD_DISMISSED_AT_KEY, String(now));
  manualLeadPrompt = false;
  refresh();
}

/** 배너의 「받기」를 눌러 신청 창까지 간 것으로 표시 — 다시 조르지 않는다 */
export function markEmailLeadHandled(storage: BetaFunnelStorage | null = safeLocalStorage()): void {
  writeRaw(storage, EMAIL_LEAD_HANDLED_KEY, "1");
  manualLeadPrompt = false;
  refresh();
}

/** 「알림·브리핑 받기」 손잡이 — A4 횟수와 상관없이 배너를 지금 띄운다 */
export function requestEmailLeadPrompt(): void {
  manualLeadPrompt = true;
  refresh();
}

/** Beta Pro Preview — 잠긴 이력·드릴다운을 베타 테스터로 무료 열기 */
export function isProPreviewUnlocked(storage: BetaFunnelStorage | null = safeLocalStorage()): boolean {
  return readFlag(storage, PRO_PREVIEW_KEY);
}

export function unlockProPreview(storage: BetaFunnelStorage | null = safeLocalStorage()): void {
  writeRaw(storage, PRO_PREVIEW_KEY, "1");
  refresh();
}

export function isEarlyBirdReserved(storage: BetaFunnelStorage | null = safeLocalStorage()): boolean {
  return readFlag(storage, EARLY_BIRD_RESERVED_KEY);
}

export function markEarlyBirdReserved(storage: BetaFunnelStorage | null = safeLocalStorage()): void {
  writeRaw(storage, EARLY_BIRD_RESERVED_KEY, "1");
  refresh();
}

/**
 * Polar.sh 체크아웃 주소 — 환경 변수가 있고 http(s) 주소일 때만 돌려준다.
 * 비었거나 이상한 값이면 null (그때는 이메일 예약으로 받는다).
 */
export function polarCheckoutUrl(
  raw: string | undefined = process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL,
): string | null {
  const value = (raw ?? "").trim();
  if (!value) return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

export type EarlyBirdMode = "checkout" | "waitlist";

/** 결제 링크가 있으면 체크아웃, 없으면 이메일 예약 */
export function resolveEarlyBirdMode(
  raw: string | undefined = process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL,
): EarlyBirdMode {
  return polarCheckoutUrl(raw) ? "checkout" : "waitlist";
}

/* ── 화면이 구독하는 상태 ─────────────────────────────────────────── */

export type BetaFunnelSnapshot = {
  a4OpenCount: number;
  /** 2단 이메일 리드 창을 지금 띄울지 */
  leadPromptOpen: boolean;
  /** 방금 본 사건 — 창 안에 한 줄로 적는다. 없으면 null */
  leadCase: LeadCaseContext | null;
  /** 3·4단 Pro 얼리버드 창이 열려 있는지 */
  proModalOpen: boolean;
  /** Beta Pro Preview 무료 열림 */
  previewUnlocked: boolean;
  /** 얼리버드 이메일 예약 완료 */
  earlyBirdReserved: boolean;
  /** Polar.sh 체크아웃 링크가 설정돼 있는지 */
  polarConfigured: boolean;
};

let proModalOpen = false;
let manualLeadPrompt = false;
let caseFileOpen = false;
let leadCase: LeadCaseContext | null = null;
let cachedSnapshot: BetaFunnelSnapshot | null = null;
const listeners = new Set<() => void>();

function computeSnapshot(now: number = Date.now()): BetaFunnelSnapshot {
  const storage = safeLocalStorage();
  return {
    a4OpenCount: readA4OpenCount(storage),
    leadPromptOpen: manualLeadPrompt || (!caseFileOpen && shouldShowEmailLead(now, storage)),
    leadCase,
    proModalOpen,
    previewUnlocked: isProPreviewUnlocked(storage),
    earlyBirdReserved: isEarlyBirdReserved(storage),
    polarConfigured: resolveEarlyBirdMode() === "checkout",
  };
}

const SERVER_SNAPSHOT: BetaFunnelSnapshot = {
  a4OpenCount: 0,
  leadPromptOpen: false,
  leadCase: null,
  proModalOpen: false,
  previewUnlocked: false,
  earlyBirdReserved: false,
  polarConfigured: resolveEarlyBirdMode() === "checkout",
};

export function getBetaFunnelSnapshot(): BetaFunnelSnapshot {
  if (!cachedSnapshot) cachedSnapshot = computeSnapshot();
  return cachedSnapshot;
}

/** SSR·하이드레이션 첫 그림 — 서버와 클라이언트가 같은 값으로 시작한다 */
export function getBetaFunnelServerSnapshot(): BetaFunnelSnapshot {
  return SERVER_SNAPSHOT;
}

export function subscribeBetaFunnel(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function refresh(): void {
  cachedSnapshot = computeSnapshot();
  for (const listener of listeners) listener();
}

export function openProEarlyBirdModal(): void {
  proModalOpen = true;
  refresh();
}

export function closeProEarlyBirdModal(): void {
  if (!proModalOpen) return;
  proModalOpen = false;
  refresh();
}

/** 테스트 전용 — 모듈 상태를 처음으로 되돌린다 */
export function resetBetaFunnelForTests(): void {
  proModalOpen = false;
  manualLeadPrompt = false;
  caseFileOpen = false;
  leadCase = null;
  cachedSnapshot = null;
  listeners.clear();
}
