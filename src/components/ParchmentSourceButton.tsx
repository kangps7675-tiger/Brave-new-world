import { safeHttpUrl } from "@/lib/safeHttpUrl";

/**
 * 양피지 위 「원문 열기」/「Open Source」 버튼.
 *
 * 생 URL 글자를 없앤 자리에 매체명은 그대로 두고, 주소는 이 버튼의 href로만 연다.
 * http(s)가 아닌 주소는 그리지 않는다(`safeHttpUrl`).
 */
export type ParchmentSourceButtonProps = {
  href: string | null | undefined;
  en: boolean;
  /** parchment=양피지 종이 · terminal=흑요석 패널 · mobile-dark=모바일 어두운 화면 */
  tone?: "parchment" | "terminal" | "mobile-dark";
  /** 테스트·선택자가 구분하는 이름 (`data-parchment-source-button`) */
  source?: string;
  className?: string;
};

const TONE: Record<NonNullable<ParchmentSourceButtonProps["tone"]>, string> = {
  parchment:
    "inline-flex items-center gap-1 rounded-sm border border-[#8b6914]/45 bg-[#efe0b8] px-3 py-1 text-meta font-semibold text-[#3d2a18] shadow-sm transition hover:bg-[#f7ecd0]",
  terminal:
    "inline-flex items-center gap-1 rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 py-0.5 text-micro font-semibold text-cv-amberText transition-colors hover:border-cv-amber/45",
  "mobile-dark":
    "inline-flex items-center gap-1 rounded-lg border border-amber-300/40 bg-amber-500/15 px-3 py-1.5 text-meta font-semibold text-amber-100 transition hover:bg-amber-500/25",
};

export function ParchmentSourceButton({
  href,
  en,
  tone = "parchment",
  source,
  className = "",
}: ParchmentSourceButtonProps) {
  const safe = safeHttpUrl(href);
  if (!safe) return null;
  return (
    <a
      href={safe}
      target="_blank"
      rel="noopener noreferrer"
      className={`${TONE[tone]} ${className}`.trim()}
      data-parchment-source-button={source ?? "true"}
    >
      {en ? "Open Source" : "원문 열기"}
      <span aria-hidden>↗</span>
    </a>
  );
}
