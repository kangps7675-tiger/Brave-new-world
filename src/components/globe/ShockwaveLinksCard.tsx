import type { LabelLanguage } from "@/lib/layerPrefs";
import { formatBriefCardCoords } from "@/lib/briefCardCanvas";
import {
  buildShockwaveLinks,
  type ShockwaveLinkStatus,
  SHOCKWAVE_STATUS_LABEL,
} from "@/lib/shockwaveLinks";

/**
 * 충격파 연결선 카드 — 사건 좌표에서 가장 가까운 관련 해협·물류 거점과
 * 구조적으로 연결되는 공개 자산 카테고리를 보여 준다.
 *
 *  - 「관측됨」은 사건 좌표가 초크포인트 해역 반경 안일 때뿐이다. 밖이면 「직접 영향 미확인」.
 *  - 자산은 자산군 이름과 공개 벤치마크만 적는다 — 개별 종목 추천·매매 지침이 아니다.
 *  - 좌표가 없으면 아무것도 그리지 않는다(없는 연결을 만들지 않는다).
 */

const STATUS_BADGE: Readonly<Record<ShockwaveLinkStatus, string>> = {
  observed: "border-amber-400/70 bg-amber-400/10 text-amber-300",
  unconfirmed: "border-sky-400/50 bg-sky-400/10 text-sky-300",
};

function formatLinkKm(km: number): string {
  if (!Number.isFinite(km)) return "—";
  if (km < 10) return km.toFixed(1);
  return Math.round(km).toLocaleString("en-US");
}

export function ShockwaveLinksCard({
  lat,
  lng,
  keywords = [],
  lang = "ko",
  maxLinks,
  className = "",
}: {
  lat: number | null | undefined;
  lng: number | null | undefined;
  keywords?: readonly string[] | null;
  lang?: LabelLanguage;
  maxLinks?: number;
  className?: string;
}) {
  const en = lang === "en";
  const result = buildShockwaveLinks(
    { lat: typeof lat === "number" ? lat : Number.NaN, lng: typeof lng === "number" ? lng : Number.NaN },
    { keywords, maxLinks },
  );
  if (!result) return null;

  const coord = formatBriefCardCoords(result.event.lat, result.event.lng, lang);
  const originText = en
    ? `Origin ${coord} · ${result.links.length} linked`
    : `출발점 ${coord} · 연결 ${result.links.length}곳`;
  const emptyNote = en ? result.noteEn : result.noteKo;
  const caveat = en ? result.caveatEn : result.caveatKo;

  return (
    <section
      aria-label={en ? "Shockwave links" : "충격파 연결선"}
      data-shockwave-links
      data-shockwave-link-count={result.links.length}
      className={`rounded-[2px] border border-cv-termLine bg-cv-termBg p-3 text-cv-termText ${className}`}
    >
      <header className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
        <p className="font-mono text-micro font-semibold uppercase tracking-[0.14em] text-cv-amberText">
          {en ? "Shockwave links" : "충격파 연결선"}
        </p>
        <p className="font-mono text-micro tabular-nums text-cv-termMuted" data-shockwave-origin>
          {originText}
        </p>
      </header>

      {result.links.length === 0 ? (
        <p className="mt-2 font-mono text-micro leading-snug text-cv-termMuted" data-shockwave-empty>
          {emptyNote}
        </p>
      ) : (
        <ol className="mt-2 space-y-1.5">
          {result.links.map((link) => {
            const statusLabel = en
              ? SHOCKWAVE_STATUS_LABEL[link.status].en
              : SHOCKWAVE_STATUS_LABEL[link.status].ko;
            const reason = en ? link.reasonEn : link.reasonKo;
            const reference = en ? link.referenceEn : link.referenceKo;
            return (
              <li
                key={link.targetId}
                data-shockwave-link={link.targetId}
                data-shockwave-link-status={link.status}
                className="rounded-[2px] border border-cv-termLine/60 bg-cv-termPanel px-2.5 py-2"
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-mono text-meta font-bold text-cv-termText">
                    {en ? link.nameEn : link.nameKo}
                  </span>
                  <span
                    className={`rounded-[2px] border px-1 font-mono text-micro font-bold leading-[1.5] ${STATUS_BADGE[link.status]}`}
                    data-shockwave-link-status-label
                  >
                    {statusLabel}
                  </span>
                  <span className="ml-auto font-mono text-micro tabular-nums text-cv-termMuted" data-shockwave-link-distance>
                    {formatLinkKm(link.distanceKm)} km
                  </span>
                </div>
                <p className="mt-1 font-mono text-micro leading-snug text-cv-termText2" data-shockwave-link-reason>
                  {reason}
                </p>
                {link.categories.length > 0 ? (
                  <ul className="mt-1.5 flex flex-wrap gap-1" data-shockwave-link-categories>
                    {link.categories.map((cat) => (
                      <li
                        key={cat.id}
                        data-shockwave-category={cat.id}
                        className="rounded-[2px] border border-cv-termLine bg-cv-termRaised px-1 py-0.5 font-mono text-micro leading-snug text-cv-termText2"
                      >
                        <span className="font-semibold text-cv-amberText">{en ? cat.en : cat.ko}</span>
                        <span className="text-cv-termMuted"> · {en ? cat.gaugeEn : cat.gaugeKo}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {reference ? (
                  <p className="mt-1 font-mono text-micro leading-snug text-cv-termMuted" data-shockwave-link-reference>
                    {reference}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}

      <p className="mt-2 border-t border-cv-termLine/60 pt-1.5 font-mono text-micro leading-snug text-cv-termMuted" data-shockwave-caveat>
        {caveat}
      </p>
    </section>
  );
}

export default ShockwaveLinksCard;
