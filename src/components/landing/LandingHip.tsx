"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { prefersReducedMotion } from "@/hooks/useReducedMotion";
import { pick } from "@/components/landing/landingCopy";
import { useLandingLanguage } from "@/lib/landingLanguage";

/**
 * 랜딩을 "힙하게" 만드는 조각들.
 *  - Grain: 화면 전체에 깔리는 필름 노이즈 + 아주 옅은 주사선
 *  - Magnetic: 버튼이 커서 쪽으로 끌려온다
 *  - StraitRail: 세로 스크롤을 가로 이동으로 바꿔 해협 카드를 한 장씩 넘긴다(고정 + 가로 스크롤)
 * 모두 CSS 변수·transform만 바꾼다. 동작 줄이기 설정이면 전부 멈추거나 일반 배치로 돌아간다.
 */

/** 문서 어디서 스크롤되든(랜딩 막 안의 스크롤 포함) 프레임마다 콜백을 부른다 */
export function useAnyScroll(cb: () => void) {
  const ref = useRef(cb);
  ref.current = cb;
  useEffect(() => {
    let raf = 0;
    const on = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        ref.current();
      });
    };
    document.addEventListener("scroll", on, { capture: true, passive: true });
    window.addEventListener("resize", on);
    on();
    return () => {
      document.removeEventListener("scroll", on, { capture: true });
      window.removeEventListener("resize", on);
      cancelAnimationFrame(raf);
    };
  }, []);
}

export function Grain() {
  return <div aria-hidden="true" className="landing-grain pointer-events-none fixed inset-[-12%]" />;
}

export function Magnetic({ children, strength = 0.3 }: { children: ReactNode; strength?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const onMove = (e: React.PointerEvent<HTMLSpanElement>) => {
    const el = ref.current;
    if (!el || e.pointerType !== "mouse") return;
    const r = el.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    el.style.transform = `translate3d(${dx * strength}px, ${dy * strength}px, 0)`;
  };
  const onLeave = () => {
    if (ref.current) ref.current.style.transform = "translate3d(0,0,0)";
  };
  return (
    <span
      ref={ref}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      className="inline-block transition-transform duration-300 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transform-none"
    >
      {children}
    </span>
  );
}

export type StraitCard = { slug: string; name: string; en: string; what: string; stat: string };

/**
 * 세로 스크롤 → 가로 이동. 섹션이 화면에 붙어 있는 동안 카드 줄이 왼쪽으로 밀려 간다.
 * 휴대폰·동작 줄이기에서는 그냥 가로로 넘겨 보는 목록이다.
 */
export function StraitRail({ cards, heading }: { cards: StraitCard[]; heading: ReactNode }) {
  const lang = useLandingLanguage();
  const outerRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [pin, setPin] = useState(false);
  const [p, setP] = useState(0);
  useEffect(() => {
    const ok = !prefersReducedMotion() && window.matchMedia("(min-width: 1024px)").matches;
    setPin(ok);
  }, []);
  useAnyScroll(() => {
    if (!pin) return;
    const el = outerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const vh = window.innerHeight || 1;
    const v = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - vh)));
    setP((prev) => (Math.abs(prev - v) < 0.002 ? prev : v));
  });
  const travel = () => {
    const t = trackRef.current;
    if (!t) return 0;
    return Math.max(0, t.scrollWidth - t.clientWidth);
  };
  return (
    <div ref={outerRef} style={{ height: pin ? `${100 + cards.length * 38}vh` : undefined }}>
      <div className={pin ? "sticky top-0 flex h-[100vh] flex-col justify-center overflow-hidden" : ""}>
        <div className="mx-auto w-full max-w-[1200px] px-6">{heading}</div>
        <div className="relative mt-10">
          <div
            ref={trackRef}
            className={`flex gap-5 px-6 ${pin ? "" : "snap-x snap-mandatory overflow-x-auto pb-4"} lg:px-[max(24px,calc((100vw-1200px)/2+24px))]`}
            style={pin ? { transform: `translate3d(${-p * travel()}px,0,0)` } : undefined}
          >
            {cards.map((c, i) => (
              <Link
                key={c.slug}
                href={`/chokepoints/${c.slug}`}
                data-reticle={pick(lang, "열기", "Open")}
                className="group relative flex h-[min(56vh,420px)] w-[min(78vw,380px)] flex-none snap-start flex-col justify-between overflow-hidden rounded-2xl border border-white/12 bg-[#0a141f] p-7 text-white no-underline transition-colors hover:border-[#f5c451]/70"
              >
                <span aria-hidden="true" className="landing-outline pointer-events-none absolute -bottom-8 -right-3 text-[170px] font-black leading-none opacity-30 transition-opacity group-hover:opacity-70">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="relative">
                  <span className="block text-sm font-semibold tracking-[0.12em] text-[#5eead4]">{c.en}</span>
                  <span className="mt-2 block text-[clamp(26px,2.6vw,34px)] font-black leading-tight">{c.name}</span>
                </span>
                <span className="relative">
                  <span className="block text-[17px] font-semibold text-[#f5c451]">{c.stat}</span>
                  <span className="mt-2 block text-[15px] leading-relaxed text-[#a3b3bf]">{c.what}</span>
                  <span className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-white">
                    {pick(lang, "전선 안내 열기", "Open the front brief")} <span aria-hidden="true" className="transition-transform group-hover:translate-x-1">→</span>
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </div>
        {pin ? (
          <div className="mx-auto mt-8 w-full max-w-[1200px] px-6">
            <div className="h-px w-full bg-white/10">
              <div className="h-px bg-[#f5c451]" style={{ width: `${p * 100}%` }} />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
