"use client";

import { useMemo, useState } from "react";
import { useDialog } from "@/hooks/useDialog";
import { zc } from "@/lib/uiStack";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { safeHttpUrl } from "@/lib/safeHttpUrl";
import {
  WAR_HISTORY_ANALOGS,
  WAR_HISTORY_ERAS,
  WAR_HISTORY_SIGNAL_DEFS,
  WAR_HISTORY_SIGNAL_ORDER,
  findWarHistoryAnalog,
  matchWarHistoryAnalogs,
  type WarHistoryAnalog,
  type WarHistorySignalTag,
} from "@/lib/warHistoryAnalogs";

/** Figma Terminal 팔레트 — 다른 터미널 HUD 부품과 같은 값 */
const TERM = {
  bg: "#02040a",
  panel: "#0f172a",
  raised: "#1e293b",
  line: "#334155",
  amber: "#f59e0b",
  cyan: "#22d3ee",
} as const;

/** 원사료 이미지 — 로드가 깨지면 깨진 아이콘 대신 단정한 아카이브 판을 그린다 */
function ArchiveFrame({ label }: { label: string }) {
  const short = label.length > 26 ? `${label.slice(0, 25)}…` : label;
  return (
    <div
      className="flex h-full w-full items-center justify-center bg-cv-termPanel"
      role="img"
      aria-label={`${label} (이미지 대체 아카이브 판)`}
      data-war-history-image-fallback
    >
      <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden>
        <rect x="6" y="6" width="308" height="188" fill={TERM.bg} stroke={TERM.line} strokeWidth="1.5" />
        <rect x="16" y="16" width="288" height="168" fill={TERM.panel} stroke={TERM.raised} />
        <line x1="16" y1="52" x2="304" y2="52" stroke={TERM.line} />
        <line x1="16" y1="150" x2="304" y2="150" stroke={TERM.line} />
        <path d="M36 150 L96 110 M76 150 L136 110 M116 150 L176 110 M156 150 L216 110" stroke={TERM.raised} strokeWidth="6" />
        <text x="24" y="40" fill={TERM.amber} fontFamily="monospace" fontSize="12" letterSpacing="1.5">
          ARCHIVE FRAME
        </text>
        <text x="24" y="92" fill="#94a3b8" fontFamily="monospace" fontSize="11">
          {short}
        </text>
        <text x="24" y="172" fill={TERM.cyan} fontFamily="monospace" fontSize="9" letterSpacing="1">
          WIKIMEDIA COMMONS · PUBLIC DOMAIN
        </text>
      </svg>
    </div>
  );
}

function ArchiveImage({ src, alt, label }: { src: string; alt: string; label: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <ArchiveFrame label={label} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-full w-full object-cover"
      data-war-history-image
    />
  );
}

function SignalChip({
  tag,
  en,
  active,
  onPress,
}: {
  tag: WarHistorySignalTag;
  en: boolean;
  active?: boolean;
  onPress?: () => void;
}) {
  const def = WAR_HISTORY_SIGNAL_DEFS[tag];
  const cls = `rounded-[2px] border px-1.5 py-0.5 font-mono text-micro leading-none transition focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber ${
    active
      ? "border-cv-amber bg-cv-amber/15 text-cv-amberText"
      : "border-cv-termLine bg-cv-termBg text-cv-termText2 hover:border-cv-amber/60 hover:text-cv-termText"
  }`;
  if (!onPress) {
    return (
      <span className={cls} title={def.hint[en ? "en" : "ko"]}>
        {def.label[en ? "en" : "ko"]}
      </span>
    );
  }
  return (
    <button type="button" onClick={onPress} aria-pressed={Boolean(active)} className={cls}>
      {def.label[en ? "en" : "ko"]}
    </button>
  );
}

function AnalogCard({
  analog,
  en,
  rank,
}: {
  analog: WarHistoryAnalog;
  en: boolean;
  rank?: number;
}) {
  const lang = en ? "en" : "ko";
  const mr = analog.marketReaction;
  return (
    <article
      data-war-history-card={analog.id}
      className="flex flex-col overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termPanel"
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-cv-termLine bg-cv-termBg">
        <ArchiveImage src={analog.image.url} alt={analog.image.alt[lang]} label={analog.title[lang]} />
        {rank ? (
          <span
            className="absolute left-2 top-2 rounded-[2px] border px-1.5 py-0.5 font-mono text-micro font-semibold leading-none"
            style={{ borderColor: TERM.amber, color: TERM.amber, background: "rgba(2,4,10,0.82)" }}
          >
            TOP {rank}
          </span>
        ) : null}
      </div>

      <div className="flex grow flex-col gap-2.5 p-3">
        <div>
          <p className="font-mono text-micro uppercase leading-none" style={{ color: TERM.cyan }}>
            {analog.eraLabel[lang]} · {analog.years[lang]}
          </p>
          <h3 className="mt-1 text-body font-semibold leading-snug text-cv-termText">{analog.title[lang]}</h3>
          <p className="mt-0.5 font-mono text-micro text-cv-termMuted">{analog.region[lang]}</p>
        </div>

        <p className="text-meta leading-relaxed text-cv-termText2">{analog.lesson[lang]}</p>

        <div>
          <p className="mb-1 font-mono text-micro uppercase text-cv-termMuted">
            {en ? "SHARED OMENS" : "닮은 전조 신호"}
          </p>
          <div className="mb-1.5 flex flex-wrap gap-1">
            {analog.tags.map((tag) => (
              <SignalChip key={tag} tag={tag} en={en} />
            ))}
          </div>
          <ul className="space-y-1">
            {analog.sharedSignals.map((signal) => (
              <li key={signal.en} className="flex gap-1.5 text-micro leading-relaxed text-cv-termText">
                <span aria-hidden className="mt-[0.45rem] h-1 w-1 shrink-0" style={{ background: TERM.amber }} />
                <span>{signal[lang]}</span>
              </li>
            ))}
          </ul>
        </div>

        <ol className="space-y-1.5 border-l border-cv-termLine pl-2.5" data-war-history-phases>
          <li className="text-micro leading-relaxed text-cv-termText2">
            <span className="mr-1.5 font-mono text-cv-amberText">D-30</span>
            {analog.phases.pre[lang].replace(/^D-30\s*·\s*/, "")}
          </li>
          <li className="text-micro leading-relaxed text-cv-termText2">
            <span className="mr-1.5 font-mono" style={{ color: TERM.cyan }}>
              D-Day
            </span>
            {analog.phases.onset[lang].replace(/^D-Day\s*·\s*/, "")}
          </li>
          <li className="text-micro leading-relaxed text-cv-termText2">
            <span className="mr-1.5 font-mono text-cv-termText">D+30</span>
            {analog.phases.after[lang].replace(/^D\+30\s*·\s*/, "")}
          </li>
        </ol>

        <section
          className="border-l-2 bg-cv-termBg/70 px-2.5 py-2"
          style={{ borderColor: TERM.cyan }}
          data-war-history-counter
        >
          <p className="font-mono text-micro font-semibold uppercase" style={{ color: TERM.cyan }}>
            {en ? "WHY THIS TIME COULD DIVERGE" : "결정적으로 다른 점 / 반례"}
          </p>
          <p className="mt-1 text-micro leading-relaxed text-cv-termText">{analog.counterThesis[lang]}</p>
        </section>

        {mr ? (
          <section className="border-t border-cv-termLine pt-2" data-war-history-market={analog.id}>
            <p className="font-mono text-micro font-semibold uppercase text-cv-amberText">
              {en ? `DOCUMENTED MARKET REACTION · ${mr.window.en}` : `실제 시장·원자재 반응 · ${mr.window.ko}`}
            </p>
            <dl className="mt-1.5 space-y-1.5">
              {mr.facts.map((fact) => (
                <div key={fact.label.en}>
                  <dt className="font-mono text-micro text-cv-termMuted">{fact.label[lang]}</dt>
                  <dd className="text-micro leading-relaxed text-cv-termText">{fact.value[lang]}</dd>
                </div>
              ))}
            </dl>
            <ul className="mt-1.5 space-y-0.5">
              {mr.sources.map((source) => {
                const href = safeHttpUrl(source.url);
                return (
                  <li key={source.url} className="text-micro leading-snug text-cv-termMuted">
                    {en ? "Source: " : "출처: "}
                    {href ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline decoration-cv-termLine underline-offset-2 hover:text-cv-amberText"
                      >
                        {source.name}
                      </a>
                    ) : (
                      source.name
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ) : (
          <p
            className="border-t border-cv-termLine/60 pt-2 text-micro leading-relaxed text-cv-termMuted"
            data-war-history-no-market
          >
            {en
              ? "This case predates 1970, so no market tick is attached. Only the structural pattern is compared."
              : "1970년 이전 사례라 시세 수치를 붙이지 않는다. 구조적 패턴만 견준다."}
          </p>
        )}

        <p className="mt-auto text-micro leading-snug text-cv-termMuted">
          {analog.image.license} ·{" "}
          <a
            href={analog.image.pageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-cv-termLine underline-offset-2 hover:text-cv-amberText"
          >
            Wikimedia Commons
          </a>{" "}
          · {analog.image.credit}
        </p>
      </div>
    </article>
  );
}

export type WarHistoryAnalogModalProps = {
  open: boolean;
  onClose: () => void;
  lang: LabelLanguage;
  /** 지금 들어오는 속보·사안 제목을 합친 글. 있으면 검색어가 비었을 때 이것으로 TOP 3를 고른다 */
  liveContext?: string | null;
};

/**
 * 인류 전쟁사 패턴 분석 창 — 화면 정중앙에 선다.
 *
 * 위에서부터 두괄식 결론 한 문장, 지금 사안으로 TOP 3를 고르는 입력칸과 신호 칩,
 * 과거 원사료 이미지가 붙은 TOP 3 비교 카드, 전체 사례 목록 순이다.
 * 수치는 1970년 이후 사례에만 출처와 함께 싣고, 1970년 이전 사례는 구조만 견준다.
 */
export function WarHistoryAnalogModal({ open, onClose, lang, liveContext }: WarHistoryAnalogModalProps) {
  const en = lang === "en";
  const dialogRef = useDialog<HTMLDivElement>({
    open,
    onClose,
    initialFocus: "[data-war-history-close]",
  });
  const [query, setQuery] = useState("");
  const [presetTags, setPresetTags] = useState<WarHistorySignalTag[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const trimmed = query.trim();
  const contextText = (liveContext ?? "").trim();

  const result = useMemo(() => {
    if (trimmed) return matchWarHistoryAnalogs({ text: trimmed, tags: presetTags });
    if (presetTags.length > 0) return matchWarHistoryAnalogs({ tags: presetTags });
    if (contextText) return matchWarHistoryAnalogs(contextText);
    return matchWarHistoryAnalogs(null);
  }, [trimmed, presetTags, contextText]);

  if (!open) return null;

  const basis = trimmed
    ? en
      ? "Based on what you typed"
      : "직접 입력한 사안 기준"
    : presetTags.length > 0
      ? en
        ? "Based on the selected signals"
        : "고른 신호 기준"
      : contextText
        ? en
          ? "Based on the latest live flashes"
          : "지금 들어온 속보 기준"
        : en
          ? "Default three from the archive"
          : "아카이브 기본 3건";

  const togglePreset = (tag: WarHistorySignalTag) =>
    setPresetTags((cur) => (cur.includes(tag) ? cur.filter((t) => t !== tag) : [...cur, tag]));

  const selected = selectedId ? findWarHistoryAnalog(selectedId) : null;
  const topIds = new Set(result.top.map((m) => m.analog.id));
  const topOne = result.top[0]?.analog ?? null;

  return (
    <div
      className={`fixed inset-0 flex items-center justify-center bg-black/75 p-2 sm:p-3 md:p-4 ${zc("gate")}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      data-war-history-backdrop
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="war-history-modal-title"
        tabIndex={-1}
        data-war-history-modal
        className="flex max-h-[94dvh] w-full max-w-[66rem] flex-col overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termBg text-cv-termText shadow-[0_24px_64px_rgba(0,0,0,0.75)] outline-none"
      >
        {/* 머리 — 제목과 닫기 */}
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-cv-termLine bg-cv-termPanel px-4 py-3">
          <div className="min-w-0">
            <p className="font-mono text-micro uppercase tracking-wide" style={{ color: TERM.cyan }}>
              {en
                ? `HISTORICAL WAR PATTERN ANALOGS · ${WAR_HISTORY_ANALOGS.length} CASES`
                : `인류 전쟁사 패턴 분석 · ${WAR_HISTORY_ANALOGS.length}개 사례`}
            </p>
            <h2
              id="war-history-modal-title"
              className="mt-0.5 text-lg font-semibold leading-tight text-cv-termText md:text-xl"
            >
              {en ? "What past wars looked like just before they began" : "과거 전쟁은 발발 전후에 어떻게 흘렀나"}
            </h2>
            <p className="mt-1 text-micro leading-snug text-cv-termMuted">
              {en
                ? "Structural omens from human war history, set against what is happening now. A precedent does not predict the ending."
                : "인류 전쟁사에서 되풀이된 전조를 지금 사안과 견줍니다. 과거가 결말을 알려 주지는 않습니다."}
            </p>
          </div>
          <button
            type="button"
            data-war-history-close
            onClick={onClose}
            aria-label={en ? "Close war history analogs" : "전쟁사 패턴 분석 창 닫기"}
            className="shrink-0 rounded-[2px] border border-cv-termLine bg-cv-termBg px-2.5 py-1 font-mono text-micro text-cv-termText2 transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
          >
            {en ? "ESC · Close" : "ESC · 닫기"}
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {/* 두괄식 배너 */}
          <section
            className="border-b border-cv-termLine bg-cv-termPanel px-4 py-4"
            data-war-history-insight
            aria-label={en ? "Bottom line" : "결론 먼저"}
          >
            <p className="font-mono text-micro font-semibold uppercase tracking-wide text-cv-amberText">
              {en ? "BOTTOM LINE" : "결론 먼저"}
            </p>
            <p className="mt-1.5 text-base font-semibold leading-snug text-cv-termText md:text-lg">
              {result.insight[en ? "en" : "ko"]}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-micro text-cv-termMuted">{basis}</span>
              {result.matchedTags.map((tag) => (
                <SignalChip key={tag} tag={tag} en={en} active />
              ))}
            </div>
            {topOne ? (
              <div
                className="mt-3 border-l-2 bg-cv-termBg/70 px-3 py-2"
                style={{ borderColor: TERM.cyan }}
                data-war-history-divergence
              >
                <p className="font-mono text-micro font-semibold uppercase" style={{ color: TERM.cyan }}>
                  {en ? "WHY THIS TIME COULD DIVERGE" : "결정적으로 다른 점 / 반례"}
                </p>
                <p className="mt-1 text-meta leading-relaxed text-cv-termText">
                  <span className="font-semibold text-cv-termText">
                    {topOne.title[en ? "en" : "ko"]} ·{" "}
                  </span>
                  {topOne.counterThesis[en ? "en" : "ko"]}
                </p>
              </div>
            ) : null}
          </section>

          <div className="space-y-5 px-4 py-4">
            {/* 지금 사안 입력 + 신호 칩 */}
            <section aria-label={en ? "Match current issue" : "지금 사안으로 맞추기"}>
              <label htmlFor="war-history-query" className="font-mono text-micro uppercase text-cv-termMuted">
                {en ? "Type the current issue" : "지금 사안 한 줄로 적기"}
              </label>
              <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                <input
                  id="war-history-query"
                  data-war-history-query
                  type="text"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={
                    en
                      ? "e.g. Strait of Hormuz blockade, troop buildup, oil spike"
                      : "예: 호르무즈 해협 봉쇄, 국경 병력 집결, 유가 급등"
                  }
                  className="min-w-0 flex-1 rounded-[2px] border border-cv-termLine bg-cv-termPanel px-2.5 py-1.5 text-meta text-cv-termText placeholder:text-cv-termMuted focus:border-cv-amber/70 focus:outline-none"
                />
                {(trimmed || presetTags.length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setPresetTags([]);
                    }}
                    className="shrink-0 rounded-[2px] border border-cv-termLine bg-cv-termBg px-2.5 py-1.5 font-mono text-micro text-cv-termText2 transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
                  >
                    {en ? "Reset" : "초기화"}
                  </button>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {WAR_HISTORY_SIGNAL_ORDER.map((tag) => (
                  <SignalChip
                    key={tag}
                    tag={tag}
                    en={en}
                    active={presetTags.includes(tag)}
                    onPress={() => togglePreset(tag)}
                  />
                ))}
              </div>
            </section>

            {/* TOP 3 비교 카드 */}
            <section aria-label={en ? "Top three historical analogs" : "가장 닮은 과거 3건"}>
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h3 className="text-body font-semibold text-cv-termText">
                  {en ? "Closest three precedents" : "가장 닮은 과거 3건"}
                </h3>
                <span className="font-mono text-micro text-cv-termMuted">
                  {en ? "Matched by signal overlap, recent cases first on ties" : "신호가 겹치는 만큼 순위를 매기고, 같으면 최근 사례를 앞에 둔다"}
                </span>
              </div>
              <div className="grid gap-3 md:grid-cols-3" data-war-history-top>
                {result.top.map((match, index) => (
                  <AnalogCard key={match.analog.id} analog={match.analog} en={en} rank={index + 1} />
                ))}
              </div>
            </section>

            {/* 전체 전쟁사 패턴 — 눌러서 자세히 */}
            <section aria-label={en ? "All historical patterns" : "전체 전쟁사 패턴"}>
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h3 className="text-body font-semibold text-cv-termText">
                  {en ? `All patterns in the archive (${WAR_HISTORY_ANALOGS.length})` : `전체 전쟁사 패턴 (${WAR_HISTORY_ANALOGS.length})`}
                </h3>
                <span className="font-mono text-micro text-cv-termMuted">
                  {en ? "Select one to open its card" : "하나를 누르면 위에 상세 카드가 열린다"}
                </span>
              </div>
              <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                {WAR_HISTORY_ANALOGS.map((analog) => {
                  const isSelected = selectedId === analog.id;
                  return (
                    <button
                      key={analog.id}
                      type="button"
                      data-war-history-archive-item={analog.id}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedId(isSelected ? null : analog.id)}
                      className={`flex flex-col gap-0.5 rounded-[2px] border px-2.5 py-2 text-left transition focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber ${
                        isSelected
                          ? "border-cv-amber bg-cv-amber/10"
                          : "border-cv-termLine bg-cv-termPanel hover:border-cv-amber/60"
                      }`}
                    >
                      <span className="flex items-center justify-between gap-2 font-mono text-micro text-cv-termMuted">
                        <span>{analog.eraLabel[en ? "en" : "ko"]}</span>
                        <span>{analog.years[en ? "en" : "ko"]}</span>
                      </span>
                      <span className="text-meta font-semibold leading-snug text-cv-termText">
                        {analog.title[en ? "en" : "ko"]}
                        {topIds.has(analog.id) ? (
                          <span className="ml-1.5 font-mono text-micro text-cv-amberText">TOP</span>
                        ) : null}
                      </span>
                      <span className="line-clamp-2 text-micro leading-snug text-cv-termText2">
                        {analog.lesson[en ? "en" : "ko"]}
                      </span>
                    </button>
                  );
                })}
              </div>
              {selected ? (
                <div className="mt-3 max-w-[26rem]" data-war-history-selected={selected.id}>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <p className="font-mono text-micro uppercase text-cv-termMuted">
                      {en ? `Selected · ${selected.eraLabel.en}` : `고른 사례 · ${selected.eraLabel.ko}`}
                    </p>
                    <button
                      type="button"
                      onClick={() => setSelectedId(null)}
                      className="rounded-[2px] border border-cv-termLine px-2 py-0.5 font-mono text-micro text-cv-termText2 hover:border-cv-amber/60 hover:text-cv-amberText"
                    >
                      {en ? "Close card" : "카드 닫기"}
                    </button>
                  </div>
                  <AnalogCard analog={selected} en={en} />
                </div>
              ) : null}
            </section>

            <p className="text-micro leading-relaxed text-cv-termMuted">
              {en
                ? `Eras: ${Object.values(WAR_HISTORY_ERAS)
                    .map((e) => e.en)
                    .join(" · ")}. Market and shipping figures are attached only to cases from 1970 onward, and only from the sources shown.`
                : `시대 구분: ${Object.values(WAR_HISTORY_ERAS)
                    .map((e) => e.ko)
                    .join(" · ")}. 시장·해운 수치는 1970년 이후 사례에만, 표시된 출처의 기록만 싣는다.`}
            </p>
          </div>
        </div>

        <footer className="shrink-0 border-t border-cv-termLine bg-cv-termPanel px-4 py-2 text-micro leading-snug text-cv-termMuted">
          {en
            ? "Past cases do not forecast the outcome. Archival images: Wikimedia Commons, public domain only."
            : "과거 사례는 결말을 예고하지 않습니다. 원사료 이미지는 Wikimedia Commons의 퍼블릭 도메인 파일만 씁니다."}
        </footer>
      </div>
    </div>
  );
}
