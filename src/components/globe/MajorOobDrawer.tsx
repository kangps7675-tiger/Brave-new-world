"use client";

/**
 * 전군 편제 드로어 — 지휘부 마커를 **클릭**했을 때 열린다.
 *
 * - 데스크톱: 오른쪽에서 밀려 들어오는 사이드 드로어.
 * - 모바일(<768px): 아래에서 올라오는 바텀 시트(가로 넘침 없이 390px에서 읽히게).
 * - 호버로는 열리지 않는다(호버는 지도 위 가벼운 미리보기 카드만).
 * - 내용: ① 지휘부·계층·하위 지휘부 ② 연결된 추적 함정(실제 배치 기록만)과 공개 위치·기준일
 *   ③ 이미 받아 둔 실시간 속보 가운데 이 지휘부에 걸리는 최근 동향(없으면 솔직한 빈 상태)
 *   ④ 이 권역의 훈련 연장·다축 수렴 관측(없으면 빈 상태) ⑤ 공식·공개 출처 링크.
 * - `prefers-reduced-motion`에서는 슬라이드 모션을 끈다.
 */

import { useEffect, useState } from "react";
import {
  MAJOR_OOB_BRANCH_LABEL,
  MAJOR_OOB_CONFIDENCE_LABEL,
  MAJOR_OOB_COUNTRY_LABEL,
  majorOobAncestry,
  majorOobChildrenOf,
  majorOobNodeById,
  majorOobNodesAtSite,
  majorOobSiblings,
} from "@/data/majorMilitaryOob";
import type { MajorOobFlagshipLink } from "@/lib/majorOobFlagshipLinks";
import type { OobActivityMatch } from "@/lib/majorOobActivity";
import {
  CONVERGENCE_AXIS_LABEL,
  type ConvergenceObservation,
} from "@/lib/exerciseConvergenceWatch";
import { MAJOR_OOB_BRANCH_COLOR } from "@/lib/majorOobIcon";
import { zc } from "@/lib/uiStack";

export type MajorOobDrawerProps = {
  lang: "ko" | "en";
  siteId: string;
  nodeId: string;
  flagshipLinks: readonly MajorOobFlagshipLink[];
  activity: readonly OobActivityMatch[];
  observations: readonly ConvergenceObservation[];
  onSelectNode: (nodeId: string) => void;
  onFlyToHq: () => void;
  onFlyToFlagship: (assetId: string) => void;
  onClose: () => void;
};

function stamp(at: number): string {
  if (!Number.isFinite(at) || at <= 0) return "";
  return new Date(at).toISOString().slice(0, 16).replace("T", " ") + "Z";
}

export function MajorOobDrawer({
  lang,
  siteId,
  nodeId,
  flagshipLinks,
  activity,
  observations,
  onSelectNode,
  onFlyToHq,
  onFlyToFlagship,
  onClose,
}: MajorOobDrawerProps) {
  const en = lang === "en";
  const node = majorOobNodeById(nodeId);
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!node) return null;

  const ancestry = majorOobAncestry(node.id);
  const children = majorOobChildrenOf(node.id);
  const siblings = majorOobSiblings(node.id);
  const siteNodes = majorOobNodesAtSite(siteId).filter((n) => n.id !== node.id);
  const country = MAJOR_OOB_COUNTRY_LABEL[node.country];
  const branch = MAJOR_OOB_BRANCH_LABEL[node.branch];
  const branchColor = MAJOR_OOB_BRANCH_COLOR[node.branch];

  const sourceNodes = [node, ...ancestry.filter((a) => a.id !== node.id)];
  const sourceLinks: Array<{ key: string; label: string; url: string; hint: string }> = [];
  const seenUrls = new Set<string>();
  for (const s of sourceNodes) {
    if (!seenUrls.has(s.sourceUrl)) {
      seenUrls.add(s.sourceUrl);
      sourceLinks.push({ key: `src-${s.id}`, label: en ? s.sourceLabel : `${s.nameKo} · ${s.sourceLabel}`, url: s.sourceUrl, hint: s.asOf });
    }
    if (s.officialUrl && !seenUrls.has(s.officialUrl)) {
      seenUrls.add(s.officialUrl);
      sourceLinks.push({ key: `off-${s.id}`, label: en ? `${s.nameEn} official site` : `${s.nameKo} 공식 홈페이지`, url: s.officialUrl, hint: s.asOf });
    }
  }

  return (
    <aside
      role="dialog"
      aria-label={en ? "Order of battle details" : "전군 편제 상세"}
      data-major-oob-drawer={siteId}
      data-major-oob-node={node.id}
      className={`fixed inset-x-0 bottom-0 ${zc("panel")} max-h-[78vh] w-full overflow-hidden rounded-t-lg border border-cv-termLine bg-cv-termPanel text-cv-termText shadow-2xl motion-reduce:transition-none motion-reduce:transform-none transition-transform duration-300 ease-out md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[400px] md:max-w-[92vw] md:rounded-none md:border-l ${
        entered ? "translate-y-0 md:translate-x-0" : "translate-y-full md:translate-x-full"
      }`}
    >
      <div className="flex max-h-[78vh] flex-col md:h-full md:max-h-none">
        {/* 헤더 */}
        <div className="flex shrink-0 items-start gap-2 border-b border-cv-termLine px-3 py-2.5">
          <span
            aria-hidden
            className="mt-1 inline-block h-2.5 w-2.5 shrink-0 rotate-45"
            style={{ backgroundColor: branchColor }}
          />
          <div className="min-w-0 flex-1">
            <div className="font-mono text-micro uppercase tracking-wide text-cv-termMuted">
              {country.flag} {en ? country.en : country.ko} · {en ? branch.en : branch.ko}
              {node.abbr ? ` · ${node.abbr}` : ""}
            </div>
            <h2 className="truncate text-sm font-semibold leading-tight" data-major-oob-title>
              {en ? node.nameEn : node.nameKo}
            </h2>
            <div className="mt-0.5 truncate text-[11px] text-cv-termMuted">
              {en ? node.hqEn : node.hqKo}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={en ? "Close" : "닫기"}
            data-major-oob-close
            className="shrink-0 rounded-[2px] border border-cv-termLine px-1.5 py-0.5 font-mono text-micro text-cv-termMuted hover:border-cv-amber/60 hover:text-cv-termText"
          >
            ✕
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-2.5 text-[12px] leading-snug">
          {/* 계층 경로 */}
          <section aria-label={en ? "Chain of command" : "지휘 계통"} data-major-oob-hierarchy>
            <ol className="flex flex-wrap items-center gap-1 font-mono text-micro">
              {ancestry.map((a, i) => {
                const last = i === ancestry.length - 1;
                return (
                  <li key={a.id} className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onSelectNode(a.id)}
                      className={`rounded-[2px] border px-1 py-0.5 ${
                        last
                          ? "border-cv-amber/70 bg-cv-amber/15 font-bold text-cv-amberText"
                          : "border-cv-termLine text-cv-termMuted hover:border-cv-amber/60 hover:text-cv-termText"
                      }`}
                    >
                      {en ? (a.abbr ?? a.nameEn) : a.nameKo}
                    </button>
                    {!last ? <span className="text-cv-termMuted">›</span> : null}
                  </li>
                );
              })}
            </ol>
            <p className="mt-1.5 text-cv-termText/90" data-major-oob-role>
              {en ? node.roleEn : node.roleKo}
            </p>
            <p className="mt-1 text-[11px] text-cv-termMuted">
              {en ? "Status" : "확인 등급"}: {en ? MAJOR_OOB_CONFIDENCE_LABEL[node.confidence].en : MAJOR_OOB_CONFIDENCE_LABEL[node.confidence].ko}
              {" · "}
              {node.coordPrecision === "base" ? (en ? "base coordinates" : "기지 좌표") : en ? "city-centre coordinates" : "도시 중심 좌표"}
              {" · "}
              {en ? `as of ${node.asOf}` : `확인일 ${node.asOf}`}
            </p>
          </section>

          {/* 하위·형제·같은 본부 지휘부 */}
          {children.length > 0 || siblings.length > 0 || siteNodes.length > 0 ? (
            <section aria-label={en ? "Related commands" : "하위·연관 지휘부"} data-major-oob-related>
              {children.length > 0 ? (
                <div className="mb-1.5">
                  <div className="font-mono text-micro text-cv-termMuted">{en ? "SUBORDINATE" : "하위 지휘부"}</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {children.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onSelectNode(c.id)}
                        className="rounded-[2px] border border-cv-termLine px-1.5 py-0.5 text-[11px] hover:border-cv-amber/60"
                      >
                        {en ? c.nameEn : c.nameKo}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              {siblings.length > 0 ? (
                <div className="mb-1.5">
                  <div className="font-mono text-micro text-cv-termMuted">{en ? "SIBLING COMMANDS" : "형제 지휘부"}</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {siblings.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onSelectNode(c.id)}
                        className="rounded-[2px] border border-cv-termLine px-1.5 py-0.5 text-[11px] hover:border-cv-amber/60"
                      >
                        {en ? c.nameEn : c.nameKo}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              {siteNodes.length > 0 ? (
                <div>
                  <div className="font-mono text-micro text-cv-termMuted">{en ? "SAME HEADQUARTERS" : "같은 본부"}</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {siteNodes.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onSelectNode(c.id)}
                        className="rounded-[2px] border border-cv-termLine px-1.5 py-0.5 text-[11px] hover:border-cv-amber/60"
                      >
                        {en ? c.nameEn : c.nameKo}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </section>
          ) : null}

          {/* 연결된 추적 함정 */}
          <section aria-label={en ? "Linked tracked flagship" : "연결된 추적 함정"} data-major-oob-flagships>
            <div className="flex items-center justify-between gap-2">
              <div className="font-mono text-micro text-cv-termMuted">
                {en ? "LINKED TRACKED ASSETS" : "연결된 추적 함정 (공개 배치 기록)"}
              </div>
              <button
                type="button"
                onClick={onFlyToHq}
                data-major-oob-fly-hq
                className="rounded-[2px] border border-cv-termLine px-1.5 py-0.5 font-mono text-micro text-cv-termMuted hover:border-cv-amber/60 hover:text-cv-termText"
              >
                {en ? "Fly to HQ" : "본부로 이동"}
              </button>
            </div>
            {flagshipLinks.length > 0 ? (
              <ul className="mt-1.5 space-y-1.5">
                {flagshipLinks.map((link) => (
                  <li key={`${link.asset.origin}:${link.asset.id}`} className="rounded-[2px] border border-cv-termLine bg-cv-termBg/60 p-2">
                    <div className="font-semibold">
                      {en ? link.asset.name : (link.asset.nameKo ?? link.asset.name)}
                      <span className="ml-1 font-mono text-micro text-cv-termMuted">{link.asset.hull}</span>
                    </div>
                    <div className="text-[11px] text-cv-termMuted">
                      {en && link.asset.locationEn ? link.asset.locationEn : link.asset.location}
                      {link.asset.asOf ? ` · ${en ? "as of" : "기준일"} ${link.asset.asOf}` : ""}
                    </div>
                    <div className="mt-1 text-[11px] text-cv-termText/80">{en ? link.basisEn : link.basisKo}</div>
                    <div className="mt-1 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onFlyToFlagship(link.asset.id)}
                        data-major-oob-fly-flagship={link.asset.id}
                        className="rounded-[2px] border border-cv-amber/60 px-1.5 py-0.5 font-mono text-micro text-cv-amberText hover:bg-cv-amber/15"
                      >
                        {en ? "Fly to position ↗" : "공개 위치로 이동 ↗"}
                      </button>
                      {link.asset.evidenceUrl ? (
                        <a
                          href={link.asset.evidenceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] underline"
                        >
                          {en ? "Source" : "출처"}
                        </a>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-[11px] text-cv-termMuted" data-major-oob-no-flagship>
                {en
                  ? "No tracked flagship matched in the repo data. Click goes to the HQ coordinate."
                  : "저장소 자료에서 이 지휘부에 연결된 추적 함정이 확인되지 않았습니다. 클릭하면 본부 좌표로 이동합니다."}
              </p>
            )}
          </section>

          {/* 최근 확인된 동향 */}
          <section aria-label={en ? "Recent verified activity" : "최근 확인된 동향"} data-major-oob-activity>
            <div className="font-mono text-micro text-cv-termMuted">
              {en ? "RECENT VERIFIED ACTIVITY" : "최근 확인된 동향 (이미 받아 둔 속보)"}
            </div>
            {activity.length > 0 ? (
              <ul className="mt-1.5 space-y-1">
                {activity.map((a) => (
                  <li key={a.itemId} className="border-l-2 border-cv-amber/60 pl-1.5">
                    {a.url ? (
                      <a href={a.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
                        {en ? (a.titleEn ?? a.title) : a.title}
                      </a>
                    ) : (
                      <span>{en ? (a.titleEn ?? a.title) : a.title}</span>
                    )}
                    <div className="font-mono text-micro text-cv-termMuted">
                      {a.place}
                      {a.at ? ` · ${stamp(a.at)}` : ""}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-[11px] text-cv-termMuted" data-major-oob-empty-activity>
                {en ? "No verified recent activity" : "최근 확인된 동향 없음"}
              </p>
            )}
          </section>

          {/* 훈련 연장·다축 수렴 관측 */}
          <section aria-label={en ? "Convergence observations" : "훈련 연장·수렴 관측"} data-major-oob-observations>
            <div className="font-mono text-micro text-cv-termMuted">
              {en ? "EXERCISE EXTENSION · CONVERGENCE WATCH" : "훈련 연장 · 다중 축 수렴 관측"}
            </div>
            {observations.length > 0 ? (
              <ul className="mt-1.5 space-y-1.5">
                {observations.map((o) => (
                  <li key={o.id} className="rounded-[2px] border border-amber-500/40 bg-amber-500/10 p-2">
                    <div className="text-[12px] font-semibold text-amber-200">
                      {en ? o.titleEn : o.titleKo} · {en ? o.labelEn : o.labelKo}
                    </div>
                    <div className="mt-0.5 flex flex-wrap gap-1">
                      {o.axes.map((ax) => (
                        <span key={ax} className="rounded-[2px] border border-amber-500/40 px-1 font-mono text-micro text-amber-100/90">
                          {en ? CONVERGENCE_AXIS_LABEL[ax].en : CONVERGENCE_AXIS_LABEL[ax].ko}
                        </span>
                      ))}
                    </div>
                    <p className="mt-1 text-[11px] text-amber-50/90">{en ? o.textEn : o.textKo}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-[11px] text-cv-termMuted" data-major-oob-empty-observations>
                {en
                  ? "No exercise extension or multi-axis convergence observed in this area"
                  : "이 권역에 관측된 훈련 연장·다중 축 수렴 없음"}
              </p>
            )}
          </section>

          {/* 출처 */}
          <section aria-label={en ? "Sources" : "출처"} data-major-oob-sources>
            <div className="font-mono text-micro text-cv-termMuted">{en ? "SOURCES" : "출처 · 공개 문서"}</div>
            <ul className="mt-1 space-y-0.5 text-[11px]">
              {sourceLinks.map((s) => (
                <li key={s.key} className="truncate">
                  <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline">
                    {s.label}
                  </a>
                  <span className="ml-1 font-mono text-micro text-cv-termMuted">{s.hint}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </aside>
  );
}
