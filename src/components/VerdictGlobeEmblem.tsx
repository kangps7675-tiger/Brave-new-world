/**
 * CrossCheckGlobe 엠블럼 — 2026-12-24 확정 원형 크레스트
 * (`CROSSCHECKGLOBE` / `OPEN-SOURCE TERMINAL` 각인, 딥 옵시디언 원판).
 *
 * 그래픽은 `public/brand/emblem-full.png`(1024, 원형 알파 크롭 마스터)와
 * 그 가운데 표식만 잘라낸 `public/brand/emblem-mark.png`(512)다.
 * 둘 다 `python3 scripts/generate-brand-assets.py --master <원본>`가 만든다.
 *
 * - `variant="compact"` : 상단 바·모바일 게이트처럼 48~64px로 작게 놓는 자리.
 *   바깥 글자 고리는 작은 크기에서 뭉개지므로 가운데 지구본·위성 궤도·십자
 *   크로스헤어만 남긴 표식(`emblem-mark.png`)을 쓴다.
 * - `variant="detail"`  : 로딩 화면·공유 카드처럼 큰 자리. 원형 엠블럼 전체
 *   (`emblem-full.png`)를 그대로 쓴다.
 * - `VerdictGlobeEmblem` : 부제 없이 엠블럼 전체를 접근성 이름과 함께 놓는 크레스트.
 *
 * 컴포넌트 이름(`VerdictGlobeEmblem*`)과 `data-vg-emblem-*` 속성은 인프라
 * 식별자라 바꾸지 않는다(CLAUDE.md). 예전 C안 순수 벡터 심볼을 대신한다.
 */

export type VerdictGlobeEmblemVariant = "compact" | "detail";

const EMBLEM = {
  compact: { src: "/brand/emblem-mark.png", size: 512 },
  detail: { src: "/brand/emblem-full.png", size: 1024 },
} as const;

/** 기본 접근성 이름 — 새 엠블럼 아래쪽 띠에 새겨진 문구. */
export const EMBLEM_TITLE = "CrossCheckGlobe — OPEN-SOURCE TERMINAL";

type SymbolProps = {
  variant?: VerdictGlobeEmblemVariant;
  className?: string;
  /** 주면 접근성 이름이 붙는다. 없으면 장식으로 보고 aria-hidden 처리한다. */
  title?: string;
};

/** 상단 바·모바일 게이트에 놓는 엠블럼 표식. */
export function VerdictGlobeEmblemSymbol({
  variant = "compact",
  className,
  title,
}: SymbolProps) {
  const { src, size } = EMBLEM[variant];
  return (
    // 정적 브랜드 PNG라 next/image 최적화 파이프라인을 거치지 않는다(repo의 <img> 관례).
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={title ?? ""}
      width={size}
      height={size}
      draggable={false}
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      data-vg-emblem-symbol={variant}
    />
  );
}

/**
 * 엠블럼 전체 — 원형 크레스트(`CROSSCHECKGLOBE / OPEN-SOURCE TERMINAL`)를
 * 접근성 이름과 함께 놓는다. 기본 이름은 `CrossCheckGlobe — OPEN-SOURCE TERMINAL`.
 */
export function VerdictGlobeEmblem({
  variant = "detail",
  className,
  title = EMBLEM_TITLE,
}: {
  variant?: VerdictGlobeEmblemVariant;
  className?: string;
  title?: string;
}) {
  const { src, size } = EMBLEM[variant];
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={title}
      width={size}
      height={size}
      draggable={false}
      className={className}
      role="img"
      aria-label={title}
      title={title}
      data-vg-emblem-crest={variant}
    />
  );
}
