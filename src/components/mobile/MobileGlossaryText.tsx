"use client";

import { useMemo, useState } from "react";
import {
  annotateGlossary,
  glossaryCategoryLabel,
  glossaryLabel,
  glossaryMeaning,
  glossaryTerm,
  glossaryWhy,
} from "@/lib/mobileApp/glossary";
import { MobileGlossaryInlineChip } from "@/components/mobile/MobileGlossaryChip";
import { MT } from "@/components/mobile/mobileTerminal";

const INK = MT.text;
const BODY = MT.text2;
const MUTED = MT.text3;
const RULE = MT.line;
const CARD = MT.panel;
const GREEN = MT.up;

export type MobileGlossaryCardProps = {
  termId: string;
  en?: boolean;
  /** 카드 안에서 닫기 (펼친 자리를 다시 접는다) */
  onClose?: () => void;
};

/**
 * 펼친 뜻 한 장 — 이름, 한 줄 뜻, 내 생활·시장에 걸리는 이유.
 * 뜻은 사전(`glossary.ts`)에 있는 문장만 쓴다. 화면이 문장을 새로 짓지 않는다.
 */
export function MobileGlossaryCard({ termId, en = false, onClose }: MobileGlossaryCardProps) {
  const term = glossaryTerm(termId);
  if (!term) return null;
  const closeLabel = en ? "Close" : "닫기";
  return (
    <div
      data-mobile-glossary-card={term.id}
      className="rounded-[2px] border px-2.5 py-2"
      style={{ borderColor: RULE, background: CARD }}
    >
      <div className="flex items-baseline gap-1.5">
        <p className="min-w-0 text-caption font-bold" style={{ color: INK }}>
          {glossaryLabel(term, en)}
        </p>
        <span className="shrink-0 text-micro" style={{ color: MUTED }}>
          {glossaryCategoryLabel(term.category, en)}
        </span>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            title={closeLabel}
            className="tap-target ml-auto flex shrink-0 items-center justify-center text-micro leading-none"
            style={{ color: MUTED }}
          >
            ✕
          </button>
        ) : null}
      </div>
      <p className="mt-1 text-meta leading-relaxed" style={{ color: BODY }}>
        {glossaryMeaning(term, en)}
      </p>
      <p className="mt-1 flex gap-1.5 text-micro leading-relaxed" style={{ color: INK }}>
        <span className="shrink-0 font-semibold" style={{ color: GREEN }}>
          {en ? "For you" : "생활·시장"}
        </span>
        <span className="min-w-0">{glossaryWhy(term, en)}</span>
      </p>
    </div>
  );
}

export type MobileGlossaryTextProps = {
  /** 화면에 그대로 보일 문장 */
  text: string;
  en?: boolean;
  /** 본문 글자 크기·색 (문장이 놓이는 자리에 맞춘다) */
  className?: string;
  /** 끄면 칩 없이 글만 그린다 — 카드 안의 뜻처럼 이미 풀이 중인 문장에 쓴다 */
  link?: boolean;
};

/**
 * 문장 하나를 받아, 그 안의 어려운 말만 누를 수 있는 칩으로 바꾼다.
 * 누르면 문장 바로 아래에 뜻이 펼쳐지고, 검색 창으로 나가지 않는다.
 *
 * 다른 화면(사건 카드·내 나라)은 이 컴포넌트를 한 줄로 붙이면 된다:
 *   <MobileGlossaryText text={row.summary} en={en} className="text-meta" />
 *
 * 펼친 카드와 이 컴포넌트는 서로를 부르므로 한 파일에 둔다 — 파일을 나누면
 * 순환 import가 되어 빌드가 흔들린다.
 */
export function MobileGlossaryText({
  text,
  en = false,
  className = "text-meta leading-relaxed",
  link = true,
}: MobileGlossaryTextProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const segments = useMemo(
    () => (link ? annotateGlossary(text) : text ? [{ kind: "text" as const, text }] : []),
    [text, link],
  );

  return (
    <div data-mobile-glossary-text className="min-w-0">
      <p className={className} style={{ color: BODY }}>
        {segments.map((segment, i) =>
          segment.kind === "term" ? (
            <MobileGlossaryInlineChip
              key={`${segment.termId}-${i}`}
              termId={segment.termId}
              label={segment.text}
              expanded={openId === segment.termId}
              onPress={() => setOpenId(openId === segment.termId ? null : segment.termId)}
            />
          ) : (
            <span key={`text-${i}`}>{segment.text}</span>
          ),
        )}
      </p>
      {openId ? (
        <div className="mt-1.5">
          <MobileGlossaryCard termId={openId} en={en} onClose={() => setOpenId(null)} />
        </div>
      ) : null}
    </div>
  );
}

export default MobileGlossaryText;
