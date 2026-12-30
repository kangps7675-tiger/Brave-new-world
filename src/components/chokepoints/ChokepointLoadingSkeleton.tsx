/**
 * 초크포인트 페이지의 CSR 로딩 자리 — 글자 대신 빈 막대를 둔다.
 *
 * SSR HTML에 「불러오는 중」·「Loading…」 같은 미완성 문구가 남으면 검색엔진이
 * 페이지를 덜 만들어진 것으로 읽는다. 데이터가 오기 전에는 중립적인 골격만 두고,
 * 가짜 수치·가짜 문장은 넣지 않는다. `aria-busy`와 `data-nosnippet`으로 상태를 알린다.
 */
export function ChokepointLoadingSkeleton({
  lines = 3,
  tone = "light",
  className = "mt-2",
}: {
  lines?: number;
  /** `light` = white/10 막대(초크포인트 문서), `cv` = cv-line 막대(터미널 카드) */
  tone?: "light" | "cv";
  className?: string;
}) {
  const bar = tone === "cv" ? "bg-cv-line/60" : "bg-white/10";
  return (
    <div
      className={`${className} space-y-2`}
      aria-busy="true"
      data-nosnippet
      data-chokepoint-loading-skeleton
    >
      {Array.from({ length: lines }, (_, i) => (
        <div
          key={i}
          aria-hidden="true"
          className={`h-3.5 animate-pulse rounded motion-reduce:animate-none ${bar} ${
            i === 0 ? "w-3/4" : i === 1 ? "w-full" : "w-1/2"
          }`}
        />
      ))}
    </div>
  );
}
