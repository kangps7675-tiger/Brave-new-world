import type { LabelLanguage } from "@/lib/layerPrefs";

/**
 * 화면 사이를 잇는 출구 링크 — 지구본(`/`), 한국 시사점 브리핑(`/korea`), 랜딩(`/landing`),
 * 그리고 보조 페이지들(`/strikes`, `/missile-tracker`, `/chokepoints`, `/chokepoints/[slug]`, `/investigate`).
 *
 * 2026-12-08에 확인한 막힌 동선:
 *  - `/korea` 로 들어가면 지구본으로도 랜딩으로도 나가는 링크가 없어 브라우저 뒤로 가기뿐이었다.
 *  - 지구본 상단 스트립에는 한국 시사점·랜딩으로 가는 출구가 아예 없었다(랜딩 막을 한 번 닫으면 돌아갈 길이 없음).
 *  - 랜딩 상단의 한국 링크는 `hidden md:inline` 이라 390px 폰에서 보이지 않았다.
 *  - 보조 페이지(피격 확인·미사일 추적·초크포인트·기사 확인)는 지구본으로만 돌아갈 수 있어,
 *    검색으로 들어온 사람이 한국 시사점·랜딩으로 건너갈 길이 없었다.
 *
 * 화면마다 버튼 생김새는 달라도 목적지는 같으므로, 주소와 이름을 여기 한 곳에 두고
 * 각 화면이 같은 것을 쓴다. 화면을 추가할 때도 이 표만 고치면 된다.
 *
 * 랜딩 → 지구본은 상단·히어로·하단의 '지구본 열기' 버튼(LandingOpenLink)이 이미 맡으므로
 * `landing` 목록에는 넣지 않는다.
 */
export type NavExitScreen =
  | "globe"
  | "korea"
  | "landing"
  | "strikes"
  | "missile"
  | "chokepoints"
  | "chokepoint"
  | "investigate"
  | "leadership";
export type NavExitTarget = "globe" | "korea" | "landing";

export type NavExitLink = {
  target: NavExitTarget;
  href: string;
  label: Record<LabelLanguage, string>;
  /**
   * `exit` — 앱 화면 밖(랜딩)으로 나가는 문. 화면마다 버튼 생김새가 달라도
   * 이 문만은 눈에 띄게 그리려고 표시를 따로 단다.
   */
  kind?: "exit";
  /** 글자 앞에 붙는 화살표(←). 화면 읽기 도구에는 읽히지 않게 aria-hidden으로 그린다. */
  arrow?: "start";
};

/**
 * 랜딩(`/landing`)으로 나가는 문의 이름.
 *
 * 2026-12-08 사용자 지적: 지구본에서 랜딩으로 나가는 버튼이 `소개`라서 무엇을 하는 버튼인지
 * 알 수 없다("그러면 몰라. 나가기 버튼으로 바꿔"). 앱 화면에서 보면 랜딩은 옆 화면이 아니라
 * 밖이고, 누르면 지금 보던 지도·브리핑을 떠난다. 그래서 지구본·한국 시사점·폰 화면이
 * 모두 같은 이름 `나가기`를 쓴다. 랜딩 자체가 무엇인지는 그 페이지가 첫 줄에서 설명한다.
 */
export const LANDING_EXIT_LABEL: Record<LabelLanguage, string> = { ko: "나가기", en: "Exit" };

/**
 * `지구본` 버튼이 가리키는 주소.
 *
 * 2026-12-09 사용자 지적: 조직도·한국 시사점 같은 보조 페이지에서 `지구본`을 누르면
 * `/`의 소개 막(LandingCurtain)이 다시 덮여 `나가기`로 간 화면처럼 보였다.
 * 지구본으로 돌아가려고 누른 버튼이면 소개부터 볼 이유가 없다. `enter=1`을 붙여
 * 막을 건너뛰고 지도가 바로 열리게 한다. `나가기`(`/landing`)는 그대로 소개로 간다.
 */
export const GLOBE_ENTER_HREF = "/?enter=1";

/** 랜딩으로 나가는 링크 한 벌 — 화면마다 생김새만 다르고 주소·이름은 같다 */
function landingExit(arrow?: "start"): NavExitLink {
  return {
    target: "landing",
    href: "/landing",
    label: LANDING_EXIT_LABEL,
    kind: "exit",
    ...(arrow ? { arrow } : {}),
  };
}

/** 보조 페이지에서 공통으로 쓰는 두 출구 — 한국 시사점과 랜딩으로 나가는 링크 */
const KOREA_AND_ABOUT: NavExitLink[] = [
  { target: "korea", href: "/korea", label: { ko: "한국 시사점", en: "Korea brief" } },
  landingExit(),
];

export const NAV_EXIT_LINKS: Record<NavExitScreen, NavExitLink[]> = {
  globe: [
    { target: "korea", href: "/korea", label: { ko: "한국 시사점", en: "Korea brief" } },
    landingExit("start"),
  ],
  korea: [
    { target: "globe", href: GLOBE_ENTER_HREF, label: { ko: "지구본", en: "Globe" }, arrow: "start" },
    landingExit(),
  ],
  landing: [
    { target: "korea", href: "/korea", label: { ko: "한국 시사점", en: "Korea brief" } },
  ],
  // 보조 페이지 — 지구본으로 돌아가는 링크는 각 화면이 이미 갖고 있어서(브레드크럼·뒤로 가기)
  // 여기서는 다른 두 목적지만 둔다. 같은 목적지를 두 번 그리지 않는다.
  strikes: KOREA_AND_ABOUT,
  missile: KOREA_AND_ABOUT,
  chokepoints: KOREA_AND_ABOUT,
  chokepoint: KOREA_AND_ABOUT,
  investigate: KOREA_AND_ABOUT,
  leadership: KOREA_AND_ABOUT,
};

/** 출구 링크 묶음의 이름 — 화면 읽기 도구가 "다른 화면" 묶음으로 읽는다. */
export const NAV_EXIT_GROUP_LABEL: Record<NavExitScreen, Record<LabelLanguage, string>> = {
  globe: { ko: "다른 화면", en: "Other screens" },
  korea: { ko: "다른 화면으로 이동", en: "Go to another screen" },
  landing: { ko: "다른 화면", en: "Other screens" },
  strikes: { ko: "다른 화면", en: "Other screens" },
  missile: { ko: "다른 화면", en: "Other screens" },
  chokepoints: { ko: "다른 화면", en: "Other screens" },
  chokepoint: { ko: "다른 화면", en: "Other screens" },
  investigate: { ko: "다른 화면", en: "Other screens" },
  leadership: { ko: "다른 화면", en: "Other screens" },
};

export function exitLabel(link: NavExitLink, lang: LabelLanguage): string {
  return link.label[lang];
}
