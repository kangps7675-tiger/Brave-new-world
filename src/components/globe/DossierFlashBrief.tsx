"use client";

import type { StackItem } from "@/lib/incidentStack/build";
import { stackSourceName } from "@/lib/incidentStack/build";
import type { FlashVerdictInfo } from "@/lib/news/flashVerdict";
import { targetClaimText } from "@/lib/dossierClaims";
import { stripRawUrls } from "@/lib/parchmentText";
import { ParchmentSourceButton } from "@/components/ParchmentSourceButton";

/**
 * 단신 카드 — 방금 뜬 소식 한 건을 종이 위에 한 장으로 놓는다.
 *
 * 6칸 검증표는 교차 확인이 붙은 사안의 자리다. 한 매체뿐인 단신에 그 표를 채우면
 * 빈칸이 늘고 없는 근거를 끌어오게 된다. 그래서 단신은 여기서 끝낸다.
 *  - 핵심 한 줄: 원문이 쓴 첫 문장을 그대로 줄인 것
 *  - 출처: 매체 이름·시각·원문 링크
 *  - 왜 표를 열지 않았는지 한 줄 (`why`)
 *
 * 없는 것을 만들지 않는다. 시각·매체가 없으면 그 자리를 비우고, 원문 주소가 없으면 링크를 그리지 않는다.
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

export type DossierFlashBriefProps = {
  en: boolean;
  item: StackItem;
  verdict: Pick<FlashVerdictInfo, "verdict" | "independentCount" | "sources" | "partyOnly">;
  /** 단신으로 둔 이유 — `dossierDepthFor`가 만든 문장 */
  why: { ko: string; en: string };
};

export function DossierFlashBrief({ en, item, verdict, why }: DossierFlashBriefProps) {
  const lang = en ? "en" : "ko";
  // 생 URL은 양피지 글자로 띄우지 않는다 — 주소는 아래 「원문 열기」 버튼으로만 연다
  const core = stripRawUrls(targetClaimText(item)) || stripRawUrls(item.title);
  const body = stripRawUrls(item.detail ?? item.liveua?.bodyKo ?? item.liveua?.body ?? "")
    .replace(/\s+/g, " ")
    .trim();
  // 핵심 한 줄이 본문 앞머리에서 왔으면 그 뒷부분만 아래에 붙인다 — 같은 문장을 두 번 쓰지 않는다.
  // 잘린 자리가 낱말 중간이면 붙이지 않는다. 예전에는 "…answering t" + "he call of Benjamin Netanyahu."처럼
  // 한 낱말이 쪼개져 다음 줄이 시작됐다(2026-12-13 가독성 점검).
  const corePlain = core.replace(/…$/, "").trimEnd();
  const tail = body && corePlain && body.startsWith(corePlain) ? body.slice(corePlain.length) : "";
  const rest = /^[\s,.;:!?)\]]/.test(tail) ? tail.trim() : "";
  const outlet = stackSourceName(item);
  const url = item.url || item.liveua?.sourceUrl || null;
  const others = verdict.sources.filter((name) => name && name !== outlet);

  return (
    <section aria-label={en ? "One-line dispatch" : "단신"} data-dossier-flash-brief className="pb-1">
      <div className="flex items-baseline justify-between gap-3 border-b pb-1.5" style={{ borderColor: RULE }}>
        <p className="font-mono text-micro uppercase tracking-[0.14em]" style={{ color: FAINT }}>
          {en ? "Dispatch · one source" : "단신 · 원문 한 곳"}
        </p>
        <p className="font-mono text-micro tabular-nums" style={{ color: FAINT }}>
          {outlet}
          {item.at ? ` · ${utcStamp(item.at, en)}` : ""}
        </p>
      </div>

      <div className="flex flex-col gap-2 py-4 sm:flex-row sm:gap-6">
        <p
          className="shrink-0 whitespace-pre-line font-mono text-micro uppercase leading-[1.5] tracking-[0.11em] sm:w-[5.25rem]"
          style={{ color: FAINT }}
        >
          {en ? "In one\nline" : "핵심\n한 줄"}
        </p>
        <div className="min-w-0 flex-1">
          <p className="font-parchment text-[19px] leading-[1.4] sm:text-[22px]" style={{ color: INK }}>
            {core}
          </p>
          {rest ? (
            <p className="mt-2.5 max-w-[54rem] text-body leading-[1.7]" style={{ color: BODY }}>
              {rest.length > 220 ? `${rest.slice(0, 219).trim()}…` : rest}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t pt-2.5" style={{ borderColor: RULE }}>
        {url ? (
          <ParchmentSourceButton href={url} en={en} tone="parchment" source="flash" className="shrink-0" />
        ) : (
          <span className="text-meta" style={{ color: MUTED }}>
            {en ? "The original link was not received." : "원문 주소를 받지 못했습니다."}
          </span>
        )}
        <span className="font-mono text-micro font-semibold" style={{ color: MUTED }} data-flash-outlet>
          {outlet}
        </span>
        {others.length > 0 ? (
          <span className="font-mono text-micro" style={{ color: FAINT }}>
            {en ? `Also reported: ${others.join(", ")}` : `같이 보도: ${others.join(", ")}`}
          </span>
        ) : null}
      </div>

      <p className="mt-2 max-w-[54rem] text-meta leading-[1.6]" style={{ color: FAINT }} data-flash-depth-why>
        {why[lang]}
      </p>
    </section>
  );
}
