"use client";

import { HighlightedQuote } from "@/components/globe/AnnualReportNoteModal";
import { useMemo, useState } from "react";
import { useDialog } from "@/hooks/useDialog";
import { zc } from "@/lib/uiStack";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { safeHttpUrl } from "@/lib/safeHttpUrl";
import { CitedReferencesList } from "@/components/globe/CitedReferencesList";
import { BriefCardDownloadButton } from "@/components/globe/BriefCardDownloadButton";
import { ShockwaveLinksCard } from "@/components/globe/ShockwaveLinksCard";
import { OpsWeatherLine } from "@/components/globe/OpsWeatherLine";
import type { BriefCardInput } from "@/lib/briefCardCanvas";
import type { NewsStreamItem } from "@/lib/news/types";
import { RelatedBreakingNews } from "@/components/globe/RelatedBreakingNews";
import { EvidenceBreakdown } from "@/components/globe/EvidenceBreakdown";
import { anchorFromStackItem } from "@/lib/relatedBreakingNews";
import { buildEvidenceBreakdown } from "@/lib/crossCheck/evidenceBreakdown";
import { extractShockwaveKeywords } from "@/lib/shockwaveLinks";
import type { StackItem } from "@/lib/incidentStack/build";
import { FlashVideoChips } from "@/components/globe/FlashVideoChips";
import { OfficialVideoCutIn } from "@/components/globe/OfficialVideoCutIn";
import type { OfficialVideo } from "@/lib/officialVideo/officialVideo";
import { useFlashVideoPool } from "@/hooks/useFlashVideoPool";
import { pickSupportingVideos } from "@/lib/news/flashVideoMatch";
import type { FlashVerdictBundle } from "@/lib/news/flashVerdictFor";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { polledDocsForFlash } from "@/lib/officialDocs/matchPolled";
import { buildRuleBasedClaimMatrix } from "@/lib/dossierClaims";
import { buildDossierEvidence } from "@/lib/dossier/evidence";
import { buildDossierVault } from "@/lib/dossier/build";
import {
  buildFlashNote,
  cleanNoteText,
  coreNoteSections,
  FLASH_NOTE_KIND_LABEL,
  type FlashNoteEntry,
  type FlashNoteSource,
} from "@/lib/flashNote/buildFlashNote";

// 사건 파일·연례 보고서 노트와 같은 양피지 색
const PAPER = "#F5EFE4";
const PAPER_HEAD = "#F1E8D5";
const INK = "#141310";
const BODY = "#3A362E";
const MUTED = "#5B4F3D";
const FAINT = "#665E50";
const RULE = "#DDD4C3";
const WELL = "#E4DACA";

const VERDICT_INK: Record<string, { fg: string; bg: string }> = {
  confirmed: { fg: "#1F6B52", bg: "rgba(31,107,82,0.12)" },
  likely: { fg: "#94620B", bg: "rgba(148,98,11,0.12)" },
  solo: { fg: "#B42318", bg: "rgba(180,35,24,0.12)" },
  nodata: { fg: "#665E50", bg: "rgba(102,94,80,0.12)" },
};

function utcStamp(at: number): string {
  if (!Number.isFinite(at)) return "—";
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} UTC`;
}

function SourceChip({ source, en }: { source: FlashNoteSource; en: boolean }) {
  const href = safeHttpUrl(source.url);
  const label = [source.outlet, source.at].filter(Boolean).join(" · ");
  const cls = "rounded-[2px] border px-1 font-mono text-micro";
  const style = { borderColor: RULE, color: MUTED };
  if (!label) return null;
  return href ? (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`${cls} underline-offset-2 hover:underline`}
      style={style}
      aria-label={en ? `${label}, opens in a new tab` : `${label}, 새 탭에서 열기`}
      data-flash-note-source-chip
    >
      {label} ↗
    </a>
  ) : (
    <span className={cls} style={style} data-flash-note-source-chip>
      {label}
    </span>
  );
}

function NoteEntryRow({ entry, en }: { entry: FlashNoteEntry; en: boolean }) {
  const kind = FLASH_NOTE_KIND_LABEL[entry.kind];
  return (
    <li
      data-flash-note-entry={entry.id}
      data-flash-note-kind={entry.kind}
      className="border-t py-3 first:border-t-0"
      style={{ borderColor: RULE }}
    >
      <div className="flex items-start gap-2">
        <span
          className="mt-[3px] shrink-0 rounded-[2px] border px-1 font-mono text-micro"
          style={{ borderColor: RULE, color: MUTED }}
        >
          {en ? kind.en : kind.ko}
        </span>
        <h4 className="min-w-0 flex-1 font-parchment text-[15px] font-semibold leading-snug" style={{ color: INK }}>
          {entry.headline}
        </h4>
        {entry.source ? <SourceChip source={entry.source} en={en} /> : null}
      </div>
      {entry.summary ? (
        <p className="mt-1.5 text-caption leading-relaxed" style={{ color: BODY }}>
          <HighlightedQuote text={entry.summary} />
        </p>
      ) : null}
    </li>
  );
}

/**
 * 속보 카드 클릭 → 「노트 보고서」 창.
 *
 * 연례 보고서 노트(AnnualReportNoteModal)와 같은 양피지 시트다.
 * 받아 둔 판정 번들·규칙 쟁점표·연관 근거만 규칙으로 정리한다 — 새 번역·AI 호출 없음.
 *  - 「하단에서 원문 보기」: 원문은 하단 서랍 「원문」 탭에서만 연다.
 *  - 「교차검증 사건 파일 전체 보기」: 기존 양피지 사건 파일(ParchmentDossier)로 전환.
 *  - 관련 근거 아래 「본문 인용 자료」(`CitedReferencesList`) — 기사 URL 이 있을 때만 꽂고
 *    `autoLoad={false}` 로 둔다. 「본문 인용 보기」를 누를 때만 단건 조회가 나간다.
 */
export function FlashNoteReportModal({
  item,
  lang,
  verdict,
  polledDocs = [],
  officialVideos = [],
  newsPool = [],
  onClose,
  onOpenOriginal,
  onOpenDossier,
}: {
  item: StackItem;
  lang: LabelLanguage;
  verdict: FlashVerdictBundle;
  /** 이미 받아 둔 자동 수집 공식 문서 — 있으면 1차 발표 근거로 붙는다 */
  polledDocs?: readonly PolledDoc[];
  /**
   * 관련 속보 매칭에 쓰는 이미 받아 둔 뉴스 풀 — 없으면 «관련 속보 없음»을 그대로 보여 준다.
   * 새 조회·번역·AI 호출은 없다.
   */
  newsPool?: readonly NewsStreamItem[];
  /** 이 속보에 붙는 확인된 공식 공개(DVIDS) 영상 — 맨 위에서 바로 재생한다 */
  officialVideos?: readonly OfficialVideo[];
  onClose: () => void;
  onOpenOriginal?: (item: StackItem) => void;
  onOpenDossier?: () => void;
}) {
  const en = lang === "en";
  const dialogRef = useDialog<HTMLDivElement>({ open: true, onClose });
  const [coreOnly, setCoreOnly] = useState(false);
  // 방송사 유튜브 영상 후보 — 속보 카드·사건 파일과 같은 규칙(제목 낱말 겹침, 36시간). 창이 열려 있는 동안만 목록을 받는다.
  const videoPool = useFlashVideoPool(true);
  // 제목이 딱 맞지 않아도 뒷받침하는 심층 영상으로 붙인다(2027-01-02). 제목이 맞은 영상이 있으면 먼저 둔다.
  const support = useMemo(
    () => pickSupportingVideos({ title: item.titleEn?.trim() || item.title, at: item.at }, videoPool),
    [item.titleEn, item.title, item.at, videoPool],
  );
  const relatedVideos = support.videos;

  const polledMatches = useMemo(
    () =>
      polledDocsForFlash(verdict.text, item.at, polledDocs, {
        excludeUrls: new Set(verdict.docs.map((d) => d.sourceUrl)),
      }),
    [verdict.text, verdict.docs, item.at, polledDocs],
  );
  const claim = useMemo(
    () =>
      buildRuleBasedClaimMatrix({
        item,
        verdict: verdict.info,
        articles: verdict.articles,
        officialDocs: verdict.docs,
        dossierSignals: null,
        en,
      }),
    [item, verdict, en],
  );
  const evidence = useMemo(
    () =>
      buildDossierEvidence({
        vault: buildDossierVault({ item, slots: [], rows: [], docs: verdict.docs, reports: [], articles: verdict.articles, en }),
        articles: verdict.articles,
        polledDocs: polledMatches,
        en,
      }),
    [item, verdict, polledMatches, en],
  );
  const note = useMemo(
    () => buildFlashNote({ item, verdict, claim, evidence, en }),
    [item, verdict, claim, evidence, en],
  );
  const relatedAnchor = useMemo(() => anchorFromStackItem(item), [item]);
  const evidenceBreakdown = useMemo(
    () =>
      buildEvidenceBreakdown({
        anchorTitle: item.titleEn?.trim() || item.title,
        anchorTitleKo: item.title,
        anchorDetail: item.detailEn || item.detail,
        info: verdict.info,
        articles: verdict.articles,
        en,
      }),
    [item, verdict, en],
  );

  const sections = coreOnly ? coreNoteSections(note) : note.sections;
  const verdictInk = VERDICT_INK[note.verdict] ?? VERDICT_INK.nodata!;
  const title = cleanNoteText(en ? item.titleEn ?? item.title : item.title) || cleanNoteText(item.titleEn ?? item.title);
  const titleEn = cleanNoteText(item.titleEn ?? "");
  const originalUrl = safeHttpUrl(item.url ?? item.liveua?.sourceUrl ?? null);
  const plainSource = cleanNoteText(item.sourceLabel ?? "") || note.sourceLabel;

  // 1클릭 16:9 브리프 카드 — 받아 둔 판정·근거 수만 싣는다. 워터마크 여부는 버튼이 정한다
  const briefInput = useMemo<Omit<BriefCardInput, "includeWatermark">>(() => {
    const outlets = note.evidenceGroups.flatMap((g) => g.rows.map((r) => r.outlet));
    return {
      lang: en ? "en" : "ko",
      title,
      region: item.place || plainSource || null,
      lat: Number.isFinite(item.lat) ? item.lat : null,
      lng: Number.isFinite(item.lng) ? item.lng : null,
      observedAt: item.at,
      observations: [
        { label: en ? "Verdict" : "판정", value: note.verdictLabel },
        {
          label: en ? "Independent outlets" : "독립 매체",
          value: note.independentCount > 0 ? `${note.independentCount}` : null,
        },
        {
          label: en ? "Evidence held" : "보유 근거",
          value: note.evidenceCount > 0 ? `${note.evidenceCount}` : null,
        },
      ],
      detail: note.verdictHint,
      sources: [plainSource, ...outlets],
    };
  }, [en, title, note, item.place, item.lat, item.lng, item.at, plainSource]);

  // 충격파 연결선 — 제목·장소·해역·주제에서 아는 어휘만 키워드로 뽑는다
  const shockKeywords = useMemo(
    () =>
      extractShockwaveKeywords(
        [item.title, item.titleEn ?? "", item.place ?? "", item.detail ?? "", item.detailEn ?? ""].join(" "),
        { sea: item.sea, topic: item.feedTopic },
      ),
    [item.title, item.titleEn, item.place, item.detail, item.detailEn, item.sea, item.feedTopic],
  );

  return (
    <div
      className={`pointer-events-auto fixed inset-0 flex items-center justify-center bg-black/70 p-3 ${zc("alert")}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      data-flash-note-backdrop
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={en ? "Flash note report" : "속보 노트 보고서"}
        tabIndex={-1}
        data-flash-note-report={note.id}
        className="flex max-h-[88vh] w-full max-w-[46rem] flex-col overflow-hidden rounded-[3px] shadow-2xl outline-none"
        style={{ background: PAPER, color: INK }}
      >
        <header className="border-b px-5 pb-3 pt-4" style={{ background: PAPER_HEAD, borderColor: RULE }}>
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-mono text-micro tracking-[0.14em]" style={{ color: MUTED }}>
                {en ? "FLASH NOTE · SIGNAL REPORT" : "속보 노트 · 시그널 보고서"}
              </p>
              <h2 className="mt-1 font-parchment text-[19px] font-semibold leading-snug" style={{ color: INK }}>
                {title || (en ? "No headline" : "제목 없음")}
              </h2>
              {titleEn && titleEn !== title ? (
                <p lang="en" className="text-meta" style={{ color: FAINT }}>
                  {titleEn}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={en ? "Close" : "닫기"}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[2px] border text-lg"
              style={{ borderColor: RULE, color: MUTED }}
              data-flash-note-close
            >
              ×
            </button>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-meta">
            <span
              className="rounded-[2px] border px-2 py-0.5 font-mono text-micro font-bold"
              style={{ borderColor: verdictInk.fg, color: verdictInk.fg, background: verdictInk.bg }}
              title={note.verdictHint}
              data-flash-note-verdict={note.verdict}
            >
              {note.verdictLabel}
              {note.independentCount > 0 ? ` · ${en ? `${note.independentCount} outlets` : `${note.independentCount}곳`}` : ""}
            </span>
            <span className="font-mono text-micro" style={{ color: MUTED }} data-flash-note-source>
              {plainSource}
            </span>
            <span className="font-mono text-micro tabular-nums" style={{ color: FAINT }}>
              {utcStamp(item.at)}
            </span>
            <button
              type="button"
              onClick={() => setCoreOnly((v) => !v)}
              aria-pressed={coreOnly}
              data-flash-note-core-toggle
              className="rounded-[2px] border px-2 py-1 font-mono text-micro"
              style={{
                borderColor: coreOnly ? INK : RULE,
                background: coreOnly ? INK : "transparent",
                color: coreOnly ? PAPER : MUTED,
              }}
            >
              {en ? "30-sec core" : "30초 핵심만"}
            </button>
            {originalUrl ? (
              <a
                href={originalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline-offset-2 hover:underline"
                style={{ color: MUTED }}
                data-flash-note-source-link
              >
                {en ? "Original ↗" : "원문 기사 열기 ↗"}
              </a>
            ) : null}
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4" data-flash-note-body>
          {en ? (
            <p className="mb-3 text-meta" style={{ color: FAINT }}>
              Notes are written in Korean. Headlines and sources stay in the original language.
            </p>
          ) : null}
          {officialVideos.length > 0 ? (
            <div className="mb-4 space-y-2" data-flash-note-official-video>
              {officialVideos.map((v) => (
                <OfficialVideoCutIn key={v.dvidsId} en={en} video={v} tone="parchment" size="prominent" />
              ))}
            </div>
          ) : null}
          {relatedVideos.length > 0 ? (
            <div className="mb-4" data-flash-note-video>
              <FlashVideoChips
                videos={relatedVideos}
                en={en}
                tone="parchment"
                note={
                  support.matched > 0
                    ? undefined
                    : {
                        ko: "심층 영상 · 최근 방송사 영상 중 고른 참고용이며 이 기사를 직접 다룬 영상은 아닐 수 있습니다",
                        en: "Background video · picked from recent broadcaster uploads, may not cover this story directly",
                      }
                }
              />
            </div>
          ) : null}
          {/* 관련 속보 — 이 속보와 고유 낱말·좌표가 겹치는 기사만. 없으면 «관련 속보 없음» */}
          <RelatedBreakingNews
            anchor={relatedAnchor}
            pool={newsPool}
            en={en}
            className="mb-4"
          />
          {/* 교차근거 뜯어보기 — 출처 한 줄씩 일치·차이·미확인을 나란히 */}
          <EvidenceBreakdown en={en} breakdown={evidenceBreakdown} className="mb-4" />
          {sections.map((section) => (
            <section key={section.id} aria-label={section.title} data-flash-note-section={section.id} className="mb-4">
              <h3 className="border-b pb-1 font-parchment text-[16px] font-semibold" style={{ color: INK, borderColor: INK }}>
                {section.title}
                {section.id === "evidence" ? (
                  <span className="ml-2 font-mono text-micro font-normal" style={{ color: FAINT }}>
                    {en
                      ? `${note.evidenceCount} from material held`
                      : `받아 둔 자료 ${note.evidenceCount}건`}
                  </span>
                ) : null}
              </h3>
              {section.id === "evidence" && note.evidenceGroups.length > 0 ? (
                <p className="flex flex-wrap gap-x-2 gap-y-0.5 py-1.5 font-mono text-micro" data-flash-note-evidence-tiers>
                  {note.evidenceGroups.map((g) => (
                    <span key={g.tier} style={{ color: MUTED }}>
                      {g.label} <span className="tabular-nums">{g.total}</span>
                    </span>
                  ))}
                </p>
              ) : null}
              <ul>
                {section.entries.map((entry) => (
                  <NoteEntryRow key={entry.id} entry={entry} en={en} />
                ))}
              </ul>
              {section.id === "evidence" && originalUrl ? (
                <CitedReferencesList
                  articleUrl={originalUrl}
                  autoLoad={false}
                  className="mt-3 rounded-[2px] !border-[#3A362E] !bg-[#141310]"
                />
              ) : null}
            </section>
          ))}
          {Number.isFinite(item.lat) && Number.isFinite(item.lng) ? (
            <>
              <ShockwaveLinksCard
                lat={item.lat}
                lng={item.lng}
                keywords={shockKeywords}
                lang={lang}
                className="mb-4"
              />
              {/* 작전 기상 창 1줄 — 좌표가 있는 사건의 노트를 열 때만 온디맨드 조회(5분 캐시) */}
              <div
                data-ops-weather-box
                className="mb-4 rounded-[2px] border px-2.5 py-2"
                style={{ borderColor: RULE, color: MUTED, background: WELL }}
              >
                <OpsWeatherLine lat={item.lat} lng={item.lng} lang={lang} />
              </div>
            </>
          ) : null}
          {note.nextChecks.length > 0 ? (
            <section aria-label={en ? "What to check next" : "다음 확인 지점"} data-flash-note-next-checks className="mb-2 rounded-[2px] p-3" style={{ background: WELL }}>
              <h3 className="font-mono text-micro" style={{ color: MUTED }}>
                {en ? "What to check next" : "다음 확인 지점"}
              </h3>
              <ul className="mt-1.5 space-y-1 text-caption leading-relaxed" style={{ color: BODY }}>
                {note.nextChecks.map((line) => (
                  <li key={line}>· {line}</li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <footer className="flex flex-wrap items-center gap-2 border-t px-5 py-2.5" style={{ borderColor: RULE, background: PAPER_HEAD }}>
          <button
            type="button"
            onClick={() => onOpenOriginal?.(item)}
            className="rounded-[2px] border px-2.5 py-1.5 font-mono text-micro font-semibold"
            style={{ borderColor: INK, color: INK }}
            data-flash-note-open-original
          >
            {en ? "View original in bottom drawer ▾" : "하단에서 원문 보기 ▾"}
          </button>
          <button
            type="button"
            onClick={() => onOpenDossier?.()}
            className="rounded-[2px] border px-2.5 py-1.5 font-mono text-micro font-semibold"
            style={{ borderColor: RULE, color: MUTED }}
            data-flash-note-open-dossier
          >
            {en ? "Full cross-check case file →" : "교차검증 사건 파일 전체 보기 →"}
          </button>
          <BriefCardDownloadButton input={briefInput} lang={lang} tone="parchment" />
          <p className="basis-full pt-1 text-micro leading-snug" style={{ color: FAINT }} data-flash-note-footer>
            {en
              ? "Filled by rule from the material we hold and its stored translations only. Nothing outside the source was added, and empty cells stay unconfirmed. Not investment advice."
              : "받아 둔 자료와 이미 받아 둔 번역문만 규칙으로 정리했습니다. 원문에 없는 해석은 넣지 않았고, 빈 칸은 미확인입니다. 투자 권유가 아닙니다."}
          </p>
        </footer>
      </div>
    </div>
  );
}

export default FlashNoteReportModal;
