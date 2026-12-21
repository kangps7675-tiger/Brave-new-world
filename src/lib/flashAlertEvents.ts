/**
 * 같은 사건은 알림을 한 번만 — 사건 단위 기억.
 *
 * 속보 알림은 기사 id가 새로 생기면 울린다. 같은 사건을 다른 매체가 이어서 내거나 같은 매체가
 * 제목만 고쳐 다시 올리면 id가 달라서, 한 사건이 몇 번이고 배너와 테두리를 띄웠다.
 * 여기서는 최근에 띄운 알림의 제목 낱말과 좌표를 기억해 두고, 새 알림이 같은 사건이면 막는다.
 *
 * 같은 사건으로 보는 기준(정밀도보다 «중복을 줄이는 것»이 목적이지만, 다른 사건을 삼키면 더 나쁘다):
 *  1. 정리한 제목이 같다.
 *  2. 제목의 의미 있는 낱말이 3개 이상 겹치고, 적은 쪽 낱말의 절반 이상이다.
 *  3. 매칭 글(제목·본문·원문)로 같은 계산을 해도 같다. 한국어 제목과 영어 원문이 섞여 와도 잡으려는 것이다.
 *  4. 둘 다 좌표가 있고 150km 안이면 겹친 낱말이 2개 이상, 적은 쪽의 40% 이상이면 같다.
 *
 * 시장 급등·급락 알림은 마켓 질문이 같으면 같은 사건으로 보되, 값이 계속 움직이는 사건이라
 * 기억하는 시간을 짧게 둔다. 이 모듈은 순수 함수와 모듈 안 기억만 가진다(React·네트워크 없음).
 */

/** 속보는 6시간 안에 같은 사건이 다시 오면 막는다 */
export const EVENT_MEMORY_BREAKING_MS = 6 * 3_600_000;
/** 시장 급등·급락은 질문이 같으면 1시간 안에는 다시 울리지 않는다 */
export const EVENT_MEMORY_MARKET_MS = 3_600_000;
/** 기억하는 알림 수의 상한 */
const MEMORY_MAX = 80;
/** 좌표가 이 안이면 같은 자리로 본다(km) */
const NEAR_KM = 150;

const STOP = new Set(
  "about after again also been before between could from have into just more other over said says should since some that their there these they this those under until were what when where which while will with would your news live update updates report reports reported breaking".split(" "),
);
const KO_PARTICLE = /(은|는|이|가|을|를|의|에|에서|으로|로|과|와|도|만|까지|부터|에게|한테)$/;

export type EventAlertLike = {
  kind: "surge" | "drop" | "breaking" | "market_surge" | "market_session";
  title: string;
  text?: string | null;
  lat?: number | null;
  lng?: number | null;
};

type Remembered = {
  kind: EventAlertLike["kind"];
  titleKey: string;
  titleTerms: Set<string>;
  textTerms: Set<string>;
  lat: number | null;
  lng: number | null;
  at: number;
};

/** 의미 있는 낱말 — 영어는 4자 이상 불용어 제외, 한글은 2자 이상에서 조사를 뗀다, 숫자는 2자리 이상 */
export function eventTerms(text: string): Set<string> {
  const out = new Set<string>();
  const flat = text.toLowerCase();
  for (const raw of flat.match(/[a-z][a-z-]{3,}/g) ?? []) {
    const word = raw.length > 5 && raw.endsWith("s") && !raw.endsWith("ss") ? raw.slice(0, -1) : raw;
    if (!STOP.has(word)) out.add(word);
  }
  for (const raw of flat.match(/[가-힣]{2,}/g) ?? []) {
    const word = raw.length > 2 ? raw.replace(KO_PARTICLE, "") : raw;
    if (word.length >= 2) out.add(word);
  }
  for (const raw of flat.match(/\d{2,}/g) ?? []) out.add(raw);
  return out;
}

function titleKeyOf(title: string): string {
  return title
    .toLowerCase()
    .replace(/[\s"'`“”‘’.,!?:;·…\-–—()[\]]+/g, " ")
    .trim();
}

function overlap(a: Set<string>, b: Set<string>): { shared: number; ratio: number } {
  if (a.size === 0 || b.size === 0) return { shared: 0, ratio: 0 };
  let shared = 0;
  for (const t of a) if (b.has(t)) shared += 1;
  return { shared, ratio: shared / Math.min(a.size, b.size) };
}

function km(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLng = (bLng - aLng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function finite(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function windowMs(kind: EventAlertLike["kind"]): number {
  return kind === "breaking" ? EVENT_MEMORY_BREAKING_MS : EVENT_MEMORY_MARKET_MS;
}

function toRemembered(alert: EventAlertLike, now: number): Remembered {
  return {
    kind: alert.kind,
    titleKey: titleKeyOf(alert.title),
    titleTerms: eventTerms(alert.title),
    textTerms: alert.text ? eventTerms(alert.text) : new Set(),
    lat: finite(alert.lat),
    lng: finite(alert.lng),
    at: now,
  };
}

/** 두 알림이 같은 사건인가 — 순수 판단 */
export function isSameEvent(a: Remembered, b: Remembered): boolean {
  if (a.kind === "breaking" !== (b.kind === "breaking")) return false;
  if (a.titleKey && a.titleKey === b.titleKey) return true;
  // 시장 알림은 질문이 같을 때만 같은 사건이다(낱말이 비슷한 다른 마켓을 삼키지 않는다)
  if (a.kind !== "breaking") return false;
  const byTitle = overlap(a.titleTerms, b.titleTerms);
  if (byTitle.shared >= 3 && byTitle.ratio >= 0.5) return true;
  const byText = overlap(a.textTerms, b.textTerms);
  if (byText.shared >= 3 && byText.ratio >= 0.5) return true;
  if (a.lat != null && a.lng != null && b.lat != null && b.lng != null) {
    if (km(a.lat, a.lng, b.lat, b.lng) <= NEAR_KM) {
      if (byTitle.shared >= 2 && byTitle.ratio >= 0.4) return true;
      if (byText.shared >= 2 && byText.ratio >= 0.4) return true;
    }
  }
  return false;
}

let memory: Remembered[] = [];

function prune(now: number): void {
  memory = memory.filter((entry) => now - entry.at < windowMs(entry.kind) && now - entry.at > -60_000);
  if (memory.length > MEMORY_MAX) memory = memory.slice(memory.length - MEMORY_MAX);
}

/** 같은 사건의 알림이 최근에 이미 떴는가 */
export function hasRecentEventAlert(alert: EventAlertLike, now: number = Date.now()): boolean {
  if (!alert.title?.trim()) return false;
  prune(now);
  const candidate = toRemembered(alert, now);
  return memory.some((entry) => now - entry.at < windowMs(entry.kind) && isSameEvent(entry, candidate));
}

/** 알림이 실제로 떴을 때 기억해 둔다 */
export function rememberEventAlert(alert: EventAlertLike, now: number = Date.now()): void {
  if (!alert.title?.trim()) return;
  prune(now);
  memory.push(toRemembered(alert, now));
}

/** 테스트 전용 */
export function resetEventMemory(): void {
  memory = [];
}
