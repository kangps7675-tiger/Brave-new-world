"use client";

import { useState } from "react";
import type { AisVessel, FirmsFire, MilitaryAircraft } from "@/data/geoTypes";
import type { StackItem } from "@/lib/incidentStack/build";
import type { TelegramAlert } from "@/lib/telegramAlerts";
import type { CheckPlace } from "@/lib/crossCheck/incidentSlots";
import type { FrontMap } from "@/lib/crossCheck/witnessFeeds";
import { useCheckSlots } from "@/components/globe/hooks/useCheckSlots";

import {
  RESULT_LABEL,
  WITNESS_NAME,
  claim,
  evidenceText,
  note,
} from "@/lib/crossCheck/slotCopy";

export function CrossCheckSlots({
  en,
  item,
  place,
  tone = "paper",
  vessels,
  fires,
  aircraft,
  posts,
  front,
}: {
  en: boolean;
  item: StackItem;
  place: CheckPlace;
  /** 선박 스택은 어두운 바탕, 속보창은 종이 바탕 */
  tone?: "ink" | "paper";
  /** 받아 둔 선박 위치. 없으면 위치 대조를 열지 않는다. */
  vessels?: readonly AisVessel[] | null;
  fires?: readonly FirmsFire[] | null;
  aircraft?: readonly MilitaryAircraft[] | null;
  posts?: readonly TelegramAlert[] | null;
  /** 이미 화면에 떠 있는 전선 면. 없으면 같은 기록을 받아 온다. */
  front?: FrontMap;
}) {
  const { slots, reports } = useCheckSlots({ item, place, vessels, fires, aircraft, posts, front });
  const [openId, setOpenId] = useState<"report" | "witness" | null>(null);
  const paper = tone !== "ink";
  return (
    <div
      className={
        paper
          ? "rounded-sm border border-[#6b4a22]/30 bg-[#efe0bc]/60 px-2 py-1.5"
          : "border-b border-amber-600/25 px-2.5 py-2"
      }
      data-cross-check
    >
      <p className={paper ? "text-micro font-semibold text-[#5c4020]/90" : "text-micro font-medium text-amber-200/70"}>
        {en ? "Against an original" : "원본과 대조"}
      </p>
      <ul className="mt-1 space-y-1.5">
        {slots.map((slot) => {
          const stamp = RESULT_LABEL[slot.result];
          const placeLabel = en ? WITNESS_NAME[slot.place].en : WITNESS_NAME[slot.place].ko;
          const source =
            slot.id === "witness"
              ? slot.sensor && slot.sourceName && !["ais", "alert", "statement", "record"].includes(slot.sourceName)
                ? `${placeLabel} · ${slot.sourceName}`
                : placeLabel
              : slot.sourceName;
          return (
            <li key={slot.id} className={paper ? undefined : "rounded-sm border border-amber-600/20 bg-black/20 px-1.5 py-1"}>
              <div className="flex items-center gap-1.5">
                <span
                  className={`rounded-sm px-1 text-micro font-medium ${paper ? "bg-[#6b4a22]/15 text-[#3d2a12]" : "bg-amber-500/25 text-amber-50"}`}
                >
                  {en ? stamp.en : stamp.ko}
                </span>
                <span className={paper ? "text-micro text-[#5c4020]/80" : "text-micro text-amber-200/70"}>{source}</span>
              </div>
              <p className={paper ? "mt-0.5 text-micro leading-snug text-[#2a1c0a]" : "mt-0.5 text-micro leading-snug text-amber-50"}>
                {claim(slot, item, en)}
              </p>
              <p className={paper ? "text-micro leading-snug text-[#5c4020]/75" : "text-micro leading-snug text-amber-100/60"}>
                {note(slot, en)}
              </p>
              <button
                type="button"
                className={
                  paper
                    ? "text-micro text-[#3d2a12] underline decoration-[#6b4a22]/40 underline-offset-2"
                    : "text-micro text-amber-100 underline decoration-amber-400/40 underline-offset-2"
                }
                aria-expanded={openId === slot.id}
                onClick={() => setOpenId((cur) => (cur === slot.id ? null : slot.id))}
              >
                {openId === slot.id ? (en ? "Hide evidence" : "근거 접기") : en ? "Evidence and original" : "근거와 원문"}
              </button>
              {openId === slot.id ? (
                <div className={paper ? "mt-1 space-y-1" : "mt-1 space-y-1"}>
                  <p className={paper ? "text-micro font-semibold text-[#5c4020]" : "text-micro font-semibold text-amber-100"}>
                    {en ? "Evidence" : "근거"}
                  </p>
                  <p className={paper ? "whitespace-pre-line text-micro leading-snug text-[#2a1c0a]" : "whitespace-pre-line text-micro leading-snug text-amber-50"}>
                    {evidenceText(slot, en)}
                  </p>
                  <p className={paper ? "text-micro font-semibold text-[#5c4020]" : "text-micro font-semibold text-amber-100"}>
                    {en ? "Original" : "원문"}
                  </p>
                  {slot.body ? (
                    <p
                      className={
                        paper
                          ? "max-h-64 overflow-y-auto whitespace-pre-line text-micro leading-snug text-[#2a1c0a]"
                          : "max-h-64 overflow-y-auto whitespace-pre-line text-micro leading-snug text-amber-50"
                      }
                    >
                      {slot.body}
                    </p>
                  ) : (
                    <p className={paper ? "text-micro leading-snug text-[#5c4020]/80" : "text-micro leading-snug text-amber-100/70"}>
                      {slot.href
                        ? en
                          ? "The full text is at the address below."
                          : "전문은 아래 주소에 있습니다."
                        : slot.id === "witness" && (slot.place === "ship" || slot.sensor === "heat" || slot.sensor === "track")
                          ? en
                            ? "This row is a position or a time, not a piece of writing."
                            : "이 칸은 글이 아니라 위치와 시각입니다."
                          : en
                            ? "No text is held for this row."
                            : "이 칸에 받아 둔 글이 없습니다."}
                    </p>
                  )}
                  {slot.partial ? (
                    <p className={paper ? "text-micro leading-snug text-[#5c4020]/80" : "text-micro leading-snug text-amber-100/70"}>
                      {en
                        ? "Only the opening is kept here. The rest is at the address below."
                        : "앞부분만 받아 두었습니다. 나머지는 아래 주소입니다."}
                    </p>
                  ) : null}
                </div>
              ) : null}
              {slot.href ? (
                <a
                  href={slot.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={
                    paper
                      ? "text-micro text-[#3d2a12] underline decoration-[#6b4a22]/40 underline-offset-2"
                      : "mt-1 inline-block text-micro text-amber-100 underline decoration-amber-400/40 underline-offset-2 hover:text-amber-50"
                  }
                >
                  {slot.kind === "pdf" ? (en ? "Open PDF" : "PDF 열기") : en ? "Open original" : "원문 열기"}
                </a>
              ) : null}
            </li>
          );
        })}
      </ul>
      {reports.length > 0 ? (
        <div className="mt-1.5 space-y-1.5">
          <p className={paper ? "text-micro font-semibold text-[#5c4020]/90" : "text-micro font-medium text-amber-200/70"}>
            {en ? "Reports for this incident" : "이 사건에서 열 보고"}
          </p>
          {reports.map((report) => (
            <div key={report.id}>
              <p className={paper ? "text-micro leading-snug text-[#2a1c0a]" : "text-micro leading-snug text-amber-50"}>
                <span className={paper ? "font-semibold" : "font-medium text-amber-100"}>{report.sourceName}</span>
                {" · "}
                {report.matched ? (en ? "Original" : "원문") : en ? "Collected reports" : "보고가 모인 곳"}
              </p>
              <p className={paper ? "text-micro leading-snug text-[#5c4020]/80" : "text-micro leading-snug text-amber-100/70"}>
                {en ? report.noteEn : report.noteKo}
              </p>
              <a
                href={report.href}
                target="_blank"
                rel="noopener noreferrer"
                className={
                  paper
                    ? "text-micro text-[#3d2a12] underline decoration-[#6b4a22]/40 underline-offset-2"
                    : "text-micro text-amber-100 underline decoration-amber-400/40 underline-offset-2 hover:text-amber-50"
                }
              >
                {report.kind === "pdf" ? (en ? "Open PDF" : "PDF 열기") : en ? "Open" : "열기"}
              </a>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
