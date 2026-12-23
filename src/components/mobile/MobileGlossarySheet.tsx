"use client";

import { useEffect, useState } from "react";
import {
  GLOSSARY_CATEGORIES,
  GLOSSARY_TERMS,
  glossaryCategoryLabel,
  glossaryLabel,
  searchGlossary,
  type GlossaryCategory,
} from "@/lib/mobileApp/glossary";
import { MobileGlossaryCard } from "@/components/mobile/MobileGlossaryText";
import { useDialog } from "@/hooks/useDialog";
import { zc } from "@/lib/uiStack";
import { MT } from "@/components/mobile/mobileTerminal";

const PAPER = MT.bg;
const CARD = MT.panel;
const INK = MT.text;
const BODY = MT.text2;
const MUTED = MT.text3;
const RULE = MT.line;

export type MobileGlossarySheetProps = {
  open: boolean;
  onClose: () => void;
  en?: boolean;
};

/**
 * 지정학 용어 사전 — 스무 개를 한 화면에서 찾아본다.
 *
 * 바깥으로 나가지 않는 것이 이 화면의 목적이라, 찾기와 갈래(바다·군사·법·자료)를
 * 위에 두고 목록은 아래에서 스크롤한다. 항목을 누르면 목록 안에서 그 자리에
 * 뜻이 펼쳐진다. 닫기는 위의 ✕, 바깥 어두운 곳, Escape 세 가지.
 */
export function MobileGlossarySheet({ open, onClose, en = false }: MobileGlossarySheetProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<GlossaryCategory | "all">("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const ref = useDialog<HTMLDivElement>({
    open,
    onClose,
    initialFocus: "[data-mobile-glossary-search]",
  });

  /* 시트가 떠 있는 동안 뒤 화면이 같이 스크롤되지 않게 한다 */
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  const rows = searchGlossary(query, category === "all" ? undefined : category);
  const title = en ? "Geopolitics glossary" : "지정학 용어 사전";
  const closeLabel = en ? "Close" : "닫기";

  return (
    <div
      className={`fixed inset-0 flex flex-col justify-end ${zc("panelScrim")}`}
      style={{ background: "rgba(2,4,10,0.72)" }}
    >
      <button
        type="button"
        aria-label={closeLabel}
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 cursor-default"
      />

      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-mobile-glossary-sheet
        className={`relative ${zc("panel")} flex max-h-[88dvh] flex-col rounded-t-[4px] border-t`}
        style={{ background: PAPER, borderColor: RULE, paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        <header className="flex shrink-0 items-center gap-2 border-b px-3 pb-2 pt-2" style={{ borderColor: RULE }}>
          <h2 className="min-w-0 font-mono text-micro font-bold uppercase tracking-[0.14em]" style={{ color: MT.amber }}>
            {title}
          </h2>
          <span className="shrink-0 text-micro tabular-nums" style={{ color: MUTED }}>
            {GLOSSARY_TERMS.length}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            title={closeLabel}
            className="tap-target ml-auto flex shrink-0 items-center justify-center text-caption leading-none"
            style={{ color: INK }}
          >
            ✕
          </button>
        </header>

        <div className="shrink-0 px-3 pt-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            data-mobile-glossary-search
            placeholder={en ? "Find a term" : "용어 찾기"}
            aria-label={en ? "Find a term" : "용어 찾기"}
            className="w-full rounded-[2px] border px-2 py-1.5 text-meta placeholder:text-slate-500"
            style={{ borderColor: RULE, background: CARD, color: INK }}
          />
          <div className="mt-1.5 flex gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setCategory("all")}
              aria-pressed={category === "all"}
              className="flex min-h-[44px] shrink-0 items-center rounded-[2px] border px-2 text-micro font-semibold"
              style={{
                borderColor: category === "all" ? "rgba(245,158,11,0.7)" : RULE,
                background: category === "all" ? MT.amberWash : "transparent",
                color: category === "all" ? MT.amber : MUTED,
              }}
            >
              {en ? "All" : "전체"}
            </button>
            {GLOSSARY_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                aria-pressed={category === c.id}
                className="flex min-h-[44px] shrink-0 items-center rounded-[2px] border px-2 text-micro font-semibold"
                style={{
                  borderColor: category === c.id ? "rgba(245,158,11,0.7)" : RULE,
                  background: category === c.id ? MT.amberWash : "transparent",
                  color: category === c.id ? MT.amber : MUTED,
                }}
              >
                {en ? c.en : c.ko}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {rows.length === 0 ? (
            <p className="px-3 py-4 text-micro leading-relaxed" style={{ color: BODY }}>
              {en ? "No term matches this word." : "찾는 용어가 없습니다. 다른 말로 쳐 보세요."}
            </p>
          ) : (
            <ul>
              {rows.map((term) => {
                const expanded = openId === term.id;
                return (
                  <li key={term.id} className="border-t first:border-t-0" style={{ borderColor: RULE }}>
                    <button
                      type="button"
                      onClick={() => setOpenId(expanded ? null : term.id)}
                      aria-expanded={expanded}
                      data-mobile-glossary-row={term.id}
                      className="flex min-h-[44px] w-full items-baseline gap-2 px-3 py-2.5 text-left active:bg-cv-termLine/40 motion-reduce:transition-none"
                    >
                      <span className="min-w-0 flex-1 text-caption font-semibold" style={{ color: INK }}>
                        {glossaryLabel(term, en)}
                      </span>
                      <span className="shrink-0 text-micro" style={{ color: MUTED }}>
                        {glossaryCategoryLabel(term.category, en)}
                      </span>
                      <span aria-hidden className="shrink-0 text-caption" style={{ color: MUTED }}>
                        {expanded ? "−" : "+"}
                      </span>
                    </button>
                    {expanded ? (
                      <div className="px-3 pb-2.5">
                        <MobileGlossaryCard termId={term.id} en={en} onClose={() => setOpenId(null)} />
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <p className="shrink-0 border-t px-3 py-2 text-micro leading-relaxed" style={{ borderColor: RULE, color: MUTED }}>
          {en
            ? "Meanings are written for this screen. Numbers appear only where they were checked."
            : "뜻은 이 화면을 위해 쓴 것입니다. 확인하지 않은 수치는 적지 않았습니다."}
        </p>
      </div>
    </div>
  );
}

export default MobileGlossarySheet;
