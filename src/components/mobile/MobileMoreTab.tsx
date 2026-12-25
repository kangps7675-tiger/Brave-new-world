"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { localizedDoc } from "@/lib/officialDocs/translate";
import { KIND_KO } from "@/lib/officialDocs/classify";
import type { DocKind } from "@/data/officialDocs";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { issuerNameEn, issuerNameKo } from "@/lib/countryName";
import {
  MOBILE_LEADERSHIP_LINK,
  MOBILE_MORE_LINKS,
  mobileMoreLinkLabel,
  mobileMoreLinkNote,
} from "@/lib/mobileApp/tabs";
import { GLOSSARY_TERMS } from "@/lib/mobileApp/glossary";
import { MobileEmailSignup } from "@/components/mobile/MobileEmailSignup";
import { MobileIosHomeGuide } from "@/components/mobile/MobileIosHomeGuide";
import { MobileTrackRecordLive } from "@/components/mobile/MobileTrackRecord";
import { MobileGlossaryBar } from "@/components/mobile/MobileGlossaryBar";
import { MobileGlossarySheet } from "@/components/mobile/MobileGlossarySheet";
import type { VerdictAccuracyPayload } from "@/lib/verdictAccuracy";
import {
  verdictAccuracyCountsText,
  verdictAccuracyHeadline,
  verdictAccuracyNote,
  verdictAccuracyReasonLine,
  verdictAccuracyVerdictLine,
} from "@/lib/verdictAccuracy";

import { MT } from "@/components/mobile/mobileTerminal";

const INK = MT.text;
const BODY = MT.text2;
const MUTED = MT.text3;
const RULE = MT.line;

/** 문서 종류 이름 — 영어 화면에서만 쓴다 */
const KIND_EN: Record<string, string> = {
  "joint-statement": "Joint statement",
  treaty: "Treaty",
  factsheet: "Fact sheet",
  readout: "Readout",
  statement: "Statement",
  report: "Report",
  briefing: "Briefing",
};

function day(publishedAt: string | null): string {
  if (!publishedAt) return "";
  const d = new Date(publishedAt);
  if (!Number.isFinite(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

/** 접이식 구획의 화살표 — 열림 상태는 <details open>을 CSS group-open으로 따라간다 */
function FoldHint({ en }: { en: boolean }) {
  return (
    <span className="ml-auto flex shrink-0 items-center gap-1 font-mono text-micro font-semibold" style={{ color: MT.text3 }}>
      <span className="group-open:hidden">{en ? "Open" : "펼치기"}</span>
      <span className="hidden group-open:inline">{en ? "Close" : "접기"}</span>
      <span aria-hidden className="inline-block transition-transform group-open:rotate-180 motion-reduce:transition-none">
        ▾
      </span>
    </span>
  );
}

export type MobileMoreSub = "markets" | "war" | "deep-report" | "country" | `doc:${string}`;

export type MobileMoreTabProps = {
  en: boolean;
  /** 새로 올라온 공식 문서·성명 */
  docs: readonly PolledDoc[];
  onOpenSub: (sub: MobileMoreSub) => void;
  /** 증시 탭으로 바로 올린다(2026-12-21 하단 탭에 증시가 생겼다). 없으면 예전처럼 하위 화면으로 연다 */
  onOpenMarkets?: () => void;
  /** 언어 전환 — 지금 언어의 반대 */
  onLanguageToggle: () => void;
  /** 전선 상황판(헌법·가닥·시나리오)을 열 수 있는지 */
  hasWarFlows: boolean;
  /** 중·러·이·북 감시 창을 여는 문(폰에서도 같은 전체 창을 띄운다) */
  onOpenCrinkWatch?: () => void;
};

function RowButton({
  title,
  note,
  onClick,
  href,
  right,
}: {
  title: string;
  note?: string;
  onClick?: () => void;
  href?: string;
  right?: string;
}) {
  const inner = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-caption font-semibold" style={{ color: INK }}>
          {title}
        </span>
        {note ? (
          <span className="mt-0.5 block text-micro leading-snug" style={{ color: MUTED }}>
            {note}
          </span>
        ) : null}
      </span>
      {right ? (
        <span className="shrink-0 text-micro tabular-nums" style={{ color: MUTED }}>
          {right}
        </span>
      ) : null}
      <span aria-hidden className="shrink-0 text-caption" style={{ color: MT.amber }}>
        →
      </span>
    </>
  );
  const cls =
    "flex min-h-[44px] w-full items-center gap-2 px-3 py-2.5 text-left transition-colors active:bg-cv-termLine/40 motion-reduce:transition-none";
  if (href) {
    return (
      <Link href={href} className={cls} style={{ color: INK }}>
        {inner}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={cls}>
      {inner}
    </button>
  );
}

/**
 * 더보기 칸 — 폰에서도 데스크톱의 나머지 화면으로 갈 수 있는 입구.
 *
 * 2026-12-20 대청소: 메뉴를 맨 위로 올렸다. 예전에는 메일 신청 카드(473px)와 용어 사전(213px),
 * 공식 문서 12건(1,277px)이 먼저 쏟아져 「앱 안에서」 메뉴가 스크롤 75%(y≈1,987px) 아래에 묻혔다.
 * 이제 첫 화면은 메뉴(상황실 · 증시·물류 · 전선 상황판 · 다른 화면 · 설정)만 깔끔히 보여 주고,
 * 메일 신청·용어 사전·새 공식 문서는 접힌 한 줄로 두어 누를 때만 펼쳐진다.
 * 랜딩(`/landing`)으로 나가는「나가기」는 2026-12-10에 걷어냈다 — 폰의 첫 화면이 곧 앱이라
 * 나갈 곳이 없고, 나가기를 누르면 돌아올 길도 마땅찮았다.
 */
export type MobileVerdictAccuracyState = "loading" | "ready" | "failed";

/**
 * 폰 「더보기」의 사건 배지 판정 적중률 — 서버 렌더로도 그릴 수 있는 순수 화면.
 * 기록이 없거나 채점이 모자라면 비율을 지어내지 않고 「실측 누적 중 (N건 기록 · 채점 대기)」로 둔다.
 */
export function MobileVerdictAccuracyBlock({
  en,
  accuracy,
  accuracyState,
}: {
  en: boolean;
  accuracy: VerdictAccuracyPayload | null;
  accuracyState: MobileVerdictAccuracyState;
}) {
  const lang = en ? "en" : "ko";
  let body: ReactNode;
  if (accuracyState === "loading") {
    body = (
      <p className="text-micro leading-relaxed" style={{ color: MUTED }}>
        {en ? "Reading measured badge verdicts…" : "실측 배지 판정 기록을 읽는 중…"}
      </p>
    );
  } else if (accuracyState === "failed" || !accuracy || accuracy.ok !== true) {
    body = (
      <p className="text-micro leading-relaxed" style={{ color: MUTED }} data-mobile-verdict-accuracy-unavailable>
        {en
          ? "Badge verdict accuracy could not be loaded. This is not the same as «no records yet»."
          : "판정 적중률을 받지 못했습니다. 「기록 없음」과는 다릅니다."}
      </p>
    );
  } else {
    const summary = accuracy.summary;
    const collecting = summary.totalRecords === 0 || summary.hitRate == null;
    body = (
      <>
        <p
          className="text-micro font-semibold leading-relaxed tabular-nums"
          style={{ color: INK }}
          data-mobile-verdict-accuracy-collecting={collecting ? "1" : undefined}
          data-mobile-verdict-accuracy-rate={collecting ? undefined : "1"}
        >
          {verdictAccuracyHeadline(summary, lang)}
        </p>
        <p className="mt-0.5 text-micro tabular-nums" style={{ color: MUTED }}>
          {verdictAccuracyCountsText(summary, lang)}
        </p>
        {summary.byVerdict.map((entry) => {
          const line = verdictAccuracyVerdictLine(entry, lang);
          if (!line) return null;
          return (
            <p
              key={entry.verdict}
              className="mt-0.5 text-micro leading-relaxed"
              style={{ color: BODY }}
              data-mobile-verdict-accuracy-line={entry.verdict}
            >
              {line}
            </p>
          );
        })}
        {verdictAccuracyReasonLine(summary, lang) ? (
          <p className="mt-0.5 text-micro leading-relaxed" style={{ color: MUTED }} data-mobile-verdict-accuracy-reasons>
            {verdictAccuracyReasonLine(summary, lang)}
          </p>
        ) : null}
        <p className="mt-1 text-micro leading-relaxed" style={{ color: MUTED }}>
          {verdictAccuracyNote(lang)}
        </p>
      </>
    );
  }

  return (
    <details className="group border-b" style={{ borderColor: RULE }} data-mobile-verdict-accuracy>
      <summary
        className="flex min-h-[44px] cursor-pointer list-none items-center gap-2 px-3 py-2.5 [&::-webkit-details-marker]:hidden"
        style={{ color: INK }}
      >
        <span className="shrink-0 text-caption font-semibold">
          {en ? "Case badge verdict accuracy" : "사건 배지 판정 적중률"}
        </span>
        <FoldHint en={en} />
      </summary>
      <div className="px-3 pb-3" data-mobile-verdict-accuracy-body>
        {body}
      </div>
    </details>
  );
}

export function MobileMoreTab({
  en,
  docs,
  onOpenSub,
  onOpenMarkets,
  onLanguageToggle,
  hasWarFlows,
  onOpenCrinkWatch,
}: MobileMoreTabProps) {
  const [docQuery, setDocQuery] = useState("");
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  /** 선행 적중 기록 — 펼쳤을 때만 그린다(접힌 동안은 요청도 나가지 않는다) */
  const [trackRecordOpen, setTrackRecordOpen] = useState(false);
  const [accuracy, setAccuracy] = useState<VerdictAccuracyPayload | null>(null);
  const [accuracyState, setAccuracyState] = useState<MobileVerdictAccuracyState>("loading");

  useEffect(() => {
    let alive = true;
    fetch("/api/verdict-accuracy?limit=5", { cache: "no-store" })
      .then((res) => res.json() as Promise<VerdictAccuracyPayload>)
      .then((data) => {
        if (!alive) return;
        if (data && typeof data === "object" && data.ok === true) {
          setAccuracy(data);
          setAccuracyState("ready");
        } else {
          setAccuracy(null);
          setAccuracyState("failed");
        }
      })
      .catch(() => {
        if (!alive) return;
        setAccuracy(null);
        setAccuracyState("failed");
      });
    return () => {
      alive = false;
    };
  }, []);

  const shown = docs.filter((d) => {
    const q = docQuery.trim();
    if (!q) return true;
    return d.title.toLowerCase().includes(q.toLowerCase());
  });

  return (
    <div
      className="h-full overflow-y-auto pb-[calc(2.5rem+env(safe-area-inset-bottom,0px))]"
      data-mobile-more-tab
    >
      {/* iOS Safari 사용자에게만 보이는 「홈 화면에 추가」 1줄 안내 (standalone 이면 숨김) */}
      <MobileIosHomeGuide en={en} />
      <section data-mobile-more-menu>
        <h2 className="px-3 pb-1 pt-2.5 font-mono text-micro font-bold uppercase tracking-[0.14em]" style={{ color: MT.amber }}>
          {en ? "Inside the app" : "앱 안에서"}
        </h2>
        <ul className="divide-y border-y" style={{ borderColor: RULE }}>
          {onOpenCrinkWatch ? (
            <li data-mobile-crink-watch>
              <RowButton
                title={en ? "Situation Room" : "상황실"}
                note={en ? "China, Russia, Iran, North Korea (CRINK) · diplomacy · nuclear · sabotage" : "중국·러시아·이란·북한(CRINK) · 외교 협상 · 핵 · 사보타주"}
                onClick={onOpenCrinkWatch}
              />
            </li>
          ) : null}
          <li data-mobile-country-link>
            <RowButton
              title={en ? "Korea outlook" : "내 나라 · 한국 시사점"}
              note={en ? "What events change for Korea — rates, freight, security" : "사건이 한국에 무엇을 바꾸는지 — 환율·물류·안보"}
              onClick={() => onOpenSub("country")}
            />
          </li>
          <li>
            <RowButton
              title={en ? "Markets and logistics" : "증시·물류"}
              note={en ? "Prediction markets, M2, liquidity, Treasury auctions, macro desk" : "예측시장·M2 유동성·국채 입찰·매크로 데스크"}
              onClick={() => (onOpenMarkets ? onOpenMarkets() : onOpenSub("markets"))}
            />
          </li>
          {hasWarFlows ? (
            <li>
              <RowButton
                title={en ? "Front board" : "전선 상황판"}
                note={en ? "Constitutions, threads and scenarios" : "헌법·가닥·시나리오"}
                onClick={() => onOpenSub("war")}
              />
            </li>
          ) : null}
          <li data-mobile-deep-report-link>
            <RowButton
              title={en ? "Deep report" : "심층 보고서"}
              note={en ? "One matter read slowly: conclusions, gaps, the original PDFs" : "한 사안을 결론·미확인·원문 PDF 순서로 천천히 읽기"}
              onClick={() => onOpenSub("deep-report")}
            />
          </li>
        </ul>
      </section>

      <section className="mt-2">
        <h2 className="px-3 pb-1 font-mono text-micro font-bold uppercase tracking-[0.14em]" style={{ color: MT.amber }}>
          {en ? "Other screens" : "다른 화면"}
        </h2>
        <ul className="divide-y border-y" style={{ borderColor: RULE }}>
          <li data-mobile-leadership>
            <RowButton
              title={mobileMoreLinkLabel(MOBILE_LEADERSHIP_LINK, en)}
              note={mobileMoreLinkNote(MOBILE_LEADERSHIP_LINK, en)}
              href={MOBILE_LEADERSHIP_LINK.href}
            />
          </li>
          {MOBILE_MORE_LINKS.map((link) => (
            <li key={link.id}>
              <RowButton
                title={mobileMoreLinkLabel(link, en)}
                note={mobileMoreLinkNote(link, en)}
                href={link.href}
              />
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-2">
        <h2 className="px-3 pb-1 font-mono text-micro font-bold uppercase tracking-[0.14em]" style={{ color: MT.amber }}>
          {en ? "Settings" : "설정"}
        </h2>
        <ul className="divide-y border-y" style={{ borderColor: RULE }}>
          <li>
            <RowButton
              title={en ? "Language" : "화면 언어"}
              note={en ? "Read the screens in Korean" : "영어로 보기"}
              onClick={onLanguageToggle}
              right={en ? "한국어" : "English"}
            />
          </li>
        </ul>
      </section>

      {/* 선행 적중 기록 — 더보기에서도 같은 Track Record를 펼쳐 본다. 펼칠 때만 요청 */}
      <details
        className="group border-b"
        style={{ borderColor: RULE }}
        data-mobile-track-record-more
        onToggle={(event) => {
          if (event.currentTarget.open) setTrackRecordOpen(true);
        }}
      >
        <summary
          className="flex min-h-[44px] cursor-pointer list-none items-center gap-2 px-3 py-2.5 [&::-webkit-details-marker]:hidden"
          style={{ color: INK }}
        >
          <span className="shrink-0 text-caption font-semibold">
            {en ? "Verdict track record" : "선행 적중 기록"}
          </span>
          <span className="shrink-0 font-mono text-micro uppercase tracking-[0.08em]" style={{ color: MUTED }}>
            Track Record
          </span>
          <FoldHint en={en} />
        </summary>
        {trackRecordOpen ? (
          <div className="px-2 pb-2" data-mobile-track-record-more-body>
            <MobileTrackRecordLive lang={en ? "en" : "ko"} />
          </div>
        ) : null}
      </details>

      {/* 아래는 보조 — 기본은 한 줄로 접혀 있다 */}
      <MobileEmailSignup en={en} collapsible />

      <details className="group border-b" style={{ borderColor: RULE }} data-mobile-glossary-section>
        <summary
          className="flex min-h-[44px] cursor-pointer list-none items-center gap-2 px-3 py-2.5 [&::-webkit-details-marker]:hidden"
          style={{ color: INK }}
        >
          <span className="shrink-0 text-caption font-semibold">
            {en ? "Quick glossary" : "지정학 용어 빠른 사전"}
          </span>
          <span className="shrink-0 text-micro tabular-nums" style={{ color: MUTED }}>
            {GLOSSARY_TERMS.length}
          </span>
          <FoldHint en={en} />
        </summary>
        <MobileGlossaryBar en={en} onOpenAll={() => setGlossaryOpen(true)} />
      </details>

      <MobileGlossarySheet open={glossaryOpen} onClose={() => setGlossaryOpen(false)} en={en} />

      <details className="group border-b" style={{ borderColor: RULE }} data-mobile-docs-section>
        <summary
          className="flex min-h-[44px] cursor-pointer list-none items-center gap-2 px-3 py-2.5 [&::-webkit-details-marker]:hidden"
          style={{ color: INK }}
        >
          <span className="shrink-0 text-caption font-semibold">
            {en ? "New official documents" : "새 공식 문서·성명"}
          </span>
          <span className="shrink-0 text-micro tabular-nums" style={{ color: MUTED }}>
            {docs.length}
          </span>
          <FoldHint en={en} />
        </summary>

        {docs.length > 6 ? (
          <div className="px-3 pb-1.5">
            <input
              value={docQuery}
              onChange={(e) => setDocQuery(e.target.value)}
              placeholder={en ? "Search documents" : "문서 찾기"}
              aria-label={en ? "Search documents" : "문서 찾기"}
              className="w-full rounded-[2px] border px-2 py-1.5 text-meta placeholder:text-slate-500"
              style={{ borderColor: RULE, background: MT.bg, color: INK }}
            />
          </div>
        ) : null}

        {shown.length === 0 ? (
          <p className="px-3 pb-3 text-micro leading-relaxed" style={{ color: MUTED }}>
            {en
              ? "No official statement or document arrived in the last two days."
              : "최근 이틀 안에 새로 올라온 공식 문서나 성명이 없습니다."}
          </p>
        ) : (
          <ul>
            {shown.map((d) => {
              const t = localizedDoc(d, en);
              const issuer = en ? issuerNameEn(d.issuerId) : issuerNameKo(d.issuerId);
              const kind = en ? (KIND_EN[d.kind] ?? d.kind) : (KIND_KO[d.kind as DocKind] ?? d.kind);
              return (
                <li key={d.id} className="border-t" style={{ borderColor: RULE }}>
                  <button
                    type="button"
                    onClick={() => onOpenSub(`doc:${d.id}`)}
                    className="block w-full px-3 py-2.5 text-left transition-colors active:bg-cv-termLine/40 motion-reduce:transition-none"
                    data-mobile-more-doc={d.id}
                  >
                    <span className="block text-caption font-semibold leading-snug" style={{ color: INK }}>
                      <span className="line-clamp-2">{t.title}</span>
                    </span>
                    <span className="mt-0.5 block text-micro leading-relaxed" style={{ color: BODY }}>
                      <span className="line-clamp-2">{t.summary || (en ? "Summary not ready" : "요약 준비 중")}</span>
                    </span>
                    <span className="mt-1 flex items-center gap-1.5 text-micro" style={{ color: MUTED }}>
                      <span className="min-w-0 truncate">{issuer}</span>
                      <span aria-hidden>·</span>
                      <span className="shrink-0">{kind}</span>
                      <span aria-hidden>·</span>
                      <span className="shrink-0 tabular-nums">{day(d.publishedAt)}</span>
                      <span className="ml-auto shrink-0 font-semibold" style={{ color: MT.amber }}>
                        {en ? "Read →" : "원문 보기 →"}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </details>

      <MobileVerdictAccuracyBlock en={en} accuracy={accuracy} accuracyState={accuracyState} />

      <p className="px-3 pt-3 text-micro leading-relaxed" style={{ color: MUTED }}>
        {en
          ? "Case badges count independent outlets. They do not rule on whether the event is true."
          : "사건 배지는 그 사건을 보도한 독립 매체의 수입니다. 사실인지 아닌지를 가린 판정은 아닙니다."}
      </p>
    </div>
  );
}

export default MobileMoreTab;
