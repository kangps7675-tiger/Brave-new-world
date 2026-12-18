"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { RoutePort } from "@/lib/routeCheck";
import { ensurePortDirectory, portDirectoryReady, searchPortDirectory } from "@/lib/portDirectory";
import { builtinResults, portChoiceToResult, type PortSearchResult } from "@/lib/portSearch";

type Props = {
  lang: LabelLanguage;
  label: string;
  placeholder: string;
  value: RoutePort | null;
  onSelect: (port: RoutePort | null) => void;
};

const FIELD =
  "w-full rounded-[2px] border border-cv-line/70 bg-cv-bg px-2 py-1 font-mono text-micro text-cv-text placeholder:text-cv-text3 focus:border-cv-focus focus:outline-none";
const LIST =
  "absolute left-0 right-0 top-full z-10 mt-1 max-h-64 overflow-y-auto rounded-[3px] border border-cv-line/70 bg-cv-bg shadow-2xl";

function toRoutePort(r: PortSearchResult): RoutePort {
  return {
    id: r.id,
    ko: r.ko,
    en: r.en,
    countryKo: r.countryKo,
    countryEn: r.countryEn,
    lat: r.lat,
    lng: r.lng,
    gateway: r.gateway,
    custom: r.source === "geocode",
  };
}

function labelOf(p: RoutePort, en: boolean): string {
  return en ? p.en : p.ko;
}

/**
 * 항구 검색 입력창 — 손수 고른 항구와 전 세계 WPI 항구를 즉시 거르고, 거기에 없는
 * 지명만 /api/port-search로 지오코딩한다.
 *
 * 전 세계 목록(약 3,800개)은 창을 처음 열 때 한 번만 받아 온다(동적 import). 그 전에는
 * 손수 고른 항구로 먼저 답하고, 목록이 도착하면 같은 입력으로 다시 거른다.
 * 키보드(↑↓·Enter·Esc)와 화면 읽기용 combobox 규칙을 따른다.
 */
export function PortCombobox({ lang, label, placeholder, value, onSelect }: Props) {
  const en = lang === "en";
  const listId = useId();
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(0);
  const [worldReady, setWorldReady] = useState(() => portDirectoryReady());
  const [remote, setRemote] = useState<PortSearchResult[] | null>(null);
  const [remoteQuery, setRemoteQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [attribution, setAttribution] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  // 창을 처음 열 때 전 세계 항구 색인을 받아 둔다 (한 번만, 240KB 청크)
  useEffect(() => {
    if (!focused || worldReady) return;
    let alive = true;
    void ensurePortDirectory().then(() => {
      if (alive) setWorldReady(true);
    });
    return () => {
      alive = false;
    };
  }, [focused, worldReady]);

  const local = useMemo<PortSearchResult[]>(() => {
    if (!query.trim()) {
      return worldReady ? searchPortDirectory("", 8).map(portChoiceToResult) : builtinResults("", 8);
    }
    if (worldReady) return searchPortDirectory(query, 12).map(portChoiceToResult);
    return builtinResults(query, 8);
  }, [query, worldReady]);

  const results = useMemo(() => {
    if (remote && remoteQuery === query.trim()) return remote;
    return local;
  }, [local, remote, remoteQuery, query]);

  // 여기까지 없던 지명만 서버 지오코딩으로 보완한다 (350ms 디바운스, 전 세계 목록이 올 때까지는 쉰다)
  useEffect(() => {
    const q = query.trim();
    if (!focused || !worldReady || q.length < 2 || local.length >= 3) return;
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      fetch(`/api/port-search?q=${encodeURIComponent(q)}&limit=8`, { signal: ctrl.signal })
        .then((r) => (r.ok ? (r.json() as Promise<{ results?: PortSearchResult[]; geocoded?: boolean }>) : { results: [] }))
        .then((d) => {
          setRemote(Array.isArray(d.results) ? d.results : []);
          setRemoteQuery(q);
          setAttribution(Boolean((d as { geocoded?: boolean }).geocoded));
        })
        .catch(() => {
          if (!ctrl.signal.aborted) {
            setRemote([]);
            setRemoteQuery(q);
          }
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setLoading(false);
        });
    }, 350);
    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [focused, worldReady, local.length, query]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  const pick = (r: PortSearchResult) => {
    if (!r.routeable) return;
    onSelect(toRoutePort(r));
    setQuery("");
    setFocused(false);
  };

  const clear = () => {
    onSelect(null);
    setQuery("");
    setRemote(null);
    setRemoteQuery("");
  };

  const shown = value ? labelOf(value, en) : "";

  return (
    <div
      ref={boxRef}
      className="relative min-w-0 flex-1"
      onBlur={(e) => {
        if (!boxRef.current?.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
    >
      <label className="sr-only" htmlFor={`${listId}-input`}>
        {label}
      </label>
      <div className="relative">
        <input
          id={`${listId}-input`}
          role="combobox"
          aria-expanded={focused}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={focused && results[active] ? `${listId}-${active}` : undefined}
          className={`${FIELD} pr-7`}
          placeholder={placeholder}
          value={focused ? query : shown}
          onFocus={() => {
            setFocused(true);
            setQuery("");
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (value) onSelect(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setFocused(true);
              setActive((i) => Math.min(results.length - 1, i + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((i) => Math.max(0, i - 1));
            } else if (e.key === "Enter") {
              const r = results[active];
              if (r) {
                e.preventDefault();
                pick(r);
              }
            } else if (e.key === "Escape") {
              setFocused(false);
            }
          }}
        />
        {value ? (
          <button
            type="button"
            onClick={clear}
            aria-label={en ? "Clear" : "지우기"}
            className="absolute right-1 top-1/2 -translate-y-1/2 rounded px-1 text-micro text-cv-text2 hover:bg-cv-focus/15"
          >
            ×
          </button>
        ) : null}
      </div>
      {focused ? (
        <ul id={listId} role="listbox" aria-label={label} className={LIST}>
          {results.length === 0 && !loading ? (
            <li className="px-2 py-1.5 text-micro text-cv-text3">
              {en ? "No match. Try another spelling." : "찾지 못했습니다. 다른 이름으로 입력해 보세요."}
            </li>
          ) : null}
          {results.map((r, i) => {
            const name = en ? r.en : r.ko;
            const country = en ? r.countryEn : r.countryKo;
            return (
              <li key={r.id}>
                <button
                  type="button"
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  disabled={!r.routeable}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(r)}
                  className={`flex w-full items-baseline justify-between gap-2 px-2 py-1.5 text-left text-micro ${
                    i === active ? "bg-cv-focus/20" : "hover:bg-cv-focus/10"
                  } ${r.routeable ? "text-cv-text" : "text-cv-text3"}`}
                >
                  <span className="min-w-0 truncate">
                    {name}
                    {r.source === "geocode" ? (
                      <span className="ml-1 rounded-sm border border-cv-line/70 px-1 text-micro text-cv-text3">
                        {en ? "search" : "검색"}
                      </span>
                    ) : null}
                  </span>
                  <span className="shrink-0 text-micro text-cv-text3">
                    {!r.routeable ? (en ? "inland" : "내륙") : country}
                  </span>
                </button>
              </li>
            );
          })}
          {loading ? (
            <li className="px-2 py-1.5 text-micro text-cv-text3">{en ? "Searching…" : "찾는 중…"}</li>
          ) : null}
          {attribution ? (
            <li className="border-t border-cv-line/70 px-2 py-1 text-micro text-cv-text3">
              {en ? "Place search © OpenStreetMap contributors" : "지명 검색 © OpenStreetMap contributors"}
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}
