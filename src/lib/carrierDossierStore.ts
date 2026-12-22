import type { UsCarrier } from "@/data/usCarriers";

/**
 * 함선 심층 OSINT 보고서 창 열기 상태.
 *
 * 지구본 마커의 CTA·호버 카드의 CTA·AnalysisPanel의 CTA가 모두 같은 창을 연다.
 * 전역 `CarrierOsintModal` 하나가 이 상태를 읽어 양피지 보고서를 띄운다.
 */

export type CarrierDossierState = { carrier: UsCarrier; at: number } | null;

let state: CarrierDossierState = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function openCarrierDossier(carrier: UsCarrier, now: number = Date.now()): void {
  if (!carrier || typeof carrier.id !== "string") return;
  state = { carrier, at: now };
  emit();
}

export function closeCarrierDossier(): void {
  if (state === null) return;
  state = null;
  emit();
}

export function getCarrierDossierState(): CarrierDossierState {
  return state;
}

export function subscribeCarrierDossier(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 테스트 전용 */
export function __resetCarrierDossierForTests(): void {
  state = null;
  listeners.clear();
}
