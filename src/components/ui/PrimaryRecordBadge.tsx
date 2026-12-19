import { safeHttpUrl } from "@/lib/safeHttpUrl";
import {
  PRIMARY_RECORD_PUBLIC_LABEL,
  PRIMARY_RECORD_STAMP_EN,
  PRIMARY_RECORD_STAMP_KO,
  type PrimaryRecordAuthority,
} from "@/lib/primaryRecordSource";

/**
 * 「PRIMARY RECORD · VERIFIED OSINT」 — 실제 공식 1차 원문에만 붙이는 터미널 스탬프 배지.
 *
 * - 정부 기관 인장·문양을 흉내 내지 않는다. 글자와 이중 테두리만 쓴다.
 * - 가짜 기밀 등급 표시는 어디에도 쓰지 않는다.
 * - `href`를 주면 배지 전체가 새 탭으로 원문을 여는 링크가 된다. 버튼·링크 안에
 *   겹쳐 넣을 때는 `href`를 빼고 감싸는 쪽 클릭을 그대로 쓴다(링크 안에 링크를 두지 않는다).
 * - 모서리는 각지고(`rounded-none`) 색은 기존 팔레트(터미널 호박색 / 양피지 잉크 도장 붉은색)만 쓴다.
 */

const TONE = {
  dark: {
    border: "#f59e0b",
    stamp: "#f59e0b",
    ink: "#f1f5f9",
    meta: "#cbd5e1",
    dot: "#f59e0b",
  },
  parchment: {
    border: "#8E2A20",
    stamp: "#8E2A20",
    ink: "#141310",
    meta: "#5B4F3D",
    dot: "#8E2A20",
  },
} as const;

export type PrimaryRecordBadgeProps = {
  en: boolean;
  /** 발행 기관 이름. 비면 기관 이름 줄을 빼고 공개 원문 표기만 남긴다. */
  issuer?: string | null;
  /** 원문 주소. 값을 주면 배지 전체가 링크가 된다. */
  href?: string | null;
  /** dark=터미널 패널, parchment=양피지 사건 파일·A4 전보 */
  tone?: "dark" | "parchment";
  size?: "sm" | "md";
  authority?: PrimaryRecordAuthority;
  /** 기관 이름·공개 원문 보조 줄을 빼고 스탬프 문구만 찍는다 */
  compact?: boolean;
  className?: string;
};

export function PrimaryRecordBadge({
  en,
  issuer,
  href,
  tone = "dark",
  size = "sm",
  authority,
  compact = false,
  className = "",
}: PrimaryRecordBadgeProps) {
  const t = TONE[tone];
  const safeHref = href ? safeHttpUrl(href) : null;
  const issuerText = (issuer ?? "").trim();
  const publicLabel = en ? PRIMARY_RECORD_PUBLIC_LABEL.en : PRIMARY_RECORD_PUBLIC_LABEL.ko;

  const rootClass = `inline-flex max-w-full flex-col items-start rounded-none border-2 border-double font-mono uppercase leading-none ${
    size === "md" ? "px-2 py-1" : "px-1.5 py-0.5"
  } ${className}`;
  const rootStyle = { borderColor: t.border, color: t.ink, background: "transparent" } as const;

  const body = (
    <>
      <span className="flex items-center gap-1 whitespace-nowrap">
        <span aria-hidden className="inline-block h-1.5 w-1.5 shrink-0" style={{ background: t.dot }} />
        <span
          className={`font-bold tracking-[0.1em] ${size === "md" ? "text-caption" : "text-micro"}`}
          style={{ color: t.stamp }}
          data-primary-record-stamp
        >
          {PRIMARY_RECORD_STAMP_EN}
        </span>
      </span>
      {!en ? (
        <span
          className="mt-0.5 font-semibold tracking-[0.06em] text-micro"
          style={{ color: t.ink }}
          data-primary-record-stamp-ko
        >
          {PRIMARY_RECORD_STAMP_KO}
        </span>
      ) : null}
      {!compact ? (
        <span className="mt-0.5 flex max-w-full min-w-0 items-baseline gap-1 text-micro font-semibold normal-case">
          {issuerText ? (
            <>
              <span className="truncate" style={{ color: t.meta }} title={issuerText} data-primary-record-issuer>
                {issuerText}
              </span>
              <span aria-hidden className="shrink-0" style={{ color: t.border }}>
                ·
              </span>
            </>
          ) : null}
          <span className="shrink-0 tracking-[0.08em]" style={{ color: t.ink }} data-primary-record-public>
            {publicLabel}
          </span>
          {safeHref ? (
            <span aria-hidden className="shrink-0" style={{ color: t.border }}>
              ↗
            </span>
          ) : null}
        </span>
      ) : null}
    </>
  );

  if (safeHref) {
    return (
      <a
        href={safeHref}
        target="_blank"
        rel="noopener noreferrer"
        title={en ? `Open the original public record · ${issuerText || safeHref}` : `공개 원문 열기 · ${issuerText || safeHref}`}
        className={`${rootClass} transition-colors hover:brightness-110 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus`}
        style={rootStyle}
        data-primary-record-badge
        data-primary-record-authority={authority}
        data-primary-record-link="true"
      >
        {body}
      </a>
    );
  }

  return (
    <span
      title={issuerText || undefined}
      className={rootClass}
      style={rootStyle}
      data-primary-record-badge
      data-primary-record-authority={authority}
    >
      {body}
    </span>
  );
}
