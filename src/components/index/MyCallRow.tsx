"use client";

import { useEffect, useState } from "react";
import {
  MY_CALL_KINDS,
  MY_CALL_NOTE_MAX,
  MY_CALL_LABEL,
  callForDoc,
  readCalls,
  setCall,
  subscribeCalls,
  type MyCall,
} from "@/lib/myCalls";
import type { IndexEntry } from "@/lib/userIndexStore";

/** 내 색인함 스크랩 한 줄 아래의 «내 판단» — 세 단추. 결과 대조는 아직 없다(준비 중). */
export function MyCallRow({ entry, en }: { entry: IndexEntry; en: boolean }) {
  const [calls, setCalls] = useState<MyCall[]>([]);
  useEffect(() => {
    const sync = () => setCalls(readCalls());
    sync();
    return subscribeCalls(sync);
  }, []);
  const mine = callForDoc(calls, entry.docId);

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1" data-my-call-row={entry.docId}>
      <span className="text-micro text-sky-100/45">{en ? "My call" : "내 판단"}</span>
      {MY_CALL_KINDS.map((kind) => (
        <button
          key={kind}
          type="button"
          aria-pressed={mine?.call === kind}
          onClick={() =>
            setCall({
              docId: entry.docId,
              docTitle: entry.docTitle,
              sourceLabel: entry.sourceLabel,
              sourceUrl: entry.sourceUrl,
              call: kind,
            })
          }
          className={`rounded-full border px-1.5 py-0.5 text-micro ${
            mine?.call === kind
              ? "border-sky-200/70 bg-sky-300/20 text-sky-50"
              : "border-sky-200/20 text-sky-100/60 hover:text-sky-50"
          }`}
        >
          {MY_CALL_LABEL[kind][en ? "en" : "ko"]}
        </button>
      ))}
      {mine ? <span className="text-micro text-sky-100/40">{mine.at.slice(0, 10)}</span> : null}
      {mine ? (
        <input
          key={`${mine.id}:${mine.call}`}
          defaultValue={mine.note}
          maxLength={MY_CALL_NOTE_MAX}
          placeholder={en ? "One line why" : "왜 그렇게 봤나 한 줄"}
          aria-label={en ? "Why I called it this way" : "왜 그렇게 봤나"}
          onBlur={(event) => {
            const note = event.target.value.trim();
            if (note === mine.note) return;
            setCall({
              docId: entry.docId,
              docTitle: entry.docTitle,
              sourceLabel: entry.sourceLabel,
              sourceUrl: entry.sourceUrl,
              call: mine.call,
              note,
            });
          }}
          className="w-full rounded border border-sky-200/20 bg-transparent px-1.5 py-0.5 text-micro text-sky-50 placeholder:text-sky-100/30"
        />
      ) : null}
    </div>
  );
}
