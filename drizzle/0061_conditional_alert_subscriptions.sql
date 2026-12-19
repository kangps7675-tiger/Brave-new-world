-- 창 닫아도 울리는 교차 조건 경보 구독 (PR #967 규칙을 서버 크론이 대신 판정).
--
-- 규칙 하나 × 채널 하나(push | email) = 한 행. 브라우저의 localStorage 규칙(vg_conditional_rules_v1)이
-- 원본이고, 여기에는 「창을 닫아도 받겠다」고 연결한 규칙만 올라온다.
--   client_key        = 브라우저가 만든 무작위 식별자(로그인 없음)
--   rule_json         = ConditionalRule JSON(조건·임계값·라벨·cooldownMs)
--   push_endpoint     = push_subscriptions.endpoint (키는 push_subscriptions에 그대로 둔다)
--   email             = channel='email' 일 때만
--   unsubscribe_token = 메일 원클릭 해지 링크의 열쇠(64자리 hex)
--   cooldown_until    = 다음에 다시 울려도 되는 시각(UTC ISO). 발송 뒤 6시간으로 갱신한다
CREATE TABLE IF NOT EXISTS conditional_alert_subscriptions (
  id TEXT PRIMARY KEY NOT NULL,
  client_key TEXT NOT NULL,
  rule_id TEXT NOT NULL,
  rule_json TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('push', 'email')),
  push_endpoint TEXT,
  email TEXT,
  lang TEXT NOT NULL DEFAULT 'ko',
  unsubscribe_token TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  last_triggered_at TEXT,
  cooldown_until TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cond_alert_subs_unique
  ON conditional_alert_subscriptions (client_key, rule_id, channel);

CREATE INDEX IF NOT EXISTS idx_cond_alert_subs_active
  ON conditional_alert_subscriptions (enabled, cooldown_until);

CREATE INDEX IF NOT EXISTS idx_cond_alert_subs_token
  ON conditional_alert_subscriptions (unsubscribe_token);

CREATE INDEX IF NOT EXISTS idx_cond_alert_subs_endpoint
  ON conditional_alert_subscriptions (push_endpoint);

CREATE INDEX IF NOT EXISTS idx_cond_alert_subs_email
  ON conditional_alert_subscriptions (email);
