"use client";

import { useMemo, useState } from "react";
import { DocItem, TOPIC_EN, TOPIC_KO } from "@/components/globe/PolledDocsSection";
import { OfficialRecordA4Modal } from "@/components/globe/OfficialRecordA4Modal";
import { usePolledOfficialDocs } from "@/hooks/usePolledOfficialDocs";
import { useOfficialRecords } from "@/hooks/useOfficialRecords";
import { a4RecordForDoc, actorLabel, buildDiplomacyThreads, type DiplomacyThread } from "@/lib/officialDocs/threads";
import { docFileLinks } from "@/lib/officialDocs/docFile";
import { KIND_KO } from "@/lib/officialDocs/classify";
import { localizedDoc } from "@/lib/officialDocs/translate";
import type { DocKind } from "@/data/officialDocs";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import type { OfficialRecord } from "@/lib/officialRecords";
import { issuerNameEn, issuerNameKo } from "@/lib/countryName";
import { safeHttpUrl } from "@/lib/safeHttpUrl";

/** 색인함 「공식 기록」 탭에 한꺼번에 세울 가닥 수 — 최근에 움직인 순 */
export const DIPLOMACY_PANEL_LIMIT = 12;

/** 공식 문서를 당사자·주제·시간으로 자동 묶은 외교·협상 가닥 목록(15분 캐시된 문서를 쓴다) */
export function useDiplomacyThreads(limit = 8): DiplomacyThread[] {
  const docs = usePolledOfficialDocs();
  return useMemo(() => buildDiplomacyThreads(docs).slice(0, limit), [docs, limit]);
}

export function threadTitle(thread: DiplomacyThread, en: boolean): string {
  return thread.actors.map((a) => actorLabel(a, en)).join(en ? " · " : " · ");
}

const TAG_NAME: Record<string, { ko: string; en: string }> = {
  hormuz: { ko: "호르무즈", en: "Hormuz" },
  "red-sea": { ko: "홍해", en: "Red Sea" },
  bab: { ko: "바브엘만데브", en: "Bab el-Mandeb" },
  zaporizhzhia: { ko: "자포리자", en: "Zaporizhzhia" },
  kharkiv: { ko: "하르키우", en: "Kharkiv" },
  donbas: { ko: "돈바스", en: "Donbas" },
  bakhmut: { ko: "바흐무트", en: "Bakhmut" },
  kherson: { ko: "헤르손", en: "Kherson" },
  rafah: { ko: "라파", en: "Rafah" },
  gaza: { ko: "가자", en: "Gaza" },
  "taiwan-strait": { ko: "대만해협", en: "Taiwan Strait" },
  kinmen: { ko: "진먼", en: "Kinmen" },
  dmz: { ko: "비무장지대", en: "DMZ" },
};

function tagLabel(id: string, en: boolean): string {
  const t = TAG_NAME[id];
  return t ? (en ? t.en : t.ko) : id;
}

function topicLabel(id: string, en: boolean): string {
  return (en ? TOPIC_EN[id] : TOPIC_KO[id]) ?? id;
}

/** 속보 창 왼쪽 목록의 "외교·협상" 묶음. 가닥이 없으면 아무것도 그리지 않는다. */
export function DiplomacyNavGroup({
  threads,
  en,
  selectedId,
  onSelect,
}: {
  threads: readonly DiplomacyThread[];
  en: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  if (threads.length === 0) return null;
  return (
    <div className="flex shrink-0 gap-1 sm:flex-col" data-diplomacy-nav>
      <p className="flex shrink-0 items-center gap-1 px-1 pt-1 font-mono text-micro font-semibold uppercase tracking-[0.08em] sm:sticky sm:top-0 sm:z-10 sm:bg-cv-termPanel">
        <span className="rounded-[2px] border border-cv-amber/45 bg-cv-amber/15 px-1 text-cv-amberText">
          {en ? "Diplomacy" : "외교·협상"}
        </span>
        <span className="tabular-nums text-cv-termMuted">{threads.length}</span>
      </p>
      {threads.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => onSelect(t.id)}
          className={`shrink-0 rounded-[2px] border px-2 py-1 text-left text-micro leading-snug transition-colors sm:w-full ${
            t.id === selectedId
              ? "border-cv-amber/60 bg-cv-amber/10 text-cv-amberText"
              : "border-cv-termLine bg-cv-termBg text-cv-termText hover:border-cv-amber/40 hover:bg-cv-termRaised"
          }`}
          aria-pressed={t.id === selectedId}
          aria-haspopup="dialog"
          title={en ? "Open this thread full screen" : "전체 화면으로 열기"}
        >
          <span className="block font-semibold">{threadTitle(t, en)}</span>
          <span className="block font-mono text-cv-termMuted">
            {t.topics.length > 0 ? `${t.topics.map((x) => topicLabel(x, en)).join(", ")} · ` : ""}
            {en ? `${t.docs.length} statements · ` : `성명·발표 ${t.docs.length}건 · `}
            {t.lastAt.slice(5)}
          </span>
        </button>
      ))}
    </div>
  );
}

/** 가닥 하나의 문서 목록·역할·침묵을 터미널 팔레트로 짠 공통 몸통. 펼친 문서마다 원문 링크와 A4 단추를 단다. */
export function DiplomacyThreadDetail({
  thread,
  en,
  records = [],
  onOpenA4,
}: {
  thread: DiplomacyThread;
  en: boolean;
  /** 1등급 공식 원문 — 이 문서와 주소·제목이 맞는 것이 있으면 A4 단추를 단다 */
  records?: readonly OfficialRecord[];
  onOpenA4?: (record: OfficialRecord) => void;
}) {
  const silent = thread.silent.map((a) => actorLabel(a, en));
  return (
    <div
      className="space-y-2 rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 py-2 text-cv-termText"
      data-diplomacy-thread
    >
      <p className="font-mono text-micro tabular-nums text-cv-termMuted">
        {thread.firstAt} ~ {thread.lastAt}
        {thread.topics.length > 0 ? ` · ${thread.topics.map((x) => topicLabel(x, en)).join(", ")}` : ""}
        {thread.tags.length > 0 ? ` · ${thread.tags.map((x) => tagLabel(x, en)).join(", ")}` : ""}
      </p>
      <p className="text-micro leading-snug text-cv-termText3">
        {en
          ? "Grouped automatically from official statements by who is named, topic and dates. Not reviewed. Which side is right is not judged here."
          : "공식 성명·발표를 이름이 나온 당사자, 주제, 날짜로 자동으로 묶었습니다. 검수 전이며, 어느 쪽이 맞는지는 가리지 않습니다."}
      </p>
      <div className="rounded-[2px] border border-cv-termLine bg-cv-termPanel px-2 py-1.5" data-diplomacy-roles>
        <p className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-cv-amberText">
          {en ? "Countries in this thread" : "이 가닥에 나온 나라"}
        </p>
        <ul className="mt-0.5 grid gap-0.5">
          {thread.actors.map((a) => {
            const r = thread.roles[a];
            const bits = [
              r?.spoke ? (en ? `issued ${r.spoke}` : `직접 발표 ${r.spoke}건`) : null,
              r?.named ? (en ? `named in others' statements ${r.named}` : `다른 나라 발표에 언급 ${r.named}건`) : null,
              r?.mediation ? (en ? `near mediation wording ${r.mediation}` : `중재·주선 표현 가까이 ${r.mediation}건`) : null,
            ].filter(Boolean);
            return (
              <li key={a} className="text-micro leading-snug">
                <span className="font-semibold text-cv-termText">{actorLabel(a, en)}</span>
                {bits.length > 0 ? <span className="text-cv-termText3"> · {bits.join(" · ")}</span> : null}
              </li>
            );
          })}
        </ul>
        {thread.mediators.filter((m) => !thread.actors.includes(m.key)).length > 0 ? (
          <p className="mt-1 text-micro leading-snug text-cv-termText2">
            {en ? "Named next to mediation wording: " : "중재·주선 표현 가까이에 이름이 나온 나라: "}
            {thread.mediators
              .filter((m) => !thread.actors.includes(m.key))
              .map((m) => `${actorLabel(m.key, en)}(${m.count}${en ? "" : "건"})`)
              .join(", ")}
          </p>
        ) : null}
        <p className="mt-1 text-micro leading-snug text-cv-termText3">
          {en
            ? "Whether a country is a direct party or a third party (mediator, host, commentator) is not decided automatically. Issuing a statement does not make a country a party, and being named does not make it a third party."
            : "직접 당사자인지 제3자(중재·개최·논평)인지는 자동으로 가르지 않습니다. 발표를 냈다고 당사자인 것도, 이름이 나왔다고 제3자인 것도 아닙니다."}
        </p>
      </div>
      {silent.length > 0 ? (
        <p
          className="rounded-[2px] border border-dashed border-cv-termLine px-2 py-1 text-micro leading-snug text-cv-termText2"
          data-diplomacy-silent
        >
          {en
            ? `No statement collected yet from: ${silent.join(", ")}. That may mean they said nothing, or that we could not collect it.`
            : `${silent.join(", ")}: 이 가닥에서 수집된 공식 발표가 아직 없습니다. 말이 없었다는 뜻일 수도, 우리가 수집하지 못한 것일 수도 있습니다.`}
        </p>
      ) : null}
      <ol className="grid gap-1.5" data-diplomacy-timeline>
        {thread.docs.map((doc) => (
          <li key={doc.id}>
            <ThreadDocRow doc={doc} en={en} record={a4RecordForDoc(doc, records)} onOpenA4={onOpenA4} />
          </li>
        ))}
      </ol>
    </div>
  );
}

/** 가닥의 문서 한 건 — 접혀 있을 때는 날짜·발행처·제목, 펼치면 요약·원문 링크·A4 단추. */
export function ThreadDocRow({
  doc,
  en,
  record = null,
  onOpenA4,
}: {
  doc: PolledDoc;
  en: boolean;
  record?: OfficialRecord | null;
  onOpenA4?: (record: OfficialRecord) => void;
}) {
  const shown = localizedDoc(doc, en);
  const links = docFileLinks(doc);
  const page = safeHttpUrl(links.publisherPage);
  const pdf = safeHttpUrl(links.publisherPdf);
  const archive = safeHttpUrl(links.archive);
  const issuer = en ? issuerNameEn(doc.issuerId) : issuerNameKo(doc.issuerId);
  const kind = en ? doc.kind.replace("-", " ") : (KIND_KO[doc.kind as DocKind] ?? doc.kind);
  /** A4 단추는 누를 사람이 있을 때만 단다 — 원문이 있다는 표시와 실제로 열리는 것이 같아야 한다 */
  const a4 = record && onOpenA4 ? record : null;
  const outLink =
    "inline-flex items-center gap-1 rounded-[2px] border border-cv-termLine bg-cv-termPanel px-1.5 py-0.5 font-mono text-micro text-cv-termText hover:border-cv-amber/50 hover:text-cv-amberText";
  return (
    <details
      className="group rounded-[2px] border border-cv-termLine bg-cv-termPanel px-2 py-1.5"
      data-diplomacy-doc
      data-a4={a4 ? "true" : undefined}
    >
      <summary className="cursor-pointer list-none select-none">
        <span className="flex items-center gap-1.5 font-mono text-micro text-cv-termMuted">
          <span className="shrink-0 tabular-nums text-cv-termText3">{doc.publishedAt ?? (en ? "date none" : "날짜 없음")}</span>
          <span className="min-w-0 truncate">{issuer}</span>
          {a4 ? (
            <span className="ml-auto shrink-0 border border-cv-amber/50 px-1 font-bold text-cv-amberText">A4</span>
          ) : null}
        </span>
        <span className="mt-0.5 block text-meta font-semibold leading-snug text-cv-termText">{shown.title}</span>
        <span className="mt-0.5 block font-mono text-micro text-cv-termMuted group-open:hidden">
          {en ? "Tap to expand statement" : "눌러서 성명 펼치기 ▾"}
        </span>
      </summary>
      <div className="mt-1.5 space-y-1 border-t border-cv-termLine pt-1.5">
        {shown.summary ? (
          <p className="text-micro leading-snug text-cv-termText2">{shown.summary}</p>
        ) : (
          <p className="text-micro leading-snug text-cv-termMuted">
            {en ? "No summary collected for this statement." : "수집된 요약이 없습니다."}
          </p>
        )}
        {shown.original ? (
          <p className="text-micro leading-snug text-cv-termMuted">
            {en ? "Original title: " : "원문 제목: "}
            {shown.original}
          </p>
        ) : null}
        <p className="font-mono text-micro text-cv-termMuted">
          {issuer}
          {doc.agency ? ` · ${doc.agency}` : ""} · {kind}
        </p>
        {links.savedFile || page || pdf || archive || a4 ? (
          <div className="flex flex-wrap items-center gap-1">
            {links.savedFile ? (
              <a href={links.savedFile} target="_blank" rel="noopener noreferrer" className={outLink} data-diplomacy-doc-link>
                {links.rendered ? (en ? "Saved page PDF ↗" : "보관한 원문 화면 ↗") : en ? "Original PDF ↗" : "원문 보기 ↗"}
              </a>
            ) : null}
            {page ? (
              <a href={page} target="_blank" rel="noopener noreferrer" className={outLink} data-diplomacy-doc-link>
                {en ? "Open source ↗" : "원문 열기 ↗"}
              </a>
            ) : null}
            {pdf ? (
              <a href={pdf} target="_blank" rel="noopener noreferrer" className={outLink} data-diplomacy-doc-link>
                {en ? "Publisher PDF ↗" : "발행처 PDF ↗"}
              </a>
            ) : null}
            {archive ? (
              <a href={archive} target="_blank" rel="noopener noreferrer" className={outLink} data-diplomacy-doc-link>
                {en ? "Archive copy ↗" : "아카이브 보기 ↗"}
              </a>
            ) : null}
            {a4 && onOpenA4 ? (
              <button
                type="button"
                onClick={() => onOpenA4(a4)}
                className="inline-flex items-center gap-1 rounded-[2px] border border-cv-amber/55 bg-cv-amber/10 px-1.5 py-0.5 font-mono text-micro font-semibold text-cv-amberText hover:bg-cv-amber/20"
                data-diplomacy-doc-a4
              >
                <span className="border border-cv-amber/55 px-1 text-micro font-bold leading-[1.35]">A4</span>
                {en ? "Official record A4" : "공식 원문 A4"}
              </button>
            ) : null}
          </div>
        ) : (
          <p className="text-micro text-cv-termMuted">
            {en ? "No link to the original is available." : "원문 링크가 없습니다."}
          </p>
        )}
      </div>
    </details>
  );
}

/**
 * 색인함 「공식 기록」 탭의 외교·협상 가닥 목록.
 * 가닥을 누르면 그 자리에서 펼쳐지고, 문서마다 성명 요약·원문 링크·1등급 원문이면 A4 전보 창이 열린다.
 */
export function DiplomacyThreadsPanel({
  threads,
  records,
  en,
}: {
  threads: readonly DiplomacyThread[];
  records: readonly OfficialRecord[];
  en: boolean;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [a4, setA4] = useState<OfficialRecord | null>(null);

  return (
    <div className="space-y-1.5" data-diplomacy-panel>
      <div className="flex items-baseline gap-1.5 px-0.5">
        <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-amberText">
          {en ? "DIPLOMACY · NEGOTIATION THREADS" : "외교·협상 가닥"}
        </p>
        <span className="font-mono text-micro tabular-nums text-cv-termMuted" data-diplomacy-count>
          {threads.length}
        </span>
      </div>
      <p className="px-0.5 text-micro leading-snug text-cv-termText3">
        {en
          ? "Official statements grouped by the parties named, topic and dates. Auto-grouped, not reviewed."
          : "공식 성명을 이름이 나온 당사자·주제·날짜로 자동으로 묶은 가닥입니다. 검수 전입니다."}
      </p>
      {threads.length === 0 ? (
        <p
          className="rounded-[2px] border border-dashed border-cv-termLine bg-cv-termBg px-2 py-3 text-micro leading-snug text-cv-termMuted"
          data-diplomacy-empty
        >
          {en
            ? "No diplomacy or negotiation thread can be grouped from the last 14 days of official statements right now."
            : "최근 14일 공식 성명에서 지금 묶을 수 있는 외교·협상 가닥이 없습니다. 회담·협상·제재·휴전 같은 말이 걸리고 당사자가 둘 이상 나온 문서만 묶습니다."}
        </p>
      ) : (
        <ul className="space-y-1">
          {threads.map((t) => {
            const open = openId === t.id;
            const panelId = `diplomacy-thread-${t.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
            return (
              <li key={t.id} data-diplomacy-row={t.id}>
                <button
                  type="button"
                  onClick={() => setOpenId(open ? null : t.id)}
                  aria-expanded={open}
                  aria-controls={panelId}
                  data-diplomacy-thread-toggle
                  className={`w-full rounded-[2px] border px-2 py-1.5 text-left transition-colors ${
                    open
                      ? "border-cv-amber/55 bg-cv-termRaised"
                      : "border-cv-termLine bg-cv-termBg hover:border-cv-amber/40 hover:bg-cv-termRaised"
                  }`}
                >
                  <span className="flex items-start gap-1.5">
                    <span className="min-w-0 flex-1">
                      <span className="block text-meta font-semibold leading-snug text-cv-termText">
                        {threadTitle(t, en)}
                      </span>
                      <span className="mt-0.5 block font-mono text-micro leading-snug text-cv-termMuted">
                        {t.topics.length > 0 ? `${t.topics.map((x) => topicLabel(x, en)).join(", ")} · ` : ""}
                        {en ? `${t.docs.length} statements · ` : `성명·발표 ${t.docs.length}건 · `}
                        {t.lastAt.slice(5)}
                      </span>
                    </span>
                    <span aria-hidden className="shrink-0 font-mono text-micro text-cv-amberText">
                      {open ? "▾" : "▸"}
                    </span>
                  </span>
                </button>
                {open ? (
                  <div id={panelId} className="mt-1">
                    <DiplomacyThreadDetail thread={t} en={en} records={records} onOpenA4={setA4} />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {a4 ? <OfficialRecordA4Modal en={en} records={[a4]} onClose={() => setA4(null)} /> : null}
    </div>
  );
}

/** 색인함 안에서 실제 데이터(15분 캐시 문서 + 1등급 공식 원문)를 붙여 그리는 껍데기 */
export function DiplomacyThreadsLive({ en }: { en: boolean }) {
  const threads = useDiplomacyThreads(DIPLOMACY_PANEL_LIMIT);
  const records = useOfficialRecords(true);
  return <DiplomacyThreadsPanel threads={threads} records={records} en={en} />;
}

/** 속보 창 전체 화면 양피지 시트 안에서 쓰는 가닥 본문. 종이색은 이 시트 안에만 남긴다. */
export function DiplomacyThreadView({
  thread,
  en,
  onBack,
  embedded = false,
}: {
  thread: DiplomacyThread;
  en: boolean;
  onBack: () => void;
  /** 전체 화면 창 안에 넣을 때. 창이 이미 제목을 보여 주므로 제목과 뒤로가기를 겹치지 않게 숨긴다. */
  embedded?: boolean;
}) {
  const silent = thread.silent.map((a) => actorLabel(a, en));
  return (
    <div className={`min-h-0 flex-1 space-y-3 overflow-y-auto text-[#2a1c0a] ${embedded ? "" : "px-3 py-3"}`} data-diplomacy-thread>
      {embedded ? null : (
        <button
          type="button"
          onClick={onBack}
          className="rounded-sm border border-[#6b4a22]/40 bg-[#efe0bc]/95 px-2.5 py-0.5 text-micro text-[#3d2a12] hover:bg-[#e8d6a8] sm:hidden"
        >
          {en ? "← Back to flashes" : "← 속보로 돌아가기"}
        </button>
      )}
      <div>
        {embedded ? null : (
          <h2 className="text-base font-semibold leading-snug">{threadTitle(thread, en)}</h2>
        )}
        <p className="mt-0.5 text-micro text-[#5c4020]">
          {thread.firstAt} ~ {thread.lastAt}
          {thread.topics.length > 0 ? ` · ${thread.topics.map((x) => topicLabel(x, en)).join(", ")}` : ""}
          {thread.tags.length > 0 ? ` · ${thread.tags.map((x) => tagLabel(x, en)).join(", ")}` : ""}
        </p>
        <p className="mt-1 text-micro leading-snug text-[#5c4020]/80">
          {en
            ? "Grouped automatically from official statements by who is named, topic and dates. Not reviewed. Which side is right is not judged here."
            : "공식 성명·발표를 이름이 나온 당사자, 주제, 날짜로 자동으로 묶었습니다. 검수 전이며, 어느 쪽이 맞는지는 가리지 않습니다."}
        </p>
      </div>
      <div className="rounded-sm border border-[#6b4a22]/25 bg-[#f7edd4]/70 px-2 py-1.5" data-diplomacy-roles>
        <p className="text-micro font-semibold text-[#5c4020]">{en ? "Countries in this thread" : "이 가닥에 나온 나라"}</p>
        <ul className="mt-0.5 grid gap-0.5">
          {thread.actors.map((a) => {
            const r = thread.roles[a];
            const bits = [
              r?.spoke ? (en ? `issued ${r.spoke}` : `직접 발표 ${r.spoke}건`) : null,
              r?.named ? (en ? `named in others' statements ${r.named}` : `다른 나라 발표에 언급 ${r.named}건`) : null,
              r?.mediation ? (en ? `near mediation wording ${r.mediation}` : `중재·주선 표현 가까이 ${r.mediation}건`) : null,
            ].filter(Boolean);
            return (
              <li key={a} className="text-micro leading-snug">
                <span className="font-semibold">{actorLabel(a, en)}</span>
                {bits.length > 0 ? <span className="text-[#5c4020]"> · {bits.join(" · ")}</span> : null}
              </li>
            );
          })}
        </ul>
        {thread.mediators.filter((m) => !thread.actors.includes(m.key)).length > 0 ? (
          <p className="mt-1 text-micro leading-snug text-[#3d2a12]">
            {en ? "Named next to mediation wording: " : "중재·주선 표현 가까이에 이름이 나온 나라: "}
            {thread.mediators
              .filter((m) => !thread.actors.includes(m.key))
              .map((m) => `${actorLabel(m.key, en)}(${m.count}${en ? "" : "건"})`)
              .join(", ")}
          </p>
        ) : null}
        <p className="mt-1 text-micro leading-snug text-[#5c4020]/80">
          {en
            ? "Whether a country is a direct party or a third party (mediator, host, commentator) is not decided automatically. Issuing a statement does not make a country a party, and being named does not make it a third party."
            : "직접 당사자인지 제3자(중재·개최·논평)인지는 자동으로 가르지 않습니다. 발표를 냈다고 당사자인 것도, 이름이 나왔다고 제3자인 것도 아닙니다."}
        </p>
      </div>
      {silent.length > 0 ? (
        <p className="rounded-sm border border-dashed border-[#6b4a22]/40 px-2 py-1 text-micro leading-snug text-[#3d2a12]" data-diplomacy-silent>
          {en
            ? `No statement collected yet from: ${silent.join(", ")}. That may mean they said nothing, or that we could not collect it.`
            : `${silent.join(", ")}: 이 가닥에서 수집된 공식 발표가 아직 없습니다. 말이 없었다는 뜻일 수도, 우리가 수집하지 못한 것일 수도 있습니다.`}
        </p>
      ) : null}
      <ol className="grid gap-2" data-diplomacy-timeline>
        {thread.docs.map((doc) => (
          <li key={doc.id}>
            <p className="px-0.5 text-micro font-semibold text-[#5c4020]">
              {doc.publishedAt} · {en ? issuerNameEn(doc.issuerId) : issuerNameKo(doc.issuerId)}
            </p>
            <ul className="mt-0.5 grid gap-1">
              <DocItem match={{ doc, score: 0, reasons: { places: [], topics: [], terms: [], families: [], actor: false } }} en={en} />
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}
