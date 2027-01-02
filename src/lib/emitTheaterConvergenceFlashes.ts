import { pushFlashAlert, type FlashAlert, type FlashAlertInput } from "@/lib/flashAlert";
import {
  emitTheaterConvergenceFlashes as emit,
  type TheaterConvergenceSnapshot,
} from "@/lib/theaterConvergenceFlash";

/** 브라우저의 속보 저장소로 수렴 Flash를 보낸다. 서버 판정은 이 모듈을 불러오지 않는다. */
export function emitTheaterConvergenceFlashes(
  snapshot: TheaterConvergenceSnapshot,
  now: number = Date.now(),
  push: (input: FlashAlertInput, now: number) => FlashAlert | null = pushFlashAlert,
): FlashAlert[] {
  return emit(snapshot, now, push);
}
