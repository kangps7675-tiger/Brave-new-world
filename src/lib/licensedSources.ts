/**
 * 허락 없이 부르면 안 되는 원천의 스위치. 기본은 꺼짐이다(Databento와 같은 방식).
 * 사용 허락을 받은 뒤에만 환경 변수에 1을 넣는다.
 */
export function isDeepstateEnabled(value = process.env.DEEPSTATE_ENABLED): boolean {
  return (value ?? "").trim() === "1";
}

export function isMarineTrafficEnabled(value = process.env.MARINETRAFFIC_ENABLED): boolean {
  return (value ?? "").trim() === "1";
}
