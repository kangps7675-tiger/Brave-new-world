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
  omitKorea = false,
  omitExit = false,
  onlyExit = false,
}: {
  screen: NavExitScreen;
  lang: LabelLanguage;
  linkClassName: string;
  exitLinkClassName?: string;
  /**
   * 한국 시사점(`/korea`) 링크를 빼고 그린다.
   * 영어 화면(`?lang=en`)의 지구본 상단 바는 한국어 서비스로 가는 문을 늘 펼쳐 두지 않고,
   * 같은 문을 「메뉴」 안으로 옮겨 시선을 속보·검색에 남긴다(2026-12-13).
   */
  omitKorea?: boolean;
  /** 랜딩으로 나가는 문(`나가기`)을 빼고 그린다. 같은 문을 따로 꺼내 둔 화면에서 두 번 그리지 않으려는 것이다. */
  omitExit?: boolean;
  /** 랜딩으로 나가는 문(`나가기`)만 그린다. 지구본 상단 줄이 메뉴 밖에 이 문만 꺼내 둘 때 쓴다. */
  onlyExit?: boolean;
}) {
  const links = NAV_EXIT_LINKS[screen].filter(
    (link) =>
      !(omitKorea && link.target === "korea") &&
      !(omitExit && link.kind === "exit") &&
      !(onlyExit && link.kind !== "exit"),
  );
  return (
    <>
      {links.map((link) => {
        const isExit = link.kind === "exit";
        // 나가기는 문서를 새로 연다. 지구본(`/?enter=1`)에서 `/`로 클라이언트 이동하면
        // 부트 로더가 다시 마운트되지 않아 첫 화면 랜딩이 뜨지 않는다.
        const Anchor = isExit ? "a" : Link;
        return (
          <Anchor
            key={link.target}
            href={link.href}
            className={isExit && exitLinkClassName ? exitLinkClassName : linkClassName}
            data-nav-exit={link.target}
            data-nav-exit-from={screen}
            data-nav-exit-kind={link.kind}
          >
            {link.arrow === "start" ? <span aria-hidden="true">← </span> : null}
            {exitLabel(link, lang)}
          </Anchor>
        );
      })}
    </>
  );
}
