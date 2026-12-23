"use client";

import { glossaryChipLabel, glossaryTerm } from "@/lib/mobileApp/glossary";
import { MT } from "@/components/mobile/mobileTerminal";

const INK = MT.text;
const MUTED = MT.text3;
const RULE = MT.line;
const CARD = MT.panel;

export type MobileGlossaryChipProps = {
  termId: string;
  en?: boolean;
  /** 지금 이 용어의 뜻이 펼쳐져 있는가 */
  expanded?: boolean;
  onPress: () => void;
};

/**
 * 용어 칩 한 개. 누르면 펼침 표시가 바뀌고, 펼친 내용은 부르는 쪽이 바로 아래에 놓는다.
 * 뜻은 카드가 들고 있으므로 칩은 「무엇을 눌렀는지」만 알린다.
 */
export function MobileGlossaryChip({ termId, en = false, expanded = false, onPress }: MobileGlossaryChipProps) {
  const term = glossaryTerm(termId);
  if (!term) return null;
  return (
    <button
      type="button"
      onClick={onPress}
      aria-expanded={expanded}
      data-mobile-glossary-chip={term.id}
      className="inline-flex min-h-[44px] items-center gap-1 rounded-[2px] border px-2 text-micro font-semibold transition-colors active:bg-cv-termLine/40 motion-reduce:transition-none"
      style={{
        borderColor: expanded ? "rgba(245,158,11,0.7)" : RULE,
        background: expanded ? MT.amberWash : CARD,
        color: expanded ? MT.amber : INK,
      }}
    >
      <span>{glossaryChipLabel(term, en)}</span>
      <span aria-hidden style={{ color: expanded ? MT.amber : MUTED }}>
        {expanded ? "−" : "+"}
      </span>
    </button>
  );
}

export type MobileGlossaryInlineChipProps = {
  termId: string;
  /** 원문에 적힌 그대로 — 대소문자를 바꾸지 않는다 */
  label: string;
  expanded?: boolean;
  onPress: () => void;
};

/**
 * 문장 속에 끼워 넣는 칩. 동그란 테두리를 두르면 줄 높이가 흔들려서,
 * 점선 밑줄로 「여기를 누르면 풀이가 있다」만 표시한다.
 */
export function MobileGlossaryInlineChip({
  termId,
  label,
  expanded = false,
  onPress,
}: MobileGlossaryInlineChipProps) {
  return (
    <button
      type="button"
      onClick={onPress}
      aria-expanded={expanded}
      data-mobile-glossary-inline={termId}
      className="inline-block rounded-[2px] px-1 py-1 -my-1 font-semibold underline decoration-dotted decoration-1 underline-offset-2"
      style={{ color: MT.amber, background: expanded ? MT.amberWash : "transparent" }}
    >
      {label}
    </button>
  );
}

export default MobileGlossaryChip;
