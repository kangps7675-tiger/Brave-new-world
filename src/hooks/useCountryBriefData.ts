"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NewsStreamItem, NewsStreamPayload } from "@/lib/news/types";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { mergeDocLists, recentDocsQuery, standingDocsQuery } from "@/lib/officialDocs/docWindows";
import { buildCountryBrief } from "@/lib/countryBrief/build";
import type { CountryBrief, CountryCode } from "@/lib/countryBrief/types";

const REFRESH_MS = 5 * 60_000;

export type CountryBriefData = {
  brief: CountryBrief | null;
  loading: boolean;
  /** 뉴스·문서 중 못 받은 쪽 — 화면이 「갱신 실패」로 적는다 */
  failed: { news: boolean; docs: boolean };
  refresh: () => void;
};

/**
 * 「내 나라에 닿는 것」 칸의 재료 — 지구본 화면이 이미 쓰는 두 주소에서 한 번만 받아 와
 * 나라를 바꿀 때마다 그 자리에서 다시 고른다. 나라를 오갈 때 서버를 다시 부르지 않는다.
 *
 * `enabled`가 false면 아무것도 부르지 않는다(패널을 처음 열 때 받는다).
 */
export function useCountryBriefData(country: CountryCode, lang: LabelLanguage, enabled: boolean): CountryBriefData {
  const [news, setNews] = useState<NewsStreamItem[]>([]);
  const [docs, setDocs] = useState<PolledDoc[]>([]);
  const [fetched, setFetched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState({ news: false, docs: false });
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    setLoading(true);
    const [n, d, s] = await Promise.allSettled([
      fetch(`/api/news-stream?lang=${lang}`, { cache: "no-store" }).then((r) =>
        r.ok ? (r.json() as Promise<NewsStreamPayload>) : Promise.reject(new Error(String(r.status))),
      ),
      fetch(recentDocsQuery(180), { cache: "no-store" }).then((r) =>
        r.ok ? (r.json() as Promise<{ docs?: PolledDoc[] }>) : Promise.reject(new Error(String(r.status))),
      ),
      fetch(standingDocsQuery(), { cache: "no-store" }).then((r) =>
        r.ok ? (r.json() as Promise<{ docs?: PolledDoc[] }>) : { docs: [] },
      ),
    ]);
    if (n.status === "fulfilled") setNews([...(n.value.verified ?? []), ...(n.value.stateMedia ?? [])]);
    if (d.status === "fulfilled") {
      const recent = Array.isArray(d.value.docs) ? d.value.docs : [];
      const standing = s.status === "fulfilled" && Array.isArray(s.value.docs) ? s.value.docs : [];
      setDocs(mergeDocLists(recent, standing));
    }
    setFailed({ news: n.status === "rejected", docs: d.status === "rejected" });
    setFetched(true);
    setNow(Date.now());
    setLoading(false);
  }, [lang]);

  useEffect(() => {
    if (!enabled) return;
    if (!fetched) void load();
    const poll = setInterval(() => void load(), REFRESH_MS);
    const tick = setInterval(() => setNow(Date.now()), 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, fetched, load]);

  const brief = useMemo(
    () => (fetched ? buildCountryBrief(country, { news, docs, now, lang }) : null),
    [fetched, country, news, docs, now, lang],
  );

  return { brief, loading, failed, refresh: () => void load() };
}
