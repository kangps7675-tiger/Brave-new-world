"use client";

import type { ReactNode } from "react";

import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NewsTheater } from "@/lib/news/types";
import type { AxisStatus, PolymarketEvidencePayload } from "@/lib/polymarket/types";
import { DESK_NUM } from "@/components/globe/desk/DeskPanel";

/**
 * 세 축 근거 — 공식 일정·문서 / 전선·물리 / 48시간 보도.
 * 도크의 좁은 칸과 큰 분석 창이 같은 부품을 쓴다. 값이 없는 축은 「없음」으로 적는다.
 */

const THEATER_LABEL: Record<NewsTheater, { ko: string; en: string }> = {
  "middle-east": { ko: "중동", en: "Middle East" },
  "russia-ukraine": { ko: "우크라이나·러시아", en: "Ukraine & Russia" },
  "china-taiwan": { ko: "대만 해협", en: "Taiwan Strait" },
  korea: { ko: "한반도", en: "Korea" },
  japan: { ko: "일본", en: "Japan" },
  "south-asia": { ko: "남아시아", en: "South Asia" },
  "southeast-asia": { ko: "동남아시아", en: "Southeast Asia" },
  "south-america": { ko: "남아메리카", en: "South America" },
  africa: { ko: "아프리카", en: "Africa" },
  arctic: { ko: "북극", en: "Arctic" },
  atlantic: { ko: "대서양", en: "Atlantic" },
  global: { ko: "전 세계", en: "Global" },
};

function num(n: number | null): string {
  if (n == null) return "—";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return `${Math.round(n)}`;
}

function timeLabel(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  return new Date(ts).toISOString().slice(5, 16).replace("-", "/").replace("T", " ");
}

function AxisShell({
  title,
  status,
  lang,
  children,
}: {
  title: string;
  status: AxisStatus;
  lang: LabelLanguage;
  children: ReactNode;
}) {
  const en = lang === "en";
  return (
    <div className={`border border-[#DDD4C3]`}>
      <div className="flex items-center justify-between border-b border-[#DDD4C3] px-1.5 py-0.5">
        <span className="truncate font-mono text-micro font-semibold uppercase tracking-[0.08em] text-[#3A362E]">
          {title}
        </span>
        <span
          className={`shrink-0 font-mono text-micro ${
            status === "ok" ? "text-[#1F6B62]" : status === "thin" ? "text-[#A9631B]" : "text-[#665E50]"
          }`}
        >
          {status === "ok" ? (en ? "data" : "값 있음") : status === "thin" ? (en ? "thin" : "적음") : en ? "none" : "없음"}
        </span>
      </div>
      <div className="space-y-0.5 px-1.5 py-1 text-micro leading-snug text-[#3A362E]">{children}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="shrink-0 text-[#5B4F3D]">{label}</span>
      <span className={`${DESK_NUM} truncate text-right text-[#141310]`}>{value}</span>
    </div>
  );
}

export function PolymarketEvidenceSection({
  lang,
  evidence,
  loading,
  showConclusion = true,
}: {
  lang: LabelLanguage;
  evidence: PolymarketEvidencePayload | null;
  loading: boolean;
  showConclusion?: boolean;
}) {
  const en = lang === "en";
  if (!evidence) {
    return (
      <p className="px-2 py-1.5 text-micro text-[#665E50]">
        {loading
          ? en
            ? "Loading evidence…"
            : "근거를 불러오는 중…"
          : en
            ? "Evidence could not be loaded."
            : "근거를 받지 못했습니다."}
      </p>
    );
  }
  const { official, physical, press, conclusion } = evidence;

  return (
    <div className="space-y-1">
      <div className="grid grid-cols-1 gap-1">
        <AxisShell title={en ? "Official calendar & documents" : "공식 일정·문서"} status={official.status} lang={lang}>
          <Row
            label={en ? "Close date" : "마감"}
            value={official.daysToClose == null ? "—" : official.daysToClose === 0 ? (en ? "today" : "오늘") : `D-${official.daysToClose}`}
          />
          <Row label={en ? `Documents · ${official.docWindowDays}d` : `공식 문서 · ${official.docWindowDays}일`} value={`${official.docCount}${en ? "" : "건"}`} />
          {official.match === "fallback" ? (
            <p className="text-[#A9631B]">{en ? "Subject-only match — the exact action wording did not appear." : "주체만 맞춘 문서입니다. 질문의 행위어는 들어 있지 않습니다."}</p>
          ) : null}
          {official.upcoming.map((row) => (
            <Row key={`${row.start}-${row.labelEn}`} label={en ? row.labelEn : row.labelKo} value={en ? `in ${row.daysAway}d` : `${row.daysAway}일 뒤`} />
          ))}
          {official.docs.slice(0, 2).map((doc) => (
            <a
              key={doc.url}
              href={doc.url}
              target="_blank"
              rel="noopener noreferrer"
              className="block truncate text-[#3A362E] underline-offset-2 hover:text-[#141310] hover:underline"
              title={`${doc.issuerId} · ${doc.publishedAt}`}
            >
              {doc.publishedAt.slice(5)} · {doc.titleKo ?? doc.title}
            </a>
          ))}
          {official.docCount === 0 && official.upcoming.length === 0 ? (
            <p className="text-[#665E50]">{en ? "Nothing matched in the last 14 days." : "최근 14일 안에 맞는 문서가 없습니다."}</p>
          ) : null}
        </AxisShell>

        <AxisShell title={en ? "Front line & physical" : "전선·물리"} status={physical.status} lang={lang}>
          {physical.theater ? (
            <Row label={en ? "Theater" : "무대"} value={en ? THEATER_LABEL[physical.theater].en : THEATER_LABEL[physical.theater].ko} />
          ) : (
            <p className="text-[#665E50]">{en ? "No theater matched this question." : "질문에서 전선 무대를 정하지 못했습니다."}</p>
          )}
          <Row label={en ? "Mentions · 7d" : "언급 · 7일"} value={physical.mentions == null ? "—" : num(physical.mentions)} />
          <Row
            label={en ? "vs previous days" : "직전 대비"}
            value={
              physical.changePct == null ? (
                "—"
              ) : (
                <span className={physical.changePct > 0 ? "text-[#8E2A20]" : physical.changePct < 0 ? "text-[#1F6B62]" : ""}>
                  {physical.changePct > 0 ? "+" : ""}
                  {physical.changePct}%
                </span>
              )
            }
          />
          <Row
            label={en ? "NASA Satellite Thermal · 7d" : "위성 열점 · 7일"}
            value={physical.firmsFires == null ? "—" : num(physical.firmsFires)}
          />
          <Row label={en ? "Telegram alerts · 7d" : "텔레그램 경보 · 7일"} value={physical.telegramCount == null ? "—" : num(physical.telegramCount)} />
        </AxisShell>

        <AxisShell title={en ? "Press flow · 48h" : "보도 흐름 · 48시간"} status={press.status} lang={lang}>
          <Row label={en ? "Diplomacy" : "협상·외교"} value={`${press.diplomacy}${en ? "" : "건"}`} />
          <Row label={en ? "Escalation" : "격화"} value={`${press.escalation}${en ? "" : "건"}`} />
          <Row label={en ? "Matched items" : "맞은 기사"} value={`${press.total}${en ? "" : "건"}`} />
          {press.match === "fallback" ? (
            <p className="text-[#A9631B]">{en ? "Subject-only match — same theater and subject, not the exact action wording." : "같은 무대·주체까지 넓혀 센 기사입니다. 질문의 행위어와는 겹치지 않습니다."}</p>
          ) : null}
          {(press.items ?? press.samples).slice(0, 3).map((item) => (
            <a
              key={item.url}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="block text-[#3A362E] underline-offset-2 hover:text-[#141310] hover:underline"
              title={`${item.source} · ${item.title}`}
            >
              <span className="block truncate">{en ? item.title : item.titleKo?.trim() || item.title}</span>
              <span className="text-[#665E50]">
                {timeLabel(item.at)} · {item.source}
              </span>
            </a>
          ))}
          {press.total === 0 ? (
            <p className="text-[#665E50]" data-polymarket-press-empty>
              {en ? "No linked breaking news" : "연관 속보 없음"}
            </p>
          ) : null}
        </AxisShell>
      </div>

      {showConclusion ? (
        <div className="border border-[#141310] bg-[#FBF6EA] px-2 py-1.5">
          <div className="pb-0.5 font-mono text-micro font-semibold uppercase tracking-[0.12em] text-[#665E50]">{en ? "What the data says" : "합리적 결론"}</div>
          <p className="text-meta leading-snug text-[#141310]">
            {conclusion ?? (en ? "Not enough evidence to draw a line yet." : "결론을 그을 만큼의 근거가 아직 없습니다.")}
          </p>
        </div>
      ) : null}

      {evidence.notes.length > 0 ? (
        <ul className="space-y-0.5 px-0.5 text-micro text-[#665E50]">
          {evidence.notes.map((note) => (
            <li key={note}>· {note}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
