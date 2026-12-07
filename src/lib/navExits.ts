import type { LabelLanguage } from "@/lib/layerPrefs";

/**
 * 화면 사이를 잇는 출구 링크 — 지구본(`/`), 한국 시사점 브리핑(`/korea`), 랜딩(`/landing`).
 *
 * 2026-12-08에 확인한 막힌 동선:
 *  - `/korea` 로 들어가면 지구본으로도 랜딩으로도 나가는 링크가 없어 브라우저 뒤로 가기뿐이었다.
 *  - 지구본 상단 스트립에는 한국 시사점·소개로 가는 출구가 아예 없었다(랜딩 막을 한 번 닫으면 소개로 돌아갈 길이 없음).
 *  - 랜딩 상단의 한국 링크는 `hidden md:inline` 이라 390px 폰에서 보이지 않았다.
 *
 * 화면마다 버튼 생김새는 달라도 목적지는 같으므로, 주소와 이름을 여기 한 곳에 두고
 * 세 화면이 같은 것을 쓴다. 화면을 추가할 때도 이 표만 고치면 된다.
 *
 * 랜딩 → 지구본은 상단·히어로·하단의 '지구본 열기' 버튼(LandingOpenLink)이 이미 맡으므로
 * `landing` 목록에는 넣지 않는다.
 */
export type NavExitScreen = "globe" | "korea" | "landing";
export type NavExitTarget = "globe" | "korea" | "landing";

export type NavExitLink = {
  target: NavExitTarget;
  href: string;
  label: Record<LabelLanguage, string>;
  /** 글자 앞에 붙는 화살표(←). 화면 읽기 도구에는 읽히지 않게 aria-hidden으로 그린다. */
  arrow?: "start";
};

export const NAV_EXIT_LINKS: Record<NavExitScreen, NavExitLink[]> = {
  globe: [
    { target: "korea", href: "/korea", label: { ko: "한국 시사점", en: "Korea brief" } },
    { target: "landing", href: "/landing", label: { ko: "소개", en: "About" } },
  ],
  korea: [
    { target: "globe", href: "/", label: { ko: "지구본", en: "Globe" }, arrow: "start" },
    { target: "landing", href: "/landing", label: { ko: "소개 · 구독", en: "About · Subscribe" } },
  ],
  landing: [
    { target: "korea", href: "/korea", label: { ko: "한국 시사점", en: "Korea brief" } },
  ],
};

/** 출구 링크 묶음의 이름 — 화면 읽기 도구가 "다른 화면" 묶음으로 읽는다. */
export const NAV_EXIT_GROUP_LABEL: Record<NavExitScreen, Record<LabelLanguage, string>> = {
  globe: { ko: "다른 화면", en: "Other screens" },
  korea: { ko: "다른 화면으로 이동", en: "Go to another screen" },
  landing: { ko: "다른 화면", en: "Other screens" },
};

export function exitLabel(link: NavExitLink, lang: LabelLanguage): string {
  return link.label[lang];
}
