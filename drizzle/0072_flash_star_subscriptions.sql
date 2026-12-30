-- 속보 별표 구독 (flash_star_subscriptions)
--
-- 유저가 별표를 단 속보의 판정이 유력·확인으로 올라가면 창을 닫아 둔 유저에게 웹 푸시를 한 통 보낸다.
-- 쓰기: POST /api/flash-stars (별표 켜기), DELETE (별표 끄기)
-- 판정: 5분 크론이 /api/news-stream 사본에서 별표 단 속보의 판정을 읽는다.
--
-- 설계 원칙
--  1) 기준 판정(baseline_rank)은 서버가 처음 본 판정이다. 화면이 센서 근거로 올린 판정과 서버가 읽는
--     매체 판정은 다를 수 있어서, 화면 값을 들고 오지 않고 서버 값끼리만 비교한다.
--  2) 올라간 것만 알린다. 같은 판정은 한 번만(notified_rank), 내려간 것은 알리지 않는다.
--  3) 확인까지 오르면 구독을 끈다. 72시간이 지나면 만료한다(expires_at).
--  4) 푸시 키는 push_subscriptions에서 읽는다. 여기에는 endpoint만 둔다.
CREATE TABLE IF NOT EXISTS flash_star_subscriptions (
  id TEXT PRIMARY KEY NOT NULL,
  client_key TEXT NOT NULL,
  news_id TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT,
  push_endpoint TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT 'ko',
  baseline_rank INTEGER,                    -- 서버가 처음 읽은 판정 순위 (0 자료 없음 · 1 단독 · 2 유력 · 3 확인). 아직 못 읽었으면 NULL
  notified_rank INTEGER NOT NULL DEFAULT -1,
  enabled INTEGER NOT NULL DEFAULT 1,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS flash_star_subscriptions_client_news
  ON flash_star_subscriptions (client_key, news_id);
CREATE INDEX IF NOT EXISTS flash_star_subscriptions_due
  ON flash_star_subscriptions (enabled, expires_at);
