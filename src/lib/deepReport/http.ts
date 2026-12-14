import {
  coolingDown,
  describeCooldown,
  noteUpstreamFailure,
  noteUpstreamSuccess,
  upstreamKey,
} from "@/lib/upstreamCooldown";

export const FETCH_TIMEOUT_MS = 20_000;
export const USER_AGENT = "StraitDesk/1.0 (+https://conflict-view.vercel.app; research feed excerpts with attribution)";

/** 상류가 응답했지만 오류 — 상태 코드를 그대로 들고 다닌다(403은 차단, 429는 요청 제한) */
export class UpstreamHttpError extends Error {
  readonly status: number;
  readonly url: string;
  /** 이번 실패로 쿨다운에 들어갔는지 — 그때만 로그 한 줄을 남긴다 */
  readonly enteredCooldown: boolean;

  constructor(url: string, status: number, enteredCooldown = false) {
    super(`http_${status}`);
    this.name = "UpstreamHttpError";
    this.status = status;
    this.url = url;
    this.enteredCooldown = enteredCooldown;
  }
}

/** 쿨다운 중이라 상류를 부르지 않았다 — 실패가 아니라 "아직 쉬는 중"이다 */
export class UpstreamCooldownError extends Error {
  readonly url: string;
  readonly until: number;

  constructor(url: string, until: number, label: string) {
    super(`cooldown: ${label}`);
    this.name = "UpstreamCooldownError";
    this.url = url;
    this.until = until;
  }
}

/** 글·피드를 문자열로 받는다. 오류면 http_<코드>를 던지고, 막힌 사이트는 쿨다운을 건다 */
export async function fetchText(url: string): Promise<string> {
  const key = upstreamKey(url);
  const resting = coolingDown(key);
  if (resting) {
    // 다시 물어도 같은 403이 온다. 부르지 않고 그 사실만 알린다
    throw new UpstreamCooldownError(url, resting.until, describeCooldown(resting));
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Accept: "text/html,application/xhtml+xml,application/rss+xml,application/xml", "User-Agent": USER_AGENT },
      signal: controller.signal,
      cache: "no-store",
    });
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    const { entered } = noteUpstreamFailure(key, { status: res.status });
    throw new UpstreamHttpError(url, res.status, entered);
  }
  noteUpstreamSuccess(key);
  return await res.text();
}
