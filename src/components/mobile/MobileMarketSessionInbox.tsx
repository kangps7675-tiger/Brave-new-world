"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import {
  EMPTY_MARKET_SESSION_INBOX,
  getMarketSessionInbox,
  subscribeMarketSessionInbox,
  type MarketSessionInboxItem,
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

export type MarketSessionPermissionView = MarketSessionPermissionState | "loading";

export type MobileMarketSessionInboxViewProps = {
  en: boolean;
  items: readonly MarketSessionInboxItem[];
  permission: MarketSessionPermissionView;
  busy: boolean;
  onEnable: () => void;
};

/**
 * 순수 화면 — 검사는 이 컴포넌트를 SSR로 그린다.
 *
 * 2026-12-22 모바일 홈 다이어트:
 *  - 기록이 0건이면 「0」 머리 · 설명 두 줄 · 권한 안내를 통째로 숨긴다.
 *    장 시작·마감 알림이 실제로 있을 때만 목록을 세운다.
 *  - 「브라우저 알림이 꺼져 있어 이 목록에만 남습니다」 두 줄 안내는 첫 화면에서 걷고,
 *    머리 옆 짧은 「알림 꺼짐」 배지로만 남긴다.
 *  - 항목 사이 가로 구분선 없이 패딩으로 나눈다.
 */
export function MobileMarketSessionInboxView({
  en,
  items,
  permission,
  busy,
  onEnable,
}: MobileMarketSessionInboxViewProps) {
  if (items.length === 0) return null;

  const canAsk = permission === "default" || permission === "native";
  const blocked = permission === "denied" || permission === "unsupported";

  return (
    <section
      data-mobile-market-session-inbox
      className="mt-2 border-t"
      style={{ borderColor: MT.line }}
    >
      <div className="flex items-center gap-2 px-3 pb-1 pt-3">
        <h2 className={`min-w-0 truncate ${LABEL}`}>
          {en ? "Market open · close" : "증시 장 시작·마감"}
        </h2>
        {canAsk ? (
          <button
            type="button"
            onClick={onEnable}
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
        ) : blocked ? (
          /* 꺼져 있다는 두 줄짜리 안내는 첫 화면에서 걷고, 머리 옆 짧은 배지로만 남긴다 */
          <span
            className="ml-auto shrink-0 rounded-[2px] border px-1 py-0.5 font-mono text-micro font-semibold leading-none"
            style={{ borderColor: MT.line, color: MT.muted }}
            data-market-session-permission={permission}
          >
            {en ? "Alerts off" : "알림 꺼짐"}
          </span>
        ) : (
          <span className="ml-auto shrink-0 font-mono text-micro tabular-nums" style={{ color: MT.muted }}>
            {items.length}
          </span>
        )}
      </div>

      <ul data-mobile-market-session-list>
        {items.slice(0, 6).map((item) => (
          <li
            key={item.id}
            className="flex items-start gap-2 px-3 py-2.5"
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
    </section>
  );
}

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
  const [permission, setPermission] = useState<MarketSessionPermissionView>("loading");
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

  return (
    <MobileMarketSessionInboxView
      en={en}
      items={items}
      permission={permission}
      busy={busy}
      onEnable={() => void enable()}
    />
  );
}
