/**
 * 검증된 공식 생중계·발표 시간 창 — 유튜브 미니 플레이어 자동 확대가 쓰는 유일한 일정 자료.
 *
 * 자료 출처
 *  - 날짜: `src/lib/announcementCalendar.ts` — 연준·ECB·BOJ·OPEC+·BLS·BEA 공식 페이지에서 확인한
 *    발표일(각 파일 머리말에 출처 URL·확인일이 적혀 있다).
 *  - 시각(공식 원문에서 확인):
 *    · 연준(FOMC): 정책성명 14:00 ET·의장 기자회견 14:30 ET (federalreserve.gov 2027년 일정 발표문
 *      https://www.federalreserve.gov/newsevents/pressreleases/monetary20250905a.htm ,
 *      「The Committee releases a policy statement at 2 p.m. Eastern Time ... the Chair holds a news
 *      conference at 2:30 p.m. Eastern Time the same day」). 회견 시작 14:30 ET가 공식 확인값이고
 *      종료 시각은 공식 명시가 없어, 성명·회견이 도는 넉넉한 창으로 14:00–16:00 ET를 쓴다.
 *    · ECB: 통화정책 결정 14:15 CET·기자회견 14:45 CET (ecb.europa.eu 2022-06-27 보도자료
 *      https://www.ecb.europa.eu/press/pr/date/2022/html/ecb.pr220627~73acedf868.en.html ,
 *      https://www.ecb.europa.eu/press/press_conference/html/index.en.html 「14:45 CET」).
 *      결정 발표 14:15부터 회견이 도는 16:00 CET까지를 창으로 쓴다.
 *
 * 이 파일에 넣지 않은 것(검증된 생중계 시간 창이 없어서 — 지어내지 않는다)
 *  - BOJ: 결정 시각을 사전에 확정해 공표하지 않는다(「대체로 11시~12시 전후」).
 *  - CPI·NFP·PCE: 지표 발표(데이터 릴리즈)이지 생중계 브리핑이 아니다.
 *  - OPEC+ 각료회의: 공식 생중계 시간 창을 확인한 자료가 없다.
 *  - 미 국무부·국방부·백악관·UN 정례 브리핑: 저장소에는 기자회견 «예고 일정» 소스가 아직 없다
 *    (officialDocs 는 이미 발표된 문서 피드만 있다). 연동되면 이 배열에
 *    `sourceType: "diplomacy" | "defense" | "government" | "international_org"` 로 잇기만 하면
 *    `shouldAutoExpandBroadcast` 가 그대로 판정한다(코드 변경 불필요).
 */

import { ANNOUNCEMENT_CALENDAR, type AnnouncementKind } from "@/lib/announcementCalendar";
import {
  zonedWallTimeToUtcMs,
  type OfficialBroadcastEvent,
} from "@/lib/broadcastAutoExpand";

type VerifiedBriefingWindow = {
  /** 현지 시간대 (IANA) */
  timeZone: string;
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
  category: string;
  titleKo: string;
  titleEn: string;
  sourceUrl: string;
};

const VERIFIED_BRIEFING_WINDOWS: Partial<Record<AnnouncementKind, VerifiedBriefingWindow>> = {
  fomc: {
    timeZone: "America/New_York",
    startHour: 14,
    startMinute: 0,
    endHour: 16,
    endMinute: 0,
    category: "monetary_policy_briefing",
    titleKo: "FOMC 금리 결정·기자회견",
    titleEn: "FOMC rate decision & press conference",
    sourceUrl: "https://www.federalreserve.gov/newsevents/pressreleases/monetary20250905a.htm",
  },
  ecb: {
    timeZone: "Europe/Berlin",
    startHour: 14,
    startMinute: 15,
    endHour: 16,
    endMinute: 0,
    category: "monetary_policy_briefing",
    titleKo: "ECB 금리 결정·기자회견",
    titleEn: "ECB rate decision & press conference",
    sourceUrl: "https://www.ecb.europa.eu/press/pr/date/2022/html/ecb.pr220627~73acedf868.en.html",
  },
};

/** 검증된 공식 생중계·발표 시간 창 전체 (announcementCalendar 날짜 × 공식 시각) */
export const OFFICIAL_LIVE_BRIEFINGS: readonly OfficialBroadcastEvent[] = ANNOUNCEMENT_CALENDAR.flatMap(
  (ev) => {
    const w = VERIFIED_BRIEFING_WINDOWS[ev.kind];
    if (!w) return [];
    const windowStartMs = zonedWallTimeToUtcMs(ev.date, w.startHour, w.startMinute, w.timeZone);
    const windowEndMs = zonedWallTimeToUtcMs(ev.date, w.endHour, w.endMinute, w.timeZone);
    if (!Number.isFinite(windowStartMs) || !Number.isFinite(windowEndMs)) return [];
    const row: OfficialBroadcastEvent = {
      id: `official-live:${ev.id}`,
      sourceType: "central_bank",
      category: w.category,
      importance: "tier1",
      titleKo: w.titleKo,
      titleEn: w.titleEn,
      windowStartMs,
      windowEndMs,
      sourceUrl: w.sourceUrl,
    };
    return [row];
  },
);
