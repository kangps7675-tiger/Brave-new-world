import Link from "next/link";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { NAV_EXIT_LINKS, exitLabel, type NavExitScreen } from "@/lib/navExits";

/**
 * 한 화면에서 다른 화면으로 나가는 출구 링크 묶음.
 *
 * 껍데기(래퍼) 없이 링크만 그린다 — 세 화면의 상단 바 생김새가 달라서
 * 감싸는 요소는 각 화면이 정하고, 여기서는 주소·문구·순서만 책임진다.
 * 어디를 눌렀는지 셀 수 있게 `data-nav-exit`(목적지)를 붙인다.
 */
export function ExitLinks({
  screen,
  lang,
  linkClassName,
}: {
  screen: NavExitScreen;
  lang: LabelLanguage;
  linkClassName: string;
}) {
  return (
    <>
      {NAV_EXIT_LINKS[screen].map((link) => (
        <Link
          key={link.target}
          href={link.href}
          className={linkClassName}
          data-nav-exit={link.target}
          data-nav-exit-from={screen}
        >
          {link.arrow === "start" ? <span aria-hidden="true">← </span> : null}
          {exitLabel(link, lang)}
        </Link>
      ))}
    </>
  );
}
