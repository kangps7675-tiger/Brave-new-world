/**
 * 「모드 선택」 1줄 토스트 문구의 작은 저장소.
 *
 * 모드를 바꿨을 때(클릭·단축키 1/2/3)와 신호에 맞춰 레이어를 켰을 때
 * `ModeSelectorDropdown`이 같은 자리(버튼 아래)에 잠깐 띄우는 문구를 담는다.
 * 수신함·닫기 상태가 아니라 잠깐 뜨는 알림이라 컴포넌트 state 대신 여기 두어,
 * 레이어 핸들러(`GlobeDashboard`)가 토스트를 직접 띄울 수 있게 한다.
 */

export type GlobeModeNotice = {
  /** 같은 문구를 다시 띄워도 다시 그리도록 붙이는 일련번호 */
  id: number;
  ko: string;
  en: string;
};

let notice: GlobeModeNotice | null = null;
let seq = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch {
      /* 듣는 쪽 오류가 다른 쪽을 막지 않는다 */
    }
  }
}

export function pushGlobeModeNotice(text: { ko: string; en: string }): GlobeModeNotice {
  seq += 1;
  notice = { id: seq, ko: text.ko, en: text.en };
  emit();
  return notice;
}

/** 지금 문구를 지운다. id를 주면 그 문구일 때만 지운다(늦게 끝난 타이머가 새 문구를 지우지 않게) */
export function dismissGlobeModeNotice(id?: number): void {
  if (!notice) return;
  if (id != null && notice.id !== id) return;
  notice = null;
  emit();
}

export function getGlobeModeNotice(): GlobeModeNotice | null {
  return notice;
}

export function getServerGlobeModeNotice(): GlobeModeNotice | null {
  return null;
}

export function subscribeGlobeModeNotice(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 테스트용 */
export function resetGlobeModeNotice(): void {
  notice = null;
  seq = 0;
  listeners.clear();
}
