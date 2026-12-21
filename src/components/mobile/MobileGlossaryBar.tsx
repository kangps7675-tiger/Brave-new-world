"use client";

import { useState } from "react";
import {
  FEATURED_GLOSSARY_IDS,
  GLOSSARY_TERMS,
} from "@/lib/mobileApp/glossary";
import { MobileGlossaryChip } from "@/components/mobile/MobileGlossaryChip";
import { MobileGlossaryCard } from "@/components/mobile/MobileGlossaryText";
import { MT } from "@/components/mobile/mobileTerminal";

const INK = MT.text;
const BODY = MT.text2;
const MUTED = MT.text3;
const RULE = MT.line;

export type MobileGlossaryBarProps = {
  en: boolean;
  /** 먼저 놓을 용어. 비우면 더보기 기본 다섯 개 */
  ids?: readonly string[];
  /** 「모두 보기」 — 부르는 쪽이 전체 사전(MobileGlossarySheet)을 연다 */
  onOpenAll: () => void;
};

/**
 * 「더보기」의 용어 줄 — 속보에서 가장 자주 만나는 말 몇 개를 칩으로 놓고,
 * 누르면 그 자리에서 뜻이 펼쳐진다. 스무 개를 다 펼쳐 두면 읽을 것이 없어지므로
 * 다섯 개만 두고 나머지는 전체 사전으로 넘긴다.
 */
export function MobileGlossaryBar({ en, ids = FEATURED_GLOSSARY_IDS, onOpenAll }: MobileGlossaryBarProps) {
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="px-3 pb-3 pt-2.5" data-mobile-glossary-bar>
      <div className="flex items-baseline gap-2">
        <h2 className="font-mono text-micro font-bold uppercase tracking-[0.14em]" style={{ color: MT.amber }}>
          {en ? "Quick glossary" : "지정학 용어 빠른 사전"}
        </h2>
        <span className="text-micro tabular-nums" style={{ color: MUTED }}>
          {GLOSSARY_TERMS.length}
        </span>
      </div>
      <p className="mt-1 text-micro leading-relaxed" style={{ color: BODY }}>
        {en
          ? "Tap a word to read what it means, without leaving the screen."
          : "모르는 말을 누르면 화면을 떠나지 않고 뜻과 이유가 펼쳐집니다."}
      </p>

      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {ids.map((id) => (
          <MobileGlossaryChip
            key={id}
            termId={id}
            en={en}
            expanded={openId === id}
            onPress={() => setOpenId(openId === id ? null : id)}
          />
        ))}
      </div>

      {openId ? (
        <div className="mt-1.5">
          <MobileGlossaryCard termId={openId} en={en} onClose={() => setOpenId(null)} />
        </div>
      ) : null}

      <button
        type="button"
        onClick={onOpenAll}
        data-mobile-glossary-open-all
        className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-1 rounded-[2px] border text-micro font-semibold active:bg-cv-termLine/40 motion-reduce:transition-none"
        style={{ borderColor: RULE, color: INK }}
      >
        {en ? `All ${GLOSSARY_TERMS.length} terms` : `용어 ${GLOSSARY_TERMS.length}개 모두 보기`}
        <span aria-hidden>→</span>
      </button>
    </div>
  );
}

export default MobileGlossaryBar;
