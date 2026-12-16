"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useUserIndex } from "@/hooks/useUserIndex";
import { occurrenceAt } from "@/lib/userIndexAnchor";
import {
  INDEX_COLORS,
  addEntry,
  entriesForDoc,
  removeEntry,
  updateEntry,
  type IndexColor,
  type IndexCoord,
  type IndexDocKind,
  type IndexEntry,
} from "@/lib/userIndexStore";
import {
  blockIndexOf,
  collectBlocks,
  indexIdFromNode,
  offsetsInBlock,
  paintHighlights,
} from "@/lib/userIndexPaint";
import { zc } from "@/lib/uiStack";
import { LineIcon } from "@/components/ui/LineIcon";

/** 본문 읽기 화면이 자기 자신을 색인함에 알려 주는 값 */
export type IndexDocRef = {
  docId: string;
  docKind: IndexDocKind;
  docTitle: string;
  sourceLabel?: string | null;
  sourceUrl?: string | null;
  coord?: IndexCoord | null;
};

type Pending =
  | { mode: "new"; quote: string; block: number; occurrence: number; start: number; end: number; x: number; y: number }
  | { mode: "edit"; id: string; x: number; y: number };

/**
 * 본문 위의 형광펜 판.
 *
 *  - 글자를 끌어 선택하면 그 자리에 작은 공구 막대가 뜬다: 색 셋 + 메모.
 *  - 이미 그은 형광펜을 누르면 같은 막대가 메모를 고치고 지울 수 있는 모드로 뜬다.
 *  - 저장은 `localStorage`에 바로 된다(계정 없음). 화면은 저장소가 바뀌었다고 알려 주면
 *    그때 본문에 다시 칠한다 — 그래서 패널에서 지운 형광펜도 본문에서 같이 사라진다.
 *
 * 칠하기·되돌리기는 `lib/userIndexPaint`가 맡는다. 여기서는 "어디를 골랐나"와
 * "무엇을 저장하나"만 다룬다.
 */
export function UserIndexSurface({
  doc,
  className,
  children,
  ariaLabel,
}: {
  doc: IndexDocRef;
  className?: string;
  children: ReactNode;
  ariaLabel?: string;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const entries = useUserIndex();
  const mine = entriesForDoc(entries, doc.docId);
  const [pending, setPending] = useState<Pending | null>(null);
  const [note, setNote] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);

  const close = useCallback(() => {
    setPending(null);
    setNoteOpen(false);
    setNote("");
  }, []);

  // 본문에 다시 칠하기 — 항목이 바뀌거나(추가·삭제·색 변경) 문서가 바뀌면
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    paintHighlights(root, mine);
    // mine 배열은 매 렌더 새로 만들어지므로 길이·내용 서명으로 비교한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.docId, mine.map((entry) => `${entry.id}:${entry.color}:${entry.anchor?.block}:${entry.anchor?.occurrence}`).join("|")]);

  // 끌어서 고른 글자 → 공구 막대
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onUp = () => {
      window.setTimeout(() => {
        const selection = window.getSelection();
        if (!selection || selection.isCollapsed || selection.rangeCount === 0) return;
        const range = selection.getRangeAt(0);
        if (!root.contains(range.commonAncestorContainer)) return;
        const quote = selection.toString().replace(/\s+/g, " ").trim();
        if (quote.length < 2) return;
        const block = blockIndexOf(root, range.startContainer);
        if (block < 0) return;
        const blocks = collectBlocks(root);
        const box = blocks[block];
        if (!box) return;
        const offsets = offsetsInBlock(box, range);
        const rect = range.getBoundingClientRect();
        const anchorStart = offsets?.start ?? 0;
        const occurrence = occurrenceAt(box.textContent ?? "", quote, anchorStart);
        setPending({
          mode: "new",
          quote,
          block,
          occurrence,
          start: offsets?.start ?? -1,
          end: offsets?.end ?? -1,
          x: rect.left + rect.width / 2,
          y: rect.top,
        });
        setNote("");
        setNoteOpen(false);
      }, 10);
    };
    root.addEventListener("mouseup", onUp);
    root.addEventListener("touchend", onUp);
    return () => {
      root.removeEventListener("mouseup", onUp);
      root.removeEventListener("touchend", onUp);
    };
  }, []);

  const onMarkClick = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      const id = indexIdFromNode(event.target as Node);
      if (!id) return;
      const entry = entries.find((row) => row.id === id);
      if (!entry) return;
      const element = (event.target as HTMLElement).closest<HTMLElement>(`mark[data-cv-index-id="${id}"]`);
      const rect = element?.getBoundingClientRect();
      event.stopPropagation();
      setPending({
        mode: "edit",
        id,
        x: rect ? rect.left + rect.width / 2 : event.clientX,
        y: rect ? rect.top : event.clientY,
      });
      setNote(entry.note);
      setNoteOpen(entry.note.length > 0);
      window.getSelection()?.removeAllRanges();
    },
    [entries],
  );

  const save = (color: IndexColor) => {
    if (!pending) return;
    if (pending.mode === "new") {
      addEntry({
        kind: "highlight",
        docId: doc.docId,
        docKind: doc.docKind,
        docTitle: doc.docTitle,
        sourceLabel: doc.sourceLabel ?? null,
        sourceUrl: doc.sourceUrl ?? null,
        coord: doc.coord ?? null,
        quote: pending.quote,
        color,
        note: noteOpen ? note : "",
        anchor: {
          block: pending.block,
          occurrence: pending.occurrence,
          start: pending.start,
          end: pending.end,
        },
      });
    } else {
      updateEntry(pending.id, { color });
    }
    window.getSelection()?.removeAllRanges();
    close();
  };

  const saveNote = () => {
    if (!pending) return;
    if (pending.mode === "new") {
      addEntry({
        kind: "highlight",
        docId: doc.docId,
        docKind: doc.docKind,
        docTitle: doc.docTitle,
        sourceLabel: doc.sourceLabel ?? null,
        sourceUrl: doc.sourceUrl ?? null,
        coord: doc.coord ?? null,
        quote: pending.quote,
        color: "yellow",
        note,
        anchor: {
          block: pending.block,
          occurrence: pending.occurrence,
          start: pending.start,
          end: pending.end,
        },
      });
    } else {
      updateEntry(pending.id, { note });
    }
    window.getSelection()?.removeAllRanges();
    close();
  };

  return (
    <>
      <div ref={rootRef} className={className} data-user-index-surface={doc.docId} aria-label={ariaLabel}>
        {/* 형광펜 누름은 캡처 단계에서 받는다 — 본문 안의 링크·단추를 가로채지 않도록 */}
        <div className="contents" onClickCapture={onMarkClick}>
          {children}
        </div>
      </div>

      {mine.length > 0 ? (
        <p className="sr-only" data-user-index-count={mine.length}>
          {`이 글에 형광펜 ${mine.length}개`}
        </p>
      ) : null}

      {pending ? (
        <div
          className={`fixed ${zc("panel")}`}
          style={{
            left: Math.max(12, Math.min(pending.x - 92, (typeof window !== "undefined" ? window.innerWidth : 1200) - 200)),
            top: Math.max(8, pending.y - (noteOpen ? 128 : 46)),
          }}
          data-cv-index-ignore
          data-index-toolbar
        >
          <div
            className="w-[196px] rounded-lg border p-1.5 shadow-2xl backdrop-blur"
            style={{ borderColor: "rgba(20,19,16,0.35)", background: "rgba(250,246,236,0.97)" }}
            role="toolbar"
            aria-label="형광펜과 메모"
          >
            <div className="flex items-center gap-1">
              {INDEX_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => save(color)}
                  aria-label={`${color === "yellow" ? "노랑" : color === "pink" ? "분홍" : "파랑"} 형광펜`}
                  data-index-color={color}
                  className="h-6 flex-1 rounded border border-black/15"
                  style={{
                    background:
                      color === "yellow" ? "#f0c83c" : color === "pink" ? "#f0829f" : "#78aaeb",
                  }}
                />
              ))}
              <button
                type="button"
                onClick={() => (pending.mode === "new" ? setNoteOpen((v) => !v) : (removeEntry(pending.id), close()))}
                className="h-6 rounded border border-black/15 px-1.5 text-micro font-semibold"
                style={{ color: pending.mode === "new" ? "#141310" : "#8f2f2f" }}
                aria-label={pending.mode === "new" ? "메모 달기" : "이 형광펜 지우기"}
                data-index-note-toggle={pending.mode === "new" ? "1" : undefined}
                data-index-delete={pending.mode === "edit" ? "1" : undefined}
              >
                {pending.mode === "new" ? "메모" : "지우기"}
              </button>
              <button
                type="button"
                onClick={close}
                aria-label="닫기"
                className="h-6 rounded px-1 text-micro"
                style={{ color: "#5B4F3D" }}
              >
                ✕
              </button>
            </div>
            {noteOpen ? (
              <div className="mt-1.5">
                <textarea
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  rows={3}
                  placeholder="왜 이 문장을 담았나"
                  className="w-full resize-none rounded border border-black/20 bg-white/90 p-1 text-meta"
                  style={{ color: "#141310" }}
                  data-index-note-input
                />
                <div className="mt-1 flex justify-end gap-1">
                  {pending.mode === "edit" ? (
                    <button
                      type="button"
                      onClick={() => {
                        removeEntry(pending.id);
                        close();
                      }}
                      className="rounded px-1.5 py-0.5 text-micro"
                      style={{ color: "#8f2f2f" }}
                    >
                      지우기
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={saveNote}
                    className="rounded border border-black/25 px-2 py-0.5 text-micro font-semibold"
                    style={{ color: "#141310", background: "rgba(240,200,60,0.5)" }}
                    data-index-note-save
                  >
                    저장
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}

/** 문서 한 건 통째로 담기 — 사건 파일 머리말에 놓는다 */
export function UserIndexScrapButton({
  doc,
  summary,
  lang = "ko",
}: {
  doc: IndexDocRef;
  /** 스크랩에 함께 남길 첫 문장(보통 사건의 한 줄 요약) */
  summary: string;
  lang?: "ko" | "en";
}) {
  const entries = useUserIndex();
  const en = lang === "en";
  const already = entries.find((entry) => entry.kind === "scrap" && entry.docId === doc.docId) ?? null;
  const [savedAt, setSavedAt] = useState<string | null>(null);

  const toggle = () => {
    if (already) {
      removeEntry(already.id);
      setSavedAt(null);
      return;
    }
    const entry: IndexEntry | null = addEntry({
      kind: "scrap",
      docId: doc.docId,
      docKind: doc.docKind,
      docTitle: doc.docTitle,
      sourceLabel: doc.sourceLabel ?? null,
      sourceUrl: doc.sourceUrl ?? null,
      coord: doc.coord ?? null,
      quote: (summary || doc.docTitle).slice(0, 400),
      tags: [],
    });
    if (entry) setSavedAt(entry.createdAt);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={Boolean(already)}
      aria-label={already ? (en ? "Remove this document from my index" : "내 색인함에서 이 문서 빼기") : en ? "Keep this document in my index" : "이 문서를 내 색인함에 담기"}
      data-index-scrap
      className="inline-flex shrink-0 items-center gap-1 border px-1.5 py-0.5 font-mono text-micro font-semibold leading-none transition"
      style={
        already
          ? { borderColor: "#6b4a22", background: "rgba(240,200,60,0.35)", color: "#141310" }
          : { borderColor: "rgba(107,74,34,0.45)", background: "transparent", color: "#5B4F3D" }
      }
    >
      <LineIcon name="bookmark" />
      {already ? (en ? "Kept" : "담김") : en ? "Keep" : "담기"}
      {savedAt ? <span className="sr-only">{savedAt}</span> : null}
    </button>
  );
}
