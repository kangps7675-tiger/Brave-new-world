/**
 * 물리적 교차 근거 — 공개 진입점.
 *
 * 순수 계산(맞춤·보고서·위성 카드)만 여기서 내보낸다.
 * 네트워크 수집은 `./collect`(서버 전용)가 맡는다.
 */

export * from "./types";
export * from "./copy";
export * from "./match";
export * from "./satellite";
export * from "./compose";
