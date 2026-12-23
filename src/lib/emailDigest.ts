import { formatUtcFull, parseTime } from "./provenance";
import { C, EMAIL_CSS, a, mailBand, mailShell } from "./emailTheme";
import { briefHeader, categoryHead } from "./emailLayout";

/**
 * 이메일 — 순수 함수만 둔다 (워커·테스트 공용, 앱 별칭(@/) import 금지).
 *
 * 하루 한 번 가는 메일은 두 갈래다.
 *  - 매일 아침 브리핑: 한국 시사점 브리핑(`insight/koreaBriefMail`)을 본문으로 보낸다 — 기본값.
 *  - 해상 요약: 브리핑을 만들지 못한 날(원천 실패·새 소식 없음)의 대체 본문. 아래 buildDigest.
 * 확인 메일·해지 링크도 여기서 만든다.
 * 하루 발송 시각은 워커 크론 `EMAIL_DIGEST_CRON` (22:30 UTC = 한국시간 다음날 07:30 — 개장 전 트레이더 노트).
 * 같은 시각에 정기 심층 보고서 원고·요약을 먼저 만들고, 모닝 브리핑을 받는 구독자는 그 절을 이 한 통에 실는다(아침 1통).
 */

/**
 * wrangler.ingest.toml 의 크론과 같아야 한다. 22:30 UTC = 한국시간 다음날 07:30 (개장 전 트레이더 노트 = 아침 1통).
 * 정기 심층 보고서 크론(`DEEP_REPORT_CRON`)과 같은 시각이다 — 워커가 심층 원고·요약을 먼저 남기고 이 메일이 싣는다.
 */
export const EMAIL_DIGEST_CRON = "30 22 * * *";

export type DigestLang = "ko" | "en";

export type DigestIncident = {
  source: "UKMTO" | "NGA";
  /** 사건 유형·선종 등 한 줄 제목 */
  title: string;
  place: string;
  occurredAt?: string | null;
  publishedAt?: string | null;
  firstSeenAt?: string | null;
  /** 좌표로 가른 해역 id (war_risk_quotes.region 과 같은 값) — 세 해협 상세 칸과 겹치지 않게 가르는 데 쓴다 */
  region?: string | null;
};

export type DigestQuote = {
  region: string;
  ratePct: number | null;
  rateHighPct: number | null;
  ratePrevPct: number | null;
  direction: string | null;
  outlet: string | null;
  headline: string;
  url: string;
  publishedAt: string | null;
};

export type DigestInput = {
  incidents: DigestIncident[];
  quotes: DigestQuote[];
  /** 수신 해지 링크 — 모든 메일에 반드시 넣는다 */
  unsubscribeUrl: string;
  /** 지금 시각 (테스트용) */
  now?: number;
  /**
   * 사건·보험료 뒤에 덧붙일 구역(예: 한국 시점 인사이트 카드). 이 구역만 있어서는 메일을 보내지 않는다.
   * ※ 구독 동의 문구가 가리키는 내용(피격 사건·전쟁위험 보험료)을 넘어서는 구역은 동의 문구를 고치기 전에는 워커에서 넘기지 않는다.
   */
  sections?: { text: string; html: string }[];
  /**
   * 제목·머리말을 바꿔 단다. 브리핑을 못 받은 날 「오늘의 해협」 칸만으로 한 통을 만들 때 쓴다.
   * 없으면 지금처럼 사건·보험료 건수로 짓는다.
   */
  subject?: string;
  /** 사건·보험료 표가 비어도 sections만 있으면 보낸다(하단 해협 칸만 있는 날) */
  allowSectionsOnly?: boolean;
};

const REGION_LABEL: Record<string, { ko: string; en: string }> = {
  hormuz: { ko: "호르무즈", en: "Hormuz" },
  "red-sea": { ko: "홍해·아덴만", en: "Red Sea / Aden" },
  "black-sea": { ko: "흑해", en: "Black Sea" },
  "taiwan-strait": { ko: "대만해협", en: "Taiwan Strait" },
  malacca: { ko: "말라카", en: "Malacca" },
};

export function isValidEmail(raw: string): boolean {
  const s = raw.trim();
  if (s.length < 6 || s.length > 254) return false;
  return /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[A-Za-z]{2,}$/.test(s);
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtRate(q: Pick<DigestQuote, "ratePct" | "rateHighPct">): string {
  return q.rateHighPct !== null ? `${q.ratePct}–${q.rateHighPct}%` : `${q.ratePct}%`;
}

function timeLine(i: DigestIncident, lang: DigestLang): string {
  const parts: string[] = [];
  const occ = parseTime(i.occurredAt);
  const pub = parseTime(i.publishedAt);
  const seen = parseTime(i.firstSeenAt);
  if (occ != null) parts.push(`${lang === "ko" ? "발생" : "Occurred"} ${formatUtcFull(occ, lang)}`);
  if (pub != null) parts.push(`${i.source} ${lang === "ko" ? "발표" : "published"} ${formatUtcFull(pub, lang)}`);
  if (seen != null) parts.push(`${lang === "ko" ? "확인" : "Confirmed"} ${formatUtcFull(seen, lang)}`);
  return parts.join(" · ");
}

/** 보낼 내용이 있으면 메일을, 없으면 null (빈 메일은 보내지 않는다). */
export function buildDigest(
  input: DigestInput,
  lang: DigestLang,
): { subject: string; text: string; html: string } | null {
  const { incidents, quotes } = input;
  const shownIncidents = incidents.slice(0, 15);
  const shownQuotes = quotes.slice(0, 6);
  if (shownIncidents.length === 0 && shownQuotes.length === 0) {
    if (!(input.allowSectionsOnly && (input.sections?.length ?? 0) > 0)) return null;
  }
  const ko = lang === "ko";
  const now = input.now ?? Date.now();
  const dateStr = formatUtcFull(now, lang).slice(0, 10);

  const subject =
    input.subject ??
    (ko
      ? `[CrossCheckGlobe] 선박 피격 ${shownIncidents.length}건 · 전쟁위험 보험료 ${shownQuotes.length}곳 — ${dateStr}`
      : `[CrossCheckGlobe] ${shownIncidents.length} ship incident(s) · ${shownQuotes.length} war-risk figure(s) — ${dateStr}`);

  const textParts: string[] = [];
  const htmlParts: string[] = [
    briefHeader({
      date: dateStr,
      title: ko ? "해상 안보 요약" : "Maritime security digest",
      subtitle: ko ? "선박 피격 사건과 전쟁위험 보험료 — 지난 24시간" : "Ship incidents and war-risk premiums — the last 24 hours",
    }),
  ];

  if (shownIncidents.length > 0) {
    textParts.push(ko ? "■ 새 선박 피격·보안 사건" : "■ New ship incidents");
    htmlParts.push(categoryHead(ko ? "새 선박 피격·보안 사건" : "New ship incidents", shownIncidents.length, C.dotRose));
    for (const i of shownIncidents) {
      const times = timeLine(i, lang);
      textParts.push(`- ${i.title}${i.place ? ` (${i.place})` : ""}\n  ${times}`);
      htmlParts.push(
        `<p ${a("line")}><strong>${escapeHtml(i.title)}</strong>${i.place ? ` <span ${a("where")}>(${escapeHtml(i.place)})</span>` : ""}<br><span ${a("where")}>${escapeHtml(times)}</span></p>`,
      );
    }
  }

  if (shownQuotes.length > 0) {
    textParts.push("", ko ? "■ 전쟁위험 보험료 (보도 기준, 선가 대비)" : "■ War-risk premium (as reported, % of hull value)");
    htmlParts.push(
      categoryHead(
        ko ? "전쟁위험 보험료 (보도 기준, 선가 대비)" : "War-risk premium (as reported, % of hull value)",
        shownQuotes.length,
        C.dotCyan,
      ),
    );
    for (const q of shownQuotes) {
      const label = REGION_LABEL[q.region]?.[lang] ?? q.region;
      const prev = q.ratePrevPct !== null ? `${q.ratePrevPct}% → ` : "";
      const when = parseTime(q.publishedAt);
      const meta = `${q.outlet ?? "news"}${when != null ? ` · ${formatUtcFull(when, lang)}` : ""}`;
      textParts.push(`- ${label}: ${prev}${fmtRate(q)}  (${meta})\n  ${q.url}`);
      htmlParts.push(
        `<p ${a("line")}><strong>${escapeHtml(label)}</strong>: ${escapeHtml(prev + fmtRate(q))}<br><a href="${escapeHtml(q.url)}" ${a("where")}>${escapeHtml(meta)}</a></p>`,
      );
    }
    const disclaimer = ko
      ? "시세가 아니라 기사에 실린 수치입니다. 실제 견적은 선박·선주·국적·브로커마다 다릅니다."
      : "Figures quoted in news reports, not a live market price. Actual quotes vary by vessel, owner, flag and broker.";
    textParts.push(disclaimer);
    htmlParts.push(`<p ${a("foot")}>${escapeHtml(disclaimer)}</p>`);
  }

  for (const sec of input.sections ?? []) {
    textParts.push("", sec.text);
    htmlParts.push(sec.html);
  }

  const footer = ko
    ? "이 메일은 구독 신청에 동의하신 분께만 발송됩니다. 정보는 참고용이며 항해 결정의 근거가 될 수 없습니다."
    : "You receive this because you subscribed. Information is for reference only and is not a basis for navigation decisions.";
  const unsub = ko ? "수신 해지" : "Unsubscribe";
  textParts.push("", footer, `${unsub}: ${input.unsubscribeUrl}`);
  htmlParts.push(
    `<hr ${a("hr")}><p ${a("foot")}>${escapeHtml(footer)}<br><a href="${escapeHtml(input.unsubscribeUrl)}" ${a("footLink")}>${unsub}</a></p>`,
  );

  return {
    subject,
    text: textParts.join("\n"),
    html: `${EMAIL_CSS}${mailShell(mailBand("MORNING BRIEF", dateStr) + `<div ${a("body")}>${htmlParts.join("")}</div>`)}`,
  };
}

export function isDigestRegion(region: string): boolean {
  return region in REGION_LABEL;
}

/** 64자 hex. 확인·해지 링크의 비밀 토큰. */
export function randomToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** 하루 창: 끝 시각 기준 직전 24시간. dateKey는 한국시간 달력 날짜 (크론이 하루 한 번만 돌게 하는 키). */
export function digestWindow(now: number): { startMs: number; endMs: number; dateKey: string } {
  const pad = (n: number) => String(n).padStart(2, "0");
  const kst = new Date(now + 9 * 3_600_000);
  return {
    startMs: now - 24 * 3_600_000,
    endMs: now,
    dateKey: `${kst.getUTCFullYear()}-${pad(kst.getUTCMonth() + 1)}-${pad(kst.getUTCDate())}`,
  };
}

/**
 * 확인·해지 링크. publicBase는 사이트 또는 워커 주소 (끝 슬래시 무관).
 * extra는 확인 링크에 함께 실을 값이다. 이미 심층 보고서를 받는 사람이 분야를 다시 고르면
 * 그 분야를 열쇠와 함께 보내고, 확인을 누를 때 바뀐다.
 */
export function emailActionUrl(
  publicBase: string,
  action: "confirm" | "unsubscribe",
  token: string,
  extra?: Record<string, string>,
): string {
  const url = new URL(`/email/${action}`, publicBase);
  url.searchParams.set("token", token);
  for (const [key, value] of Object.entries(extra ?? {})) url.searchParams.set(key, value);
  return url.toString();
}

/** 확인 메일 본문 문구 — 모닝 브리핑 신청과 심층 보고서 신청이 서로 다른 메일로 읽히게 따로 둔다. */
type ConfirmMailCopy = {
  /** 상단 오른쪽 라벨 */
  band: string;
  /** 받은편지함에 먼저 보이는 한 줄 */
  pre: string;
  title: string;
  lead: string;
  boxTitle: string;
  items: readonly string[];
  linkLabel: string;
  note: string;
  when: string;
};

const CONFIRM_HINT: Record<DigestLang, string> = {
  ko: "버튼이 보이지 않으면 아래 주소를 복사해 브라우저에 붙여 넣으세요.",
  en: "If the button does not show, copy the address below into your browser.",
};

const CONFIRM_FOOT: Record<DigestLang, string> = {
  ko: "CrossCheckGlobe · 정보는 참고용이며 투자·항해 결정의 근거가 될 수 없습니다. 메일 주소는 위 확인을 누른 뒤에만 쓰입니다.",
  en: "CrossCheckGlobe · For reference only; not a basis for investment or navigation decisions. Your address is used only after you confirm above.",
};

const CONFIRM_COPY: Record<DigestLang, Record<"briefing" | "deep", ConfirmMailCopy>> = {
  ko: {
    briefing: {
      band: "매일 아침 브리핑",
      pre: "버튼 한 번이면 매일 아침 브리핑이 시작됩니다. 확인 전에는 메일이 가지 않습니다.",
      title: "매일 아침, 브리핑 한 통",
      lead: "아래 버튼을 누르면 고르신 메일을 한 통씩 바로 보내 드립니다. 링크를 누르기 전에는 메일이 가지 않습니다.",
      boxTitle: "한 통에 담기는 것",
      items: [
        "예측시장 24시간 급변 — 폴리마켓·칼시에서 확률이 가장 크게 움직인 3건과 그 이유 한 줄",
        "선행 물리·매크로 신호 — 해협 통과량, 유럽 가스 저장고·전력 도매가, 미국 순유동성·채권 변동성(MOVE)·국채 입찰",
        "1차 공식 원문 — 국방부·재무부(OFAC)·산업안보국(BIS)·유엔 안보리·IAEA 문서와 A4 전보 링크",
        "전선별 새 소식 — 러시아·우크라이나, 중동, 대만해협·중국, 한반도·일본과 한국에 미치는 시사점",
      ],
      linkLabel: "매일 아침 브리핑 구독 확인하기",
      note: "링크를 누르기 전에는 메일이 가지 않습니다. 확인을 누른 직후 고르신 메일이 한 통씩 오고, 이후에는 정해진 일정으로 이어집니다. 언제든 메일 맨 아래 「수신 해지」 한 번으로 그칠 수 있고, 신청하지 않으셨으면 이 메일을 무시하세요.",
      when: "매일 아침 7시 30분(한국시간) · 하루 한 통만 보냅니다",
    },
    deep: {
      band: "심층 보고서",
      pre: "버튼 한 번이면 고른 분야의 심층 보고서가 시작됩니다. 확인 전에는 메일이 가지 않습니다.",
      title: "심층 보고서 신청 확인",
      lead: "아래 버튼을 누르면 고르신 분야의 보고서를 한 통씩 바로 보내 드립니다. 링크를 누르기 전에는 메일이 가지 않습니다.",
      boxTitle: "심층 보고서에 담기는 것",
      items: [
        "사건과 흐름 — 고른 분야의 사건을 골라 배경과 경과를 줄글로 풀어 씁니다",
        "공식 문서·싱크탱크 원문 — 조약·정부 발표문·보고서를 인용하고 주석으로 근거를 답니다",
        "발송 — 확인을 누른 직후 고른 분야를 한 번씩 보내 드리고, 그 뒤로는 고른 분야의 요일에 한 통씩 갑니다",
        "신청과 해지 — 일간 브리핑과 따로 신청하고 따로 해지합니다",
      ],
      linkLabel: "심층 보고서 구독 확인하기",
      note: "링크를 누르기 전에는 메일이 가지 않습니다. 확인을 누른 직후 고른 분야의 보고서가 한 통씩 오고, 이후에는 고른 분야의 요일 일정을 따릅니다. 일간 브리핑과는 따로 신청·해지되고, 언제든 메일 맨 아래 「심층 보고서만 해지」로 그칠 수 있습니다. 신청하지 않으셨으면 이 메일을 무시하세요.",
      when: "고른 분야의 요일 · 아침 7시 30분(한국시간)",
    },
  },
  en: {
    briefing: {
      band: "Daily briefing",
      pre: "One press starts your morning briefing. Nothing is sent until you confirm.",
      title: "One briefing, every morning",
      lead: "Press the button below and what you picked is sent right away. Nothing is sent until you confirm.",
      boxTitle: "What lands in one email",
      items: [
        "Polymarket / Kalshi 24-hour top movers — the three biggest probability swings and a one-line cause for each",
        "Leading physical & macro signals — chokepoint transits, EU gas storage and power prices, US net liquidity, MOVE and Treasury auctions",
        "First-party official dispatches — DoD, OFAC, BIS, UN Security Council and IAEA records with the A4 dispatch link",
        "What changed on each front — Ukraine, the Middle East, the Taiwan Strait, Korea and Japan",
      ],
      linkLabel: "Confirm my daily briefing",
      note: "Nothing is sent until you open the link. Right after confirming, what you picked arrives once, then the schedule takes over. One click on “Unsubscribe” at the bottom of any email stops it, and if you did not ask for this, ignore this message.",
      when: "Every morning at 07:30 KST (22:30 UTC the day before) · one email a day, no more",
    },
    deep: {
      band: "Deep Report",
      pre: "One press starts your deep reports. Nothing is sent until you confirm.",
      title: "Confirm your deep report",
      lead: "Press the button below and each topic you picked arrives once, right away. Nothing is sent until you confirm.",
      boxTitle: "What a deep report carries",
      items: [
        "Events and how they unfolded — the events in the topics you picked, written out as prose with their background",
        "Primary documents and think-tank sources — treaties, official statements and reports quoted, with a footnote for each claim",
        "Schedule — right after you confirm, each topic you picked is sent once; after that, one report on the weekday of each topic",
        "Consent and unsubscribe — separate from the morning briefing",
      ],
      linkLabel: "Confirm deep report",
      note: "Nothing is sent until you open the link. Right after confirming, one report per topic you picked arrives, then the weekday schedule takes over. Deep reports are separate from the morning briefing, and “Unsubscribe from in-depth reports only” at the bottom of any report stops them. If you did not ask for this, ignore this message.",
      when: "Weekday of each topic you picked · 07:30 KST (22:30 UTC the day before)",
    },
  },
};

/**
 * 더블 옵트인 확인 메일. 이 링크를 누르기 전에는 브리핑을 보내지 않는다.
 *
 * 모닝 브리핑 신청과 심층 보고서 신청은 문구를 통째로 가른다. 문구를 섞으면 심층만 신청한
 * 사람이 브리핑 확인 메일을 받은 줄 안다(제목만 심층이고 본문·버튼은 브리핑이던 때가 있었다).
 *
 * 메일 프로그램이 <style>·외부 CSS·스크립트를 막으므로 모양은 전부 emailTheme의 이름 붙은 스타일(인라인)로 만들고,
 * 버튼은 표 안의 <a>로 둔다(버튼 이미지·자바스크립트 없이도 눌린다). 버튼이 안 보이는 프로그램을 위해 맨주소도 함께 적는다.
 * 다크 모드는 EMAIL_CSS의 class 규칙이 맡고, 인라인 기본 모양은 미색 종이·짙은 잉크다.
 */
export function buildConfirmMail(
  input: { confirmUrl: string; publicBase?: string; deepReport?: boolean },
  lang: DigestLang,
): { subject: string; text: string; html: string } {
  const ko = lang === "ko";
  const deep = input.deepReport === true;
  const subject = deep
    ? ko
      ? "[CrossCheckGlobe] 심층 보고서 신청 — 확인해 주세요"
      : "[CrossCheckGlobe] In-depth reports — confirm your request"
    : ko
      ? "[CrossCheckGlobe] 매일 아침 브리핑 — 구독 확인해 주세요"
      : "[CrossCheckGlobe] Your daily briefing — confirm your email";
  const copy = CONFIRM_COPY[lang][deep ? "deep" : "briefing"];
  const { band, pre, title, lead, boxTitle, items, linkLabel, note: ignore, when } = copy;
  const buttonHint = CONFIRM_HINT[lang];
  const foot = CONFIRM_FOOT[lang];

  const rows = items
    .map((t, i) => `<div ${a("sumRow")}><span ${a("num")}>${i + 1}</span>${escapeHtml(t)}</div>`)
    .join("");
  const listText = items.map((t, i) => `${i + 1}. ${t}`).join("\n");

  const html =
    EMAIL_CSS +
    mailShell(
      `<div ${a("pre")}>${escapeHtml(pre)}</div>` +
        `${mailBand(deep ? "WEEKLY INTEL" : "MORNING BRIEF", band)}` +
        `<div ${a("body")}>` +
        `<h1 ${a("mailTitle")}>${escapeHtml(title)}</h1>` +
        `<p ${a("mailLead")}>${escapeHtml(lead)}</p>` +
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td ${a("sumBox")}><div ${a("sumTitle")}>${escapeHtml(boxTitle)}</div>${rows}</td></tr></table>` +
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" ${a("ctaWrap")}><a href="${escapeHtml(input.confirmUrl)}" ${a("cta")}>${escapeHtml(linkLabel)} →</a></td></tr></table>` +
        `<p ${a("ctaSub")}>${escapeHtml(buttonHint)}</p>` +
        `<p ${a("plainUrl")}>${escapeHtml(input.confirmUrl)}</p>` +
        `<p ${a("note")}>${escapeHtml(ignore)}</p>` +
        `<p ${a("quiet")}>${escapeHtml(when)}</p>` +
        `<p ${a("foot")}>${escapeHtml(foot)}</p>` +
        `</div>`,
    );

  return {
    subject,
    text: [title, "", lead, "", boxTitle, listText, "", `${linkLabel}: ${input.confirmUrl}`, "", buttonHint, "", ignore, "", when, "", foot].join("\n"),
    html,
  };
}
