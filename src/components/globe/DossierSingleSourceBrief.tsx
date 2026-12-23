"use client";

import type { StackItem } from "@/lib/incidentStack/build";
import { stackSourceName } from "@/lib/incidentStack/build";
import { stripRawUrls } from "@/lib/parchmentText";
import { safeHttpUrl } from "@/lib/safeHttpUrl";
import type { SingleSourceMode } from "@/lib/dossier/singleSourceMode";

/**
 * 슬림 「단신 뷰」 — 단독 보도 1건짜리 속보 전용.
 *
 * 교차 근거(다른 매체 보도·공식 문서)가 아직 한 건뿐인 속보에 카니우식 쟁점 표(01~06)를
 * 씌우면 빈 02행·03행만 늘어난다. 그래서 그 틀을 열지 않고 이 네 가지만 깔끔하게 놓는다.
 *  1) 매체 · 발행 시각 (제목은 바로 위 머리말이 쓴다)
 *  2) 한 줄 정직 배지 — "단독 보도(1건) — 추가 교차 근거·공식 발표 대기 중"
 *  3) RSS가 원래 준 리드·발췌(1~3줄) — 없으면 비운다. 지어내지 않는다.
 *  4) 「원문 전체 읽기 ↗」 — 실제 http(s) 주소가 있을 때만 그린다.
 *
 * 후속 보도나 공식 원문이 붙으면 `assessSingleSourceMode`가 false를 돌려주고
 * 화면은 자동으로 풀 카니우 보고서로 넓어진다.
 */

const INK = "#141310";
const BODY = "#3A362E";
const MUTED = "#5B4F3D";
const FAINT = "#665E50";
const RULE = "#DDD4C3";

function utcStamp(at: number | null | undefined, en: boolean): string {
  if (at == null || !Number.isFinite(at)) return en ? "time unknown" : "시각 없음";
  return `${new Date(at).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

export type DossierSingleSourceBriefProps = {
  en: boolean;
  item: StackItem;
  /** `assessSingleSourceMode`가 돌려준 배지 문구 */
  badge: SingleSourceMode["badge"];
};

export function DossierSingleSourceBrief({ en, item, badge }: DossierSingleSourceBriefProps) {
  const lang: "ko" | "en" = en ? "en" : "ko";
  const outlet = stackSourceName(item);
  const sourceUrl = safeHttpUrl(item.url ?? item.liveua?.sourceUrl ?? null);
  // RSS·원 게시물이 원래 준 본문만 쓴다. 없으면 빈 채로 둔다(제목으로 대신 채우지 않는다).
  const rawLead = en
    ? item.detailEn ?? item.liveua?.body ?? item.detail ?? ""
    : item.detail ?? item.liveua?.bodyKo ?? item.liveua?.body ?? item.detailEn ?? "";
  const flat = stripRawUrls(rawLead).replace(/\s+/g, " ").trim();
  const lead = flat.length > 420 ? `${flat.slice(0, 419).trim()}…` : flat;

  return (
    <section aria-label={en ? "Single-source dispatch" : "단독 단신"} data-dossier-single-source className="pb-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b pb-1.5" style={{ borderColor: RULE }}>
        <p className="font-mono text-micro uppercase tracking-[0.14em]" style={{ color: FAINT }}>
          {en ? "Dispatch · single source" : "단신 · 단독 보도"}
        </p>
        <p className="font-mono text-micro tabular-nums" style={{ color: FAINT }} data-single-source-meta>
          {outlet}
          {item.at ? ` · ${utcStamp(item.at, en)}` : ""}
        </p>
      </div>

      <p
        className="mt-3 inline-flex max-w-full border px-2 py-1 font-mono text-micro font-semibold leading-snug"
        style={{ borderColor: "#C9B48A", color: MUTED, background: "rgba(239,224,188,0.45)" }}
        data-single-source-badge
      >
        {badge[lang]}
      </p>

      {lead ? (
        <p
          className="mt-3 line-clamp-3 max-w-[54rem] font-parchment text-[19px] leading-[1.55] sm:text-[21px]"
          style={{ color: BODY }}
          data-single-source-lead
        >
          {lead}
        </p>
      ) : null}

      {sourceUrl ? (
        <div className="mt-4">
          <a
            href={sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 border px-3 py-1.5 text-caption font-semibold"
            style={{ borderColor: "rgba(107,74,34,0.45)", color: INK, background: "rgba(239,224,188,0.55)" }}
            data-single-source-link
          >
            {en ? "Read the full original" : "원문 전체 읽기"}
            <span aria-hidden>↗</span>
          </a>
        </div>
      ) : null}
    </section>
  );
}
