"use client";

import Link from "next/link";
import { pick } from "@/components/landing/landingCopy";
import { useLandingLanguage } from "@/lib/landingLanguage";
import { GLOBE_ENTER_HREF } from "@/lib/navExits";

/** 1번 시안 라이트 카드 — #0f172a 잉크 · #e2e8f0 테두리 · #64748b 흐린 글자 · 강조는 진한 호박 */
const INK = "#0F172A";
const SUB = "#334155";
const LINE = "#E2E8F0";
const MUTE = "#64748B";
const ACCENT = "#B45309";
const HEAD = "#02040A";

type Copy = {
  title: string;
  body: string;
  /** 확인된 경우에만 보여 주는 「한 통에 담기는 것」 */
  items?: string[];
  note?: string;
};

const COPY: Record<string, { ko: Copy; en: Copy }> = {
  confirmed: {
    ko: {
      title: "구독이 확인되었습니다",
      body: "확인해 주신 주소로 고르신 메일을 한 통씩 보내 드립니다. 심층 보고서를 신청하셨다면 고른 분야의 보고서도 이어서 도착합니다. 내일 아침 7시(한국시간)부터는 매일 브리핑이 정해진 일정대로 옵니다. 확인 버튼을 누른 주소로만 보냅니다.",
      items: [
        "예측시장 24시간 급변 — 폴리마켓·칼시에서 확률이 가장 크게 움직인 3건과 그 이유 한 줄",
        "선행 물리·매크로 신호 — 해협 통과량, 유럽 가스 저장고·전력 도매가, 미국 순유동성·채권 변동성(MOVE)·국채 입찰",
        "1차 공식 원문 — 국방부·재무부(OFAC)·산업안보국(BIS)·유엔 안보리·IAEA 문서와 A4 전보 링크",
        "전선별 새 소식과 한국에 미치는 시사점 · 실시간 호가창·고래 알림 터미널로 가는 버튼",
      ],
      note: "매일 아침 한 번씩만 보냅니다. 언제든 메일 맨 아래 「수신 해지」 한 번으로 그칠 수 있습니다.",
    },
    en: {
      title: "You're subscribed",
      body: "What you picked is on its way now — the briefing, and one in-depth report per topic you chose. From tomorrow the daily briefing arrives at 7 a.m. KST, to this address only.",
      items: [
        "Polymarket / Kalshi 24-hour top movers — the three biggest probability swings with a one-line cause each",
        "Leading physical & macro signals — chokepoint transits, EU gas storage and power prices, US net liquidity, MOVE and Treasury auctions",
        "First-party official dispatches — DoD, OFAC, BIS, UN Security Council and IAEA records with the A4 dispatch link",
        "Front-by-front news, what it means for Korea, and a button into the live order book & whale alerts terminal",
      ],
      note: "One email a day, no more. One click on “Unsubscribe” at the bottom of any email stops it.",
    },
  },
  "confirmed-deep": {
    ko: {
      title: "심층 보고서 신청이 확인되었습니다",
      body: "확인해 주신 주소로 고르신 분야의 보고서를 한 통씩 바로 보내 드립니다. 그 뒤로는 고른 분야의 요일마다 한 통씩 갑니다. 모닝 브리핑은 신청하지 않으셨으니 가지 않습니다.",
      note: "보고서마다 맨 아래에 「심층 보고서만 해지」가 있습니다. 모닝 브리핑은 랜딩에서 따로 신청합니다.",
    },
    en: {
      title: "Your in-depth reports are confirmed",
      body: "One report per topic you picked is on its way now, and after that one on the weekday of each topic. The morning briefing was not requested, so it does not come.",
      note: "Every report carries “Unsubscribe from in-depth reports only” at the bottom. The morning briefing is requested separately on the landing page.",
    },
  },
  unsubscribed: {
    ko: {
      title: "수신을 해지했습니다",
      body: "더 이상 메일이 가지 않습니다.",
      note: "다시 받으려면 같은 주소로 신청하고, 메일의 확인 버튼을 누르면 됩니다.",
    },
    en: {
      title: "You have unsubscribed",
      body: "No further emails will be sent.",
      note: "To start again, subscribe with the same address and press the button in the confirmation email.",
    },
  },
  "unsubscribed-deep": {
    ko: {
      title: "심층 보고서 수신을 해지했습니다",
      body: "심층 보고서는 더 이상 가지 않습니다. 매일 아침 브리핑은 따로라서 그대로 옵니다.",
      note: "브리핑도 그치려면 브리핑 메일 맨 아래 「수신 해지」를 누르세요. 다시 받으려면 랜딩에서 심층 보고서를 다시 신청하면 됩니다.",
    },
    en: {
      title: "You have unsubscribed from in-depth reports",
      body: "No more in-depth reports will be sent. The daily briefing is separate and keeps coming.",
      note: "To stop the briefing too, use “Unsubscribe” at the bottom of a briefing email. To restart the reports, request them again on the landing page.",
    },
  },
  invalid: {
    ko: {
      title: "링크가 유효하지 않습니다",
      body: "이미 확인했거나 주소가 바뀌었을 수 있습니다.",
      note: "브리핑은 받고 있는데 이 화면이 보인다면, 구독은 그대로입니다.",
    },
    en: {
      title: "This link is not valid",
      body: "It may already have been used, or the address may have changed.",
      note: "If you are still receiving the briefing, your subscription is unchanged.",
    },
  },
  error: {
    ko: {
      title: "일시적인 서버 오류로 확인을 마치지 못했습니다",
      body: "잠시 뒤 같은 링크를 다시 열어 주세요.",
    },
    en: {
      title: "A temporary server error stopped the confirmation",
      body: "Please open the same link again in a moment.",
    },
  },
};

export function EmailDoneCopy({ result }: { result?: string }) {
  const lang = useLandingLanguage();
  const row = COPY[result ?? ""] ?? COPY.invalid!;
  const copy = row[lang];
  return (
    <>
      <p className="font-mono text-micro font-bold uppercase tracking-[0.14em]" style={{ color: ACCENT }}>
        {pick(lang, "이메일 구독", "Email subscription")}
      </p>
      <h1 className="mt-1 text-2xl font-bold leading-snug sm:text-[27px]" style={{ color: INK }}>
        {copy.title}
      </h1>
      <p className="mt-2.5 text-body leading-relaxed" style={{ color: SUB }}>
        {copy.body}
      </p>
      {copy.items ? (
        <ul className="mt-5 space-y-2 border-y py-4" style={{ borderColor: LINE }}>
          {copy.items.map((item, i) => (
            <li key={item} className="flex gap-2.5 text-meta leading-relaxed" style={{ color: INK }}>
              <span
                className="mt-[1px] inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[2px] border font-mono text-micro font-bold"
                style={{ borderColor: HEAD }}
              >
                {i + 1}
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {copy.note ? (
        <p className="mt-4 text-meta leading-relaxed" style={{ color: MUTE }}>
          {copy.note}
        </p>
      ) : null}
      <div className="mt-7 flex flex-wrap gap-2">
        <Link
          href={GLOBE_ENTER_HREF}
          className="inline-flex items-center rounded-[4px] border px-3.5 py-2 text-meta font-bold"
          style={{ borderColor: "#F59E0B", background: HEAD, color: "#F8FAFC" }}
        >
          {pick(lang, "실시간 호가창·고래 알림 터미널 열기", "Open the live terminal — order book & whale alerts")} →
        </Link>
        <Link
          href="/korea"
          className="inline-flex items-center rounded-[4px] border px-3.5 py-2 text-meta"
          style={{ borderColor: LINE, color: MUTE }}
        >
          {pick(lang, "오늘의 브리핑 보기", "See today's briefing")}
        </Link>
      </div>
      <p className="mt-6 border-t pt-3 font-mono text-micro uppercase tracking-[0.14em]" style={{ borderColor: LINE, color: MUTE }}>
        <span style={{ color: INK }}>CrossCheckGlobe</span> · 매일 아침 한 통
      </p>
    </>
  );
}
