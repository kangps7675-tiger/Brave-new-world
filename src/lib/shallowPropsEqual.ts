/**
 * 두 props/params 객체를 **한 겹만** 비교한다 — React.memo 판정과 렌더 캐시에 쓴다.
 *
 * `Object.is`를 쓰므로 NaN은 NaN과 같고, +0/-0은 다르다. 값이 객체·함수면
 * 참조만 본다 — 즉 "같은 값을 매 렌더 새 객체로 만들어 넘기면" 여기서 걸린다.
 * 그런 자리는 상위에서 useMemo/useCallback으로 안정화해야 캐시가 적중한다.
 */
export function shallowPropsEqual(a: object, b: object): boolean {
  if (Object.is(a, b)) return true;
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const leftKeys = Object.keys(left);
  if (leftKeys.length !== Object.keys(right).length) return false;
  for (const key of leftKeys) {
    if (!Object.prototype.hasOwnProperty.call(right, key)) return false;
    if (!Object.is(left[key], right[key])) return false;
  }
  return true;
}
