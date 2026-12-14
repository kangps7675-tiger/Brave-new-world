"use client";

import { useMemo, useState } from "react";
import { MyCallRow } from "@/components/index/MyCallRow";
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

/**
 * 내 색인함 — 왼쪽 독의 📑 단추로 연다.
 *
 * 위에서 거르고(말·색·갈래·태그), 아래에서 모아 본다. 항목 하나를 누르면 원문으로 간다:
 * 좌표가 있으면 지구본 그 자리로, 출처 주소가 있으면 원문으로. 태그와 메모는 여기서 고친다.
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

  return (
    <aside
      className={`fixed bottom-3 left-[3.4rem] top-16 flex w-[min(23rem,calc(100vw-4.5rem))] flex-col overflow-hidden rounded-xl border border-sky-200/20 bg-[#0b1a2e]/92 text-sky-50 shadow-2xl backdrop-blur-xl ${zc("panel")}`}
      aria-label={en ? "My index" : "내 색인함"}
      data-my-index-panel
    >
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-sky-200/15 px-3 py-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold" id="my-index-title">
            📑 {en ? "My index" : "내 색인함"}
          </p>
          <p className="text-micro text-sky-100/50">
            {en ? `${entries.length} saved · this browser only` : `${entries.length}건 · 이 브라우저에만 저장`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => download("md")}
            className="rounded border border-sky-200/25 px-1.5 py-0.5 text-micro hover:bg-sky-400/10"
            aria-label={en ? "Export as Markdown" : "Markdown으로 내보내기"}
            data-index-export="md"
          >
            MD
          </button>
          <button
            type="button"
            onClick={() => download("json")}
            className="rounded border border-sky-200/25 px-1.5 py-0.5 text-micro hover:bg-sky-400/10"
            aria-label={en ? "Export as JSON" : "JSON으로 내보내기"}
            data-index-export="json"
          >
            JSON
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded px-1.5 py-0.5 text-sm text-sky-100/70 hover:bg-sky-400/10"
            aria-label={en ? "Close my index" : "내 색인함 닫기"}
          >
            ✕
          </button>
        </div>
      </header>

      <div className="shrink-0 space-y-1.5 border-b border-sky-200/15 px-3 py-2">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={en ? "Search quotes, notes, tags, sources" : "문장·메모·태그·출처로 찾기"}
          className="w-full rounded-md border border-sky-200/20 bg-[#071322]/70 px-2 py-1 text-meta text-sky-50/90 outline-none placeholder:text-sky-100/35 focus:border-sky-200/40"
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
              className={`rounded-full border px-2 py-0.5 text-micro ${
                kind === row.id
                  ? "border-sky-300/45 bg-sky-400/20 text-sky-50"
                  : "border-sky-200/20 text-sky-100/65 hover:bg-sky-400/10"
              }`}
            >
              {en ? row.en : row.ko}
            </button>
          ))}
          <span aria-hidden className="mx-0.5 h-3 w-px bg-sky-200/20" />
          {INDEX_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              onClick={() => toggleColor(color)}
              aria-pressed={colors.includes(color)}
              aria-label={INDEX_COLOR_LABEL[color][en ? "en" : "ko"]}
              className={`h-4 w-4 rounded-sm border ${
                colors.includes(color) ? "border-sky-50" : "border-white/25"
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
                className={`rounded-full border px-1.5 py-0.5 text-micro ${
                  tags.includes(row.tag)
                    ? "border-amber-200/50 bg-amber-300/20 text-amber-50"
                    : "border-sky-200/20 text-sky-100/60 hover:bg-sky-400/10"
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
          <div className="px-2 py-6 text-center text-meta text-sky-100/50">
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
                className="rounded-lg border border-sky-200/15 bg-[#071322]/55 p-2"
                data-index-entry={entry.id}
                data-index-entry-kind={entry.kind}
              >
                <div className="flex items-start gap-1.5">
                  <span
                    aria-hidden
                    className="mt-1 h-3 w-1 shrink-0 rounded-sm"
                    style={{
                      background:
                        entry.kind === "scrap" ? "rgba(240,200,60,0.75)" : INDEX_COLOR_FILL[entry.color ?? "yellow"],
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onOpen(entry)}
                      className="line-clamp-3 w-full text-left text-meta leading-snug text-sky-50/90 hover:underline"
                      title={entry.quote}
                    >
                      {entry.kind === "scrap" ? `📄 ${entry.docTitle || shortQuote(entry.quote, 60)}` : `“${shortQuote(entry.quote, 120)}”`}
                    </button>
                    {entry.note.trim() && editing !== entry.id ? (
                      <p className="mt-1 whitespace-pre-line text-micro leading-snug text-sky-100/70">{entry.note}</p>
                    ) : null}
                    <p className="mt-1 truncate text-micro text-sky-100/40">
                      {[entry.docTitle, entry.sourceLabel, entry.createdAt.slice(0, 10)].filter(Boolean).join(" · ")}
                    </p>
                    {entry.kind === "scrap" ? <MyCallRow entry={entry} en={en} /> : null}
                    {entry.tags.length > 0 ? (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {entry.tags.map((tag) => (
                          <span key={tag} className="rounded-full border border-sky-200/20 px-1.5 text-micro text-sky-100/60">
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
                          className="w-full resize-none rounded border border-sky-200/25 bg-[#04101c]/80 p-1 text-micro text-sky-50/90 outline-none"
                          aria-label={en ? "Note" : "메모"}
                          data-index-edit-note
                        />
                        <input
                          value={tagDraft}
                          onChange={(event) => setTagDraft(event.target.value)}
                          placeholder={en ? "tags, comma separated" : "태그 (쉼표로 구분)"}
                          className="w-full rounded border border-sky-200/25 bg-[#04101c]/80 px-1 py-0.5 text-micro text-sky-50/90 outline-none"
                          aria-label={en ? "Tags" : "태그"}
                          data-index-edit-tags
                        />
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setEditing(null)}
                            className="rounded px-1.5 py-0.5 text-micro text-sky-100/60"
                          >
                            {en ? "Cancel" : "취소"}
                          </button>
                          <button
                            type="button"
                            onClick={() => commitEdit(entry)}
                            className="rounded border border-sky-200/40 bg-sky-400/20 px-2 py-0.5 text-micro font-semibold"
                            data-index-edit-save
                          >
                            {en ? "Save" : "저장"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpen(entry)}
                          className="rounded border border-sky-200/25 px-1.5 py-0.5 text-micro hover:bg-sky-400/10"
                        >
                          {en ? "Open source" : "원문으로"}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(entry)}
                          className="rounded border border-sky-200/25 px-1.5 py-0.5 text-micro hover:bg-sky-400/10"
                          data-index-edit={entry.id}
                        >
                          {en ? "Note · tags" : "메모·태그"}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeEntry(entry.id)}
                          className="rounded px-1.5 py-0.5 text-micro text-rose-200/80 hover:bg-rose-400/10"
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
    </aside>
  );
}
