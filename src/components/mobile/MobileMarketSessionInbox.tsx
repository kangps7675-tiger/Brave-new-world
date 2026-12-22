"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import {
  EMPTY_MARKET_SESSION_INBOX,
  getMarketSessionInbox,
  subscribeMarketSessionInbox,
} from "@/lib/marketSessionInbox";
import {
  readMarketSessionNotificationPermission,
  requestMarketSessionAlertPermission,
  type MarketSessionPermissionState,
} from "@/lib/marketSessionNotify";
import { MT } from "@/components/mobile/mobileTerminal";

/** 황금 배지 — Flash 황금 테두리와 같은 색을 어두운 터미널 바탕에 맞춘 값 */
const GOLD_BORDER = "rgba(234, 179, 8, 0.6)";
const GOLD_INK = "#facc15";
const GOLD_BG = "rgba(234, 179, 8, 0.14)";

const LABEL = "font-mono text-micro font-bold uppercase tracking-[0.14em] text-cv-amberText";
const PRESS = "active:bg-cv-termLine/40 motion-reduce:transition-none";

function clockOf(ms: number): string {
  const d = new Date(ms);
  if (!Number.isFinite(d.getTime())) return "";
  const h = String(d.getHours()).padStart(2, "0");
  const m = String(d.getMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}

type PermissionView = MarketSessionPermissionState | "loading";

/**
 * 폰 「알림」 탭의 증시 장 시작·마감 알림 기록.
 *
 * 모바일에서는 Flash 팝업 대신 이 목록과 (권한이 있으면) 브라우저/PWA 알림으로 전달한다.
 * 권한은 스스로 묻지 않고, 여기 「알림 허용」 단추를 누른 순간(사용자 제스처)에만 요청한다.
 * 권한이 없어도 기록은 항상 남는다.
 */
export function MobileMarketSessionInbox({ en, lang }: { en: boolean; lang: "ko" | "en" }) {
  const items = useSyncExternalStore(
    subscribeMarketSessionInbox,
    getMarketSessionInbox,
    () => EMPTY_MARKET_SESSION_INBOX,
  );
  const [permission, setPermission] = useState<PermissionView>("loading");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setPermission(readMarketSessionNotificationPermission());
  }, []);

  const enable = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      const next = await requestMarketSessionAlertPermission(lang);
      setPermission(next);
    } finally {
      setBusy(false);
    }
  }, [busy, lang]);

  const canAsk = permission === "default" || permission === "native";
  const blocked = permission === "denied" || permission === "unsupported";

  return (
    <section
      data-mobile-market-session-inbox
      className="mt-2 border-t"
      style={{ borderColor: MT.line }}
    >
      <div className="flex items-center gap-2 px-3 pb-1 pt-2.5">
        <h2 className={`min-w-0 truncate ${LABEL}`}>
          {en ? "Market open · close" : "증시 장 시작·마감"}
        </h2>
        {canAsk ? (
          <button
            type="button"
            onClick={() => void enable()}
            disabled={busy}
            data-market-session-enable
            className={`ml-auto shrink-0 rounded-[2px] border px-1.5 py-0.5 font-mono text-micro font-semibold leading-none disabled:opacity-60 ${PRESS}`}
            style={{ borderColor: "rgba(245,158,11,0.55)", background: MT.amberWash, color: MT.amber }}
          >
            {busy ? (en ? "Asking…" : "요청 중…") : en ? "Allow alerts" : "알림 허용"}
          </button>
        ) : permission === "granted" ? (
          <span
            className="ml-auto shrink-0 font-mono text-micro font-semibold leading-none"
            style={{ color: GOLD_INK }}
            data-market-session-permission="granted"
          >
            {en ? "Alerts on" : "알림 켜짐"}
          </span>
        ) : (
          <span className="ml-auto shrink-0 font-mono text-micro tabular-nums" style={{ color: MT.muted }}>
            {items.length}
          </span>
        )}
      </div>

      {items.length === 0 ? (
        <p className="break-keep px-3 pb-2.5 text-micro leading-relaxed" style={{ color: MT.muted }}>
          {en
            ? "New York, Seoul, Tokyo, London, Frankfurt and Hong Kong regular-session opens and closes are recorded here."
            : "뉴욕·서울·도쿄·런던·프랑크푸르트·홍콩 정규장의 개장과 마감 알림이 여기에 남습니다."}
        </p>
      ) : (
        <ul data-mobile-market-session-list>
          {items.slice(0, 6).map((item) => (
            <li
              key={item.id}
              className="flex items-start gap-2 border-b px-3 py-2 last:border-b-0"
              style={{ borderColor: MT.lineSoft }}
              data-market-session-item={item.id}
              data-market-session-delivery={item.delivery}
            >
              <span
                className="mt-[1px] shrink-0 rounded-[2px] border px-1 py-0.5 font-mono text-micro font-extrabold leading-none"
                style={{ borderColor: GOLD_BORDER, color: GOLD_INK, background: GOLD_BG }}
              >
                {item.event === "market-open" ? (en ? "OPEN" : "장 시작") : en ? "CLOSE" : "장 마감"}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-caption font-semibold leading-snug" style={{ color: MT.text }}>
                  {en ? item.headlineEn : item.headlineKo}
                </span>
                <span className="mt-0.5 block text-micro leading-snug" style={{ color: MT.text3 }}>
                  {en ? item.detailEn : item.detailKo}
                </span>
              </span>
              <time
                className="shrink-0 font-mono text-micro tabular-nums"
                style={{ color: MT.muted }}
                dateTime={new Date(item.at).toISOString()}
              >
                {clockOf(item.at)}
              </time>
            </li>
          ))}
        </ul>
      )}

      {blocked ? (
        <p
          className="border-t px-3 py-1.5 text-micro leading-snug"
          style={{ borderColor: MT.lineSoft, color: MT.muted }}
          data-market-session-permission={permission}
        >
          {permission === "denied"
            ? en
              ? "Browser notifications are off. Alerts stay in this list only."
              : "브라우저 알림이 꺼져 있어 이 목록에만 남습니다."
            : en
              ? "This browser does not support notifications. Alerts stay in this list only."
              : "이 브라우저는 알림을 지원하지 않아 이 목록에만 남습니다."}
        </p>
      ) : null}
    </section>
  );
}
