"use client";

import { useEffect, useState } from "react";
import { docFileLinks, type DocFileLinkInput } from "@/lib/officialDocs/docFile";

const MUTED = "#5B4F3D";
const FAINT = "#665E50";
const BORDER = "rgba(107,74,34,0.25)";
const CHIP = { borderColor: "rgba(107,74,34,0.45)", background: "rgba(239,224,188,0.95)", color: "#3d2a12" };

/**
 * 원본 PDF를 이 화면 안에 그대로 띄우는 칸.
 *
 * 왜 iframe 하나로 끝내지 않는가
 *  - 파일은 발행처 서버가 아니라 우리 보관소(R2)에서 온다. 설정이 빠졌거나 파일이 지워졌으면
 *    iframe 안에 "Not found"라는 글자만 박혀서, 사용자에게는 "원문 공개를 거부당했다"로 보인다.
 *  - 그래서 띄우기 전에 HEAD로 한 번 확인하고, 파일이 안 오면 브라우저 오류 화면 대신
 *    이유와 함께 새 탭에서 여는 길을 준다.
 *  - 모바일 브라우저는 PDF를 iframe에 잘 못 그리는 경우가 많아 새 탭 열기를 항상 같이 둔다.
 */

type Probe = "checking" | "ready" | "unavailable";

/** 같은 문구를 위아래 두 번 쓰지 않도록 한 곳에서 만든다 */
function openPdfLink(src: string, en: boolean, options: { chip?: boolean; label?: string } = {}) {
  const { chip = false, label } = options;
  return (
    <a
      href={src}
      target="_blank"
      rel="noopener noreferrer"
      className={
        chip ? "rounded-sm border px-2 py-0.5 text-micro font-semibold underline" : "text-micro font-semibold underline"
      }
      style={chip ? CHIP : undefined}
      data-doc-open-pdf
    >
      {label ?? (en ? "Open the PDF in a new tab" : "PDF 새 탭에서 열기")}
    </a>
  );
}

export function DocPdfFrame({
  doc,
  title,
  en,
  heightClass = "h-[58vh]",
}: {
  doc: DocFileLinkInput;
  title: string;
  en: boolean;
  heightClass?: string;
}) {
  const links = docFileLinks(doc);
  const src = links.savedFile;
  const [probe, setProbe] = useState<Probe>("checking");

  useEffect(() => {
    if (!src) {
      setProbe("unavailable");
      return;
    }
    let alive = true;
    const ctrl = new AbortController();
    setProbe("checking");
    fetch(src, { method: "HEAD", signal: ctrl.signal, cache: "no-store" })
      .then((res) => {
        if (!alive) return;
        const type = res.headers.get("content-type") ?? "";
        setProbe(res.ok && type.includes("pdf") ? "ready" : "unavailable");
      })
      .catch(() => {
        if (alive) setProbe("unavailable");
      });
    return () => {
      alive = false;
      ctrl.abort();
    };
  }, [src]);

  return (
    <div className="mt-2" data-doc-pdf-frame data-pdf-state={probe}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {openPdfLink(src, en, { chip: true })}
        {links.publisherPage ? (
          <a
            href={links.publisherPage}
            target="_blank"
            rel="noopener noreferrer"
            className="text-micro underline"
            style={{ color: MUTED }}
          >
            {en ? "Publisher's page" : "발행 기관 페이지"}
          </a>
        ) : null}
        <span className="ml-auto text-micro" style={{ color: FAINT }}>
          {links.rendered
            ? en
              ? "Our own PDF copy of the publisher's page"
              : "발행 기관 웹페이지를 우리가 PDF로 저장한 사본"
            : en
              ? "Saved copy, unchanged"
              : "받은 그대로 보관한 사본"}
        </span>
      </div>

      {probe === "ready" ? (
        <iframe
          title={title}
          src={src}
          loading="lazy"
          className={`mt-1.5 w-full rounded-sm border bg-white ${heightClass}`}
          style={{ borderColor: BORDER }}
          data-doc-capture
        />
      ) : null}

      {probe === "checking" ? (
        <div
          className="mt-1.5 grid w-full place-items-center rounded-sm border border-dashed py-6"
          style={{ borderColor: BORDER, color: MUTED }}
        >
          <p className="text-micro">{en ? "Loading the saved copy…" : "보관한 원문을 불러오는 중…"}</p>
        </div>
      ) : null}

      {probe === "unavailable" ? (
        <div
          className="mt-1.5 rounded-sm border border-dashed px-2.5 py-2"
          style={{ borderColor: "rgba(107,74,34,0.4)", background: "rgba(247,237,212,0.6)" }}
          data-doc-pdf-fallback
        >
          <p className="text-micro leading-snug" style={{ color: "#3d2a12" }}>
            {en
              ? "We keep a saved copy of this document, but the file isn't coming through right now, so it can't be shown in this screen."
              : "이 문서는 우리가 사본을 보관하고 있지만, 지금은 파일이 넘어오지 않아 이 화면에 띄울 수 없습니다."}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            {openPdfLink(src, en)}
            {links.publisherPage ? (
              <a
                href={links.publisherPage}
                target="_blank"
                rel="noopener noreferrer"
                className="text-micro underline"
                style={{ color: MUTED }}
              >
                {en ? "Read it on the publisher's page" : "발행 기관 페이지에서 보기"}
              </a>
            ) : null}
            {links.archive ? (
              <a
                href={links.archive}
                target="_blank"
                rel="noopener noreferrer"
                className="text-micro underline"
                style={{ color: MUTED }}
              >
                {en ? "Web Archive snapshot" : "웹 아카이브 보관본"}
              </a>
            ) : null}
          </p>
        </div>
      ) : null}

      {probe === "ready" ? (
        <p className="mt-1 text-micro" style={{ color: FAINT }}>
          {en ? "Not showing? " : "화면에 안 보이면 "}
          {openPdfLink(src, en)}
        </p>
      ) : null}
    </div>
  );
}
