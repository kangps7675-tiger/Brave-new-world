/**
 * 상류(외부 사이트·API)가 우리를 막았을 때 잠시 그만 두는 장치.
 *
 * ── 왜 ────────────────────────────────────────────────────────────
 * Cloudflare 뒤에 선 사이트(아산정책연구원·ISW 등)는 데이터센터 IP에 403을 준다.
 * 이건 몇 초 뒤에 다시 물어도 같은 답이고, 요청마다 error 로그를 찍으면 배포 로그만
 * 부풀어 오른다. 해서 403·429처럼 "다시 물어도 소용없는" 답은 일정 시간 기억해 두고
 * 그동안은 상류를 부르지 않는다. 응답은 그대로 "못 받음"으로 밝힌다 — 조용히 0건으로
 * 만들지 않는다.
 *
 * ── 무엇을 기억하나 ──────────────────────────────────────────────
 * 프로세스 메모리다. 서버리스 인스턴스가 바뀌면 잊는다. 그건 한계이고, 그 이상을
 * 하려면 저장소(D1·KV)가 필요한데 이 목적에는 과하다. 같은 인스턴스가 몇 분 안에
 * 수십 번 두들기는 것을 막는 것만으로 로그와 호출 수가 줄어든다.
 */

export type UpstreamFailure = {
  key: string;
  /** 이 시각까지는 상류를 부르지 않는다(epoch ms) */
  until: number;
  status: number | null;
  reason: string;
  /** 이번 쿨다운에 들어가며 몇 번 실패했는지 */
  hits: number;
};

/** 403 — 사이트가 우리를 막았다. 몇 시간은 다시 물어도 같다 */
export const BLOCKED_COOLDOWN_MS = 6 * 60 * 60_000;
/** 429 — 요청 제한. 잠깐 쉬면 풀린다 */
export const RATE_LIMIT_COOLDOWN_MS = 15 * 60_000;
/**
 * 연결 자체가 안 되는 경우(DNS·TLS·TCP 타임아웃).
 *
 * 상태 코드가 없으니 예전에는 쿨다운을 안 걸었는데, 그 탓에 OpenSky 전세계 조회가
 * 막힌 회선에서 **요청마다 25초를 기다린 뒤** D1 로 떨어졌다(운영 실측 19~20초).
 * 같은 망이면 몇 분 안에 다시 물어도 같으므로 짧게 기억하고 그동안 D1 로 바로 답한다.
 */
export const NETWORK_COOLDOWN_MS = 5 * 60_000;

const state = new Map<string, UpstreamFailure>();

/** 쿨다운을 거는 답인지 — 403·429만 바로 건다. 5xx·타임아웃은 다음 요청이 다시 시도한다 */
export function cooldownForStatus(status: number | null): number | null {
  if (status === 403) return BLOCKED_COOLDOWN_MS;
  if (status === 429) return RATE_LIMIT_COOLDOWN_MS;
  return null;
}

/** 같은 사이트로 묶는다 — 피드가 여러 개여도 호스트가 같으면 함께 쉰다 */
export function upstreamKey(url: string): string {
  try {
    return new URL(url).host.toLowerCase();
  } catch {
    return String(url).slice(0, 80);
  }
}

/** 이 키가 아직 쿨다운 중이면 그 항목, 아니면 null */
export function coolingDown(key: string, now = Date.now()): UpstreamFailure | null {
  const entry = state.get(key);
  if (!entry) return null;
  if (entry.until <= now) {
    state.delete(key);
    return null;
  }
  return entry;
}

/**
 * 실패를 기록한다.
 *
 * @param options.kind `network` 면 상태 코드가 없어도(연결 실패) 짧은 쿨다운을 건다
 * @returns entered — 이번에 쿨다운에 들어갔는지(그때만 로그 한 줄을 남기면 된다)
 * @returns entry — 쿨다운 중이면 항목, 아니면 null
 */
export function noteUpstreamFailure(
  key: string,
  options: { status?: number | null; reason?: string; kind?: "network"; now?: number } = {},
): { entered: boolean; entry: UpstreamFailure | null } {
  const now = options.now ?? Date.now();
  const status = options.status ?? null;
  const ms =
    options.kind === "network" && status == null
      ? NETWORK_COOLDOWN_MS
      : cooldownForStatus(status);
  if (ms == null) return { entered: false, entry: null };

  const previous = state.get(key);
  const hits = previous && previous.until > now ? previous.hits + 1 : 1;
  const entry: UpstreamFailure = {
    key,
    until: now + ms,
    status,
    reason: options.reason ?? describeStatus(status),
    hits,
  };
  state.set(key, entry);
  return { entered: true, entry };
}

/** 성공하면 기억을 지운다 — 막혔다 풀린 사이트는 바로 다시 쓴다 */
export function noteUpstreamSuccess(key: string): void {
  state.delete(key);
}

/** 응답에 실을 사람 말 — "13:40까지 건너뜀" */
export function describeCooldown(entry: UpstreamFailure, now = Date.now()): string {
  const minutes = Math.max(1, Math.ceil((entry.until - now) / 60_000));
  return `${entry.reason} — ${minutes}분 동안 건너뜀`;
}

export function describeStatus(status: number | null): string {
  if (status === 403) return "상류가 403으로 거절(차단)";
  if (status === 429) return "상류가 429로 요청 제한";
  if (status == null) return "상류 연결 실패";
  return `상류 HTTP ${status}`;
}

/** 테스트·프로세스 재시작용 */
export function resetUpstreamCooldowns(): void {
  state.clear();
}
