/**
 * 싱크탱크 분석 양피지 리더 열기 상태 — 속보 데스크의 싱크탱크 줄, 사건 파일의
 * 「싱크탱크·연구」 근거, 우측 도크의 싱크탱크 분석 목록이 모두 같은 창을 연다.
 *
 * 어디서 부르든 전역 `ThinkTankReaderModal` 하나가 이 상태를 읽어 양피지 창을 띄운다.
 * 주소는 http(s)만 받는다 — 빈 값·javascript: 같은 주소로는 창을 열지 않는다.
 */

export type ThinkTankReaderTarget = {
  title: string;
  url: string;
  /** 발행 기관(연구소) 이름 */
  org?: string | null;
  /** 발행 시각 — ISO 문자열 또는 epoch 밀리초 */
  publishedAt?: string | number | null;
  /** 피드가 실어 보낸 요약. 원문 본문을 못 불러왔을 때만 쓴다 */
  summary?: string | null;
};

export type ThinkTankReaderState = {
  target: ThinkTankReaderTarget;
  at: number;
} | null;

let state: ThinkTankReaderState = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

/** http(s) 주소인지 확인한다. 아니면 null */
export function httpUrlOrNull(value: string | null | undefined): string | null {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? raw : null;
  } catch {
    return null;
  }
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/**
 * 리더 창을 연다. 주소가 http(s)가 아니면 열지 않고 false를 돌려준다.
 * 제목이 비었으면 주소의 호스트 이름으로 대신한다.
 */
export function openThinkTankReader(target: ThinkTankReaderTarget, now: number = Date.now()): boolean {
  const url = httpUrlOrNull(target?.url);
  if (!url) return false;
  const title = (target.title ?? "").trim() || hostOf(url) || url;
  const org = (target.org ?? "").trim() || null;
  const summary = (target.summary ?? "").trim() || null;
  const publishedAt = target.publishedAt ?? null;
  state = { target: { title, url, org, publishedAt, summary }, at: now };
  emit();
  return true;
}

export function closeThinkTankReader(): void {
  if (state === null) return;
  state = null;
  emit();
}

export function getThinkTankReaderState(): ThinkTankReaderState {
  return state;
}

export function subscribeThinkTankReader(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 테스트 전용 */
export function resetThinkTankReader(): void {
  state = null;
  listeners.clear();
}
