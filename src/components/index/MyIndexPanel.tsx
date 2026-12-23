"use client";

import { useMemo, useState } from "react";
import { MyCallRow } from "@/components/index/MyCallRow";
import { DiplomacyThreadsLive } from "@/components/globe/DiplomacyThreads";
import { useUserIndex } from "@/hooks/useUserIndex";
import { shortQuote } from "@/lib/userIndexAnchor";
import {
  INDEX_COLORS,
  INDEX_COLOR_FILL,
  INDEX_COLOR_LABEL,
  collectTags,
  exportFileName,
  filterEntries,
  removeEntry,
  sortEntries,
  toJson,
  toMarkdown,
  updateEntry,
  type IndexColor,
  type IndexEntry,
} from "@/lib/userIndexStore";
import { zc } from "@/lib/uiStack";

type KindTab = "all" | "highlight" | "scrap";
type PanelTab = "index" | "records";

/**
 * 내 색인함 — 왼쪽 독의 색인함 단추로 연다.
 *
 * 위에서 거르고(말·색·갈래·태그), 아래에서 모아 본다. 항목 하나를 누르면 원문으로 간다:
 * 좌표가 있으면 지구본 그 자리로, 출처 주소가 있으면 원문으로. 태그와 메모는 여기서 고친다.
 *
 * 2026-12-19: 「공식 기록」 탭을 더했다. 공식 성명을 당사자·주제·시간으로 묶은 외교·협상 가닥
 * (DiplomacyThreads)을 여기서 펼쳐 보고, 문서마다 원문 링크와 1등급 원문 A4로 넘어간다.
 *
 * 저장은 이미 끝나 있다(localStorage). 이 창은 읽고 고치는 자리이고, 닫아도 아무것도 잃지 않는다.
 * 내보내기는 파일로 떨어진다 — 계정 동기화가 없어도 내 기록을 가져갈 수 있어야 한다.
 */
export function MyIndexPanel({
  en,
  onClose,
  onOpen,
}: {
  en: boolean;
  onClose: () => void;
  onOpen: (entry: IndexEntry) => void;
}) {
  const entries = useUserIndex();
  const [tab, setTab] = useState<PanelTab>("index");
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<KindTab>("all");
  const [colors, setColors] = useState<IndexColor[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [tagDraft, setTagDraft] = useState("");
  const [noteDraft, setNoteDraft] = useState("");

  const tagRows = useMemo(() => collectTags(entries), [entries]);
  const shown = useMemo(
    () =>
      sortEntries(
        filterEntries(entries, {
          query,
          tags,
          colors,
          kinds: kind === "all" ? [] : [kind],
        }),
      ),
    [entries, query, tags, colors, kind],
  );

  const toggleColor = (color: IndexColor) =>
    setColors((prev) => (prev.includes(color) ? prev.filter((c) => c !== color) : [...prev, color]));
  const toggleTag = (tag: string) =>
    setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));

  const download = (format: "md" | "json") => {
    const text = format === "md" ? toMarkdown(entries, en ? "My index" : "내 색인함") : toJson(entries);
    const type = format === "md" ? "text/markdown;charset=utf-8" : "application/json;charset=utf-8";
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement("a");
    a.href = url;
    a.download = exportFileName(format);
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2_000);
  };

  const startEdit = (entry: IndexEntry) => {
    setEditing(entry.id);
    setNoteDraft(entry.note);
    setTagDraft(entry.tags.join(", "));
  };

  const commitEdit = (entry: IndexEntry) => {
    updateEntry(entry.id, {
      note: noteDraft,
      tags: tagDraft
        .split(/[,\s]+/)
        .map((t) => t.replace(/^#/, "").trim())
        .filter(Boolean),
    });
    setEditing(null);
  };

  const chip = "rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-0.5 text-micro text-cv-termText3 hover:border-cv-amber/45 hover:bg-cv-termRaised hover:text-cv-termText";

  return (
    <aside
      className={`fixed bottom-3 left-[3.4rem] top-16 flex w-[min(23rem,calc(100vw-4.5rem))] flex-col overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termPanel text-cv-termText shadow-2xl ${zc("panel")}`}
      aria-label={en ? "My index" : "내 색인함"}
      data-my-index-panel
    >
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-cv-termLine px-3 py-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-cv-termText" id="my-index-title">
            {en ? "My index" : "내 색인함"}
          </p>
          <p className="font-mono text-micro tabular-nums text-cv-termMuted">
            {tab === "records"
              ? en
                ? "Official records · diplomacy threads"
                : "공식 기록 · 외교·협상 가닥"
              : en
                ? `${entries.length} saved · this browser only`
                : `${entries.length}건 · 이 브라우저에만 저장`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {tab === "index" ? (
            <>
              <button
                type="button"
                onClick={() => download("md")}
                className={chip}
                aria-label={en ? "Export as Markdown" : "Markdown으로 내보내기"}
                data-index-export="md"
              >
                MD
              </button>
              <button
                type="button"
                onClick={() => download("json")}
                className={chip}
                aria-label={en ? "Export as JSON" : "JSON으로 내보내기"}
                data-index-export="json"
              >
                JSON
              </button>
            </>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="rounded-[2px] px-1.5 py-0.5 text-sm text-cv-termText3 hover:bg-cv-termRaised hover:text-cv-termText"
            aria-label={en ? "Close my index" : "내 색인함 닫기"}
          >
            ✕
          </button>
        </div>
      </header>

      <div
        className="flex shrink-0 items-stretch gap-0 border-b border-cv-termLine px-2 pt-1.5"
        role="tablist"
        aria-label={en ? "My index sections" : "내 색인함 갈래"}
        data-index-tabs
      >
        {(
          [
            { id: "index", ko: "내 색인", en: "My index" },
            { id: "records", ko: "공식 기록", en: "Official records" },
          ] as const
        ).map((row) => {
          const on = tab === row.id;
          return (
            <button
              key={row.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setTab(row.id)}
              className={`-mb-px border-b-2 px-2 pb-1.5 pt-0.5 font-mono text-micro font-semibold uppercase tracking-[0.08em] transition-colors ${
                on
                  ? "border-cv-amber text-cv-amberText"
                  : "border-transparent text-cv-termText3 hover:text-cv-termText"
              }`}
              data-index-tab={row.id}
            >
              {en ? row.en : row.ko}
            </button>
          );
        })}
      </div>

      {tab === "records" ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          <DiplomacyThreadsLive en={en} />
        </div>
      ) : (
        <>
          <div className="shrink-0 space-y-1.5 border-b border-cv-termLine px-3 py-2">
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={en ? "Search quotes, notes, tags, sources" : "문장·메모·태그·출처로 찾기"}
              className="w-full rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 py-1 text-meta text-cv-termText outline-none placeholder:text-cv-termMuted focus:border-cv-amber/60"
              data-index-search
              aria-label={en ? "Search my index" : "내 색인함에서 찾기"}
            />
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: "all", ko: "전체", en: "All" },
                  { id: "highlight", ko: "형광펜", en: "Highlights" },
                  { id: "scrap", ko: "문서", en: "Documents" },
                ] as const
              ).map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => setKind(row.id)}
                  aria-pressed={kind === row.id}
                  className={`rounded-[2px] border px-2 py-0.5 text-micro ${
                    kind === row.id
                      ? "border-cv-amber/55 bg-cv-amber/15 text-cv-amberText"
                      : "border-cv-termLine text-cv-termText3 hover:bg-cv-termRaised hover:text-cv-termText"
                  }`}
                >
                  {en ? row.en : row.ko}
                </button>
              ))}
              <span aria-hidden className="mx-0.5 h-3 w-px bg-cv-termLine" />
              {INDEX_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => toggleColor(color)}
                  aria-pressed={colors.includes(color)}
                  aria-label={INDEX_COLOR_LABEL[color][en ? "en" : "ko"]}
                  className={`h-4 w-4 rounded-[2px] border ${
                    colors.includes(color) ? "border-cv-termText" : "border-cv-termLine"
                  }`}
                  style={{ background: INDEX_COLOR_FILL[color] }}
                />
              ))}
            </div>
            {tagRows.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {tagRows.slice(0, 8).map((row) => (
                  <button
                    key={row.tag}
                    type="button"
                    onClick={() => toggleTag(row.tag)}
                    aria-pressed={tags.includes(row.tag)}
                    className={`rounded-[2px] border px-1.5 py-0.5 text-micro ${
                      tags.includes(row.tag)
                        ? "border-cv-amber/55 bg-cv-amber/15 text-cv-amberText"
                        : "border-cv-termLine text-cv-termText3 hover:bg-cv-termRaised hover:text-cv-termText"
                    }`}
                  >
                    #{row.tag} <span className="opacity-60">{row.count}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
            {shown.length === 0 ? (
              <div className="px-2 py-6 text-center text-meta text-cv-termMuted">
                <p>
                  {entries.length === 0
                    ? en
                      ? "Nothing saved yet. Select a sentence in a case file and paint it."
                      : "아직 담은 것이 없습니다. 사건 파일 본문에서 문장을 끌어 형광펜을 그어 보세요."
                    : en
                      ? "Nothing matches this filter."
                      : "이 조건에 맞는 항목이 없습니다."}
                </p>
              </div>
            ) : (
              <ul className="space-y-1.5">
                {shown.map((entry) => (
                  <li
                    key={entry.id}
                    className="rounded-[2px] border border-cv-termLine bg-cv-termBg p-2"
                    data-index-entry={entry.id}
                    data-index-entry-kind={entry.kind}
                  >
                    <div className="flex items-start gap-1.5">
                      <span
                        aria-hidden
                        className="mt-1 h-3 w-1 shrink-0 rounded-[2px]"
                        style={{
                          background:
                            entry.kind === "scrap" ? "rgba(245,158,11,0.75)" : INDEX_COLOR_FILL[entry.color ?? "yellow"],
                        }}
                      />
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => onOpen(entry)}
                          className="line-clamp-3 w-full text-left text-meta leading-snug text-cv-termText hover:underline"
                          title={entry.quote}
                        >
                          {entry.kind === "scrap" ? `${entry.docTitle || shortQuote(entry.quote, 60)}` : `“${shortQuote(entry.quote, 120)}”`}
                        </button>
                        {entry.note.trim() && editing !== entry.id ? (
                          <p className="mt-1 whitespace-pre-line text-micro leading-snug text-cv-termText2">{entry.note}</p>
                        ) : null}
                        <p className="mt-1 truncate font-mono text-micro text-cv-termMuted">
                          {[entry.docTitle, entry.sourceLabel, entry.createdAt.slice(0, 10)].filter(Boolean).join(" · ")}
                        </p>
                        {entry.kind === "scrap" ? <MyCallRow entry={entry} en={en} /> : null}
                        {entry.tags.length > 0 ? (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {entry.tags.map((tag) => (
                              <span key={tag} className="rounded-[2px] border border-cv-termLine px-1.5 text-micro text-cv-termText3">
                                #{tag}
                              </span>
                            ))}
                          </div>
                        ) : null}

                        {editing === entry.id ? (
                          <div className="mt-1.5 space-y-1">
                            <textarea
                              value={noteDraft}
                              onChange={(event) => setNoteDraft(event.target.value)}
                              rows={3}
                              className="w-full resize-none rounded-[2px] border border-cv-termLine bg-cv-termBg p-1 text-micro text-cv-termText outline-none focus:border-cv-amber/60"
                              aria-label={en ? "Note" : "메모"}
                              data-index-edit-note
                            />
                            <input
                              value={tagDraft}
                              onChange={(event) => setTagDraft(event.target.value)}
                              placeholder={en ? "tags, comma separated" : "태그 (쉼표로 구분)"}
                              className="w-full rounded-[2px] border border-cv-termLine bg-cv-termBg px-1 py-0.5 text-micro text-cv-termText outline-none focus:border-cv-amber/60"
                              aria-label={en ? "Tags" : "태그"}
                              data-index-edit-tags
                            />
                            <div className="flex justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => setEditing(null)}
                                className="rounded-[2px] px-1.5 py-0.5 text-micro text-cv-termText3 hover:bg-cv-termRaised"
                              >
                                {en ? "Cancel" : "취소"}
                              </button>
                              <button
                                type="button"
                                onClick={() => commitEdit(entry)}
                                className="rounded-[2px] border border-cv-amber/55 bg-cv-amber/15 px-2 py-0.5 text-micro font-semibold text-cv-amberText hover:bg-cv-amber/25"
                                data-index-edit-save
                              >
                                {en ? "Save" : "저장"}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            <button type="button" onClick={() => onOpen(entry)} className={chip}>
                              {en ? "Open source" : "원문으로"}
                            </button>
                            <button
                              type="button"
                              onClick={() => startEdit(entry)}
                              className={chip}
                              data-index-edit={entry.id}
                            >
                              {en ? "Note · tags" : "메모·태그"}
                            </button>
                            <button
                              type="button"
                              onClick={() => removeEntry(entry.id)}
                              className="rounded-[2px] border border-transparent px-1.5 py-0.5 text-micro text-cv-down hover:bg-cv-down/10"
                              aria-label={en ? "Delete this item" : "이 항목 지우기"}
                              data-index-delete-entry={entry.id}
                            >
                              {en ? "Delete" : "지우기"}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </aside>
  );
}
