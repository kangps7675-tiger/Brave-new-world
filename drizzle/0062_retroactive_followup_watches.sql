-- 원인 미상 선행신호 → 후속 속보 교차확인 재알림 대기열 (창을 닫아 둔 유저용 서버 웹 푸시).
--
-- 브라우저의 localStorage 대기열(vg_retroactive_followup_v1)이 원본이고, 그중 아직 안 울린
-- 신호(pending)만 여기에 올라온다. 5분 크론이 사이트의 기존 읽기 API(/api/news-stream)만 읽어
-- 같은 순수 판정 함수(retroFollowupMatch)로 후속 속보를 찾고, 맞으면 push_subscriptions 의 키로
-- 웹 푸시를 한 통 보낸다 — 추가 유료 API 호출은 없다.
--
--   client_key    = 브라우저가 만든 무작위 식별자(로그인 없음)
--   watch_id      = 선행 신호의 id (예: market:0x…:1734… / energy:… / firms:… / physical:ukmto:…)
--   watch_json    = RetroFollowupEntry JSON (판정에 필요한 별칭·좌표 반경·시장 질문 등)
--   push_endpoint = push_subscriptions.endpoint (키는 push_subscriptions에 그대로 둔다)
--   expires_at    = 신호가 뜬 뒤 12시간(UTC ISO). 지나면 보지 않는다
--   fired_at      = 발동한 시각(UTC ISO). 값이 있으면 다시 울리지 않는다
CREATE TABLE IF NOT EXISTS retroactive_followup_watches (
  id TEXT PRIMARY KEY NOT NULL,
  client_key TEXT NOT NULL,
  watch_id TEXT NOT NULL,
  watch_json TEXT NOT NULL,
  push_endpoint TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT 'ko',
  enabled INTEGER NOT NULL DEFAULT 1,
  fired_at TEXT,
  fired_news_json TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_retro_followup_unique
  ON retroactive_followup_watches (client_key, watch_id);

CREATE INDEX IF NOT EXISTS idx_retro_followup_due
  ON retroactive_followup_watches (enabled, fired_at, expires_at);

CREATE INDEX IF NOT EXISTS idx_retro_followup_endpoint
  ON retroactive_followup_watches (push_endpoint);
