"use client";

import { useMemo, useState } from "react";
import { useCentralBankFeed } from "@/components/globe/macro/useCentralBankFeed";
import { PM_ALERT, PM_BODY, PM_FAINT, PM_INK, PM_MUTED, PM_PAPER, PM_RULE, PM_WARN } from "@/components/globe/polymarket/paper";
import {
  CENTRAL_BANK_KEYWORD_LABELS,
  CENTRAL_BANK_META,
  CENTRAL_BANK_ORDER,
  type CentralBankCode,
  type CentralBankFeedPayload,
  type CentralBankItem,
} from "@/lib/centralBankFeed";
import type { LabelLanguage } from "@/lib/layerPrefs";

/**
 * 중앙은행 직통 발표 — Fed·ECB·BOJ 공식 RSS에서 받은 최신 발표를 기관별로 읽는다.
 *
 * 받은 항목만 그린다. 모두 못 받으면 빈칸에 그 사실만 적고 발표를 지어내지 않는다.
 * 기관 배지·중요도·발표 시각(UTC)·원문 링크·핵심어를 한 줄에 붙이고, 「본부 위치」를 누르면
 * 그 중앙은행 본부 좌표로 지구본을 옮긴다.
 */

const INITIAL_VISIBLE = 6;

function formatUtc(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const d = new Date(ts);
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mi = String(d.getUTCMinutes()).padStart(2, "0");
  return `${mm}.${dd} ${hh}:${mi} UTC`;
}

function FilterChip({
  active,
  label,
  onClick,
  bank,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  bank?: CentralBankCode | "ALL";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className="border px-1 font-mono text-micro"
      style={
        active
          ? { borderColor: PM_INK, background: PM_INK, color: PM_PAPER }
          : { borderColor: PM_RULE, color: PM_MUTED }
      }
      data-cb-filter={bank ?? "ALL"}
    >
      {label}
    </button>
  );
}

function CentralBankRow({
  item,
  lang,
  onGoToLocation,
}: {
  item: CentralBankItem;
  lang: LabelLanguage;
  onGoToLocation?: (lat: number, lng: number) => void;
}) {
  const en = lang === "en";
  const meta = CENTRAL_BANK_META[item.bank];
  const high = item.tier === "high";
  const city = meta.city[lang];
  return (
    <li className="py-1.5" data-cb-item={item.id} data-cb-bank={item.bank} data-cb-tier={item.tier}>
      <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
        <span
          className="border px-1 font-mono text-micro font-semibold"
          style={{ borderColor: PM_INK, color: PM_INK }}
          title={meta.name[lang]}
          data-cb-badge
        >
          {item.bank}
        </span>
        {high ? (
          <span
            className="border px-1 font-mono text-micro font-semibold"
            style={{ borderColor: PM_ALERT, color: PM_ALERT }}
            data-cb-high
          >
            {en ? "KEY" : "중요"}
          </span>
        ) : null}
        <time className="font-mono text-micro tabular-nums" style={{ color: PM_FAINT }} dateTime={item.publishedAt}>
          {formatUtc(item.publishedAt)}
        </time>
        {onGoToLocation ? (
          <button
            type="button"
            onClick={() => onGoToLocation(item.lat, item.lng)}
            className="ml-auto border px-1 font-mono text-micro"
            style={{ borderColor: PM_RULE, color: PM_MUTED }}
            title={en ? `Move the globe to ${city} headquarters` : `${city} 본부로 지구본 옮기기`}
            data-cb-fly={item.bank}
          >
            {en ? "HQ map" : "본부 위치"}
          </button>
        ) : null}
      </div>
      <a
        href={item.sourceUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-0.5 block text-meta leading-snug hover:underline"
        style={{ color: PM_INK }}
        title={item.bankName}
        data-cb-link
      >
        {item.title} <span aria-hidden style={{ color: PM_FAINT }}>↗</span>
      </a>
      {item.summary ? (
        <p className="mt-0.5 text-micro leading-snug" style={{ color: PM_BODY }}>
          {item.summary}
        </p>
      ) : null}
      {item.keywords.length > 0 ? (
        <div className="mt-0.5 flex flex-wrap gap-1">
          {item.keywords.map((keyword) => (
            <span
              key={keyword}
              className="border px-1 font-mono text-micro"
              style={{ borderColor: PM_RULE, color: PM_BODY }}
              data-cb-keyword={keyword}
            >
              {CENTRAL_BANK_KEYWORD_LABELS[keyword]?.[lang] ?? keyword}
            </span>
          ))}
        </div>
      ) : null}
    </li>
  );
}

/** 받은 값만 그리는 몸통 — 테스트가 고정 자료로 직접 그려 본다 */
export function CentralBankFeedBody({
  lang,
  payload,
  onGoToLocation,
}: {
  lang: LabelLanguage;
  payload: CentralBankFeedPayload;
  onGoToLocation?: (lat: number, lng: number) => void;
}) {
  const en = lang === "en";
  const [bank, setBank] = useState<"ALL" | CentralBankCode>("ALL");
  const [showAll, setShowAll] = useState(false);

  const counts = useMemo(() => {
    const out: Record<CentralBankCode, number> = { FED: 0, ECB: 0, BOJ: 0 };
    for (const item of payload.items) out[item.bank] += 1;
    return out;
  }, [payload.items]);

  const filtered = bank === "ALL" ? payload.items : payload.items.filter((item) => item.bank === bank);
  const visible = showAll ? filtered : filtered.slice(0, INITIAL_VISIBLE);
  const failedBanks = payload.sources.filter((source) => !source.ok).map((source) => source.bank);

  const selectBank = (next: "ALL" | CentralBankCode) => {
    setBank(next);
    setShowAll(false);
  };

  return (
    <section
      aria-label={en ? "Central bank direct releases" : "중앙은행 직통 발표"}
      className="border-b px-3 py-2"
      style={{ borderColor: PM_RULE, color: PM_INK }}
      data-central-bank-feed
    >
      <div className="flex items-baseline gap-2">
        <span className="font-mono text-micro uppercase tracking-[0.14em]" style={{ color: PM_MUTED }}>
          {en ? "Central bank direct" : "중앙은행 직통"}
        </span>
        <span className="ml-auto font-mono text-micro" style={{ color: PM_FAINT }}>
          Fed · ECB · BOJ
        </span>
      </div>

      {payload.items.length === 0 ? (
        <p className="mt-1 text-micro" style={{ color: PM_MUTED }} data-cb-empty>
          {en
            ? "No official release was received. Nothing is shown in its place."
            : "공식 발표를 받지 못했습니다. 빈칸으로 둡니다."}
        </p>
      ) : (
        <>
          <div className="mt-1 flex flex-wrap items-center gap-1">
            <FilterChip
              active={bank === "ALL"}
              label={en ? `All ${payload.items.length}` : `전체 ${payload.items.length}`}
              onClick={() => selectBank("ALL")}
              bank="ALL"
            />
            {CENTRAL_BANK_ORDER.map((code) => (
              <FilterChip
                key={code}
                active={bank === code}
                label={`${code} ${counts[code]}`}
                onClick={() => selectBank(code)}
                bank={code}
              />
            ))}
            {failedBanks.length > 0 ? (
              <span className="ml-auto font-mono text-micro" style={{ color: PM_WARN }} data-cb-partial>
                {en ? `${failedBanks.join("·")} unavailable` : `${failedBanks.join("·")} 못 받음`}
              </span>
            ) : null}
          </div>

          <ul className="mt-1.5">
            {visible.map((item) => (
              <CentralBankRow key={item.id} item={item} lang={lang} onGoToLocation={onGoToLocation} />
            ))}
          </ul>

          {filtered.length > INITIAL_VISIBLE ? (
            <button
              type="button"
              onClick={() => setShowAll((value) => !value)}
              className="mt-1 border-t pt-1 font-mono text-micro"
              style={{ borderColor: PM_RULE, color: PM_MUTED }}
              data-cb-more
            >
              {showAll
                ? en
                  ? "Show less"
                  : "접기"
                : en
                  ? `Show all ${filtered.length}`
                  : `전체 ${filtered.length}건 보기`}
            </button>
          ) : null}
        </>
      )}
    </section>
  );
}

export function CentralBankFeedStrip({
  lang,
  onGoToLocation,
}: {
  lang: LabelLanguage;
  /** 중앙은행 본부로 지구본을 옮긴다 — 없으면 「본부 위치」를 그리지 않는다 */
  onGoToLocation?: (lat: number, lng: number) => void;
}) {
  const { payload, loading } = useCentralBankFeed();
  if (!payload) {
    if (!loading) return null;
    return (
      <div
        className="border-b px-3 py-1.5"
        style={{ borderColor: PM_RULE }}
        data-central-bank-feed-loading
      >
        <span className="font-mono text-micro" style={{ color: PM_FAINT }}>
          {lang === "en" ? "Loading central bank releases…" : "중앙은행 발표를 불러오는 중…"}
        </span>
      </div>
    );
  }
  return <CentralBankFeedBody lang={lang} payload={payload} onGoToLocation={onGoToLocation} />;
}
