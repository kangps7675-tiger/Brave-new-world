import Link from "next/link";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { NAV_EXIT_LINKS, exitLabel, type NavExitScreen } from "@/lib/navExits";

/**
 * 한 화면에서 다른 화면으로 나가는 출구 링크 묶음.
 *
 * 껍데기(래퍼) 없이 링크만 그린다 — 세 화면의 상단 바 생김새가 달라서
 * 감싸는 요소는 각 화면이 정하고, 여기서는 주소·문구·순서만 책임진다.
 * 어디를 눌렀는지 셀 수 있게 `data-nav-exit`(목적지)를 붙인다.
 *
 * `exitLinkClassName`은 랜딩으로 나가는 문(`나가기`)에만 쓰는 클래스다. 이 프로젝트에는
 * 클래스를 합쳐 주는 도구(tailwind-merge)가 없어서 같은 속성을 두 번 쓰면 어느 것이 이길지
 * 파일 순서에 달린다. 그래서 붙이지 않고 **통째로 바꿔** 쓴다 — 넘길 때는 기본과 겹치지 않는
 * 완전한 클래스를 넘긴다.
 */
export function ExitLinks({
  screen,
  lang,
  linkClassName,
  exitLinkClassName,
}: {
  screen: NavExitScreen;
  lang: LabelLanguage;
  linkClassName: string;
  exitLinkClassName?: string;
}) {
  return (
    <>
      {NAV_EXIT_LINKS[screen].map((link) => {
        const isExit = link.kind === "exit";
        return (
          <Link
            key={link.target}
            href={link.href}
            className={isExit && exitLinkClassName ? exitLinkClassName : linkClassName}
            data-nav-exit={link.target}
            data-nav-exit-from={screen}
            data-nav-exit-kind={link.kind}
          >
            {link.arrow === "start" ? <span aria-hidden="true">← </span> : null}
            {exitLabel(link, lang)}
          </Link>
        );
      })}
    </>
  );
}
