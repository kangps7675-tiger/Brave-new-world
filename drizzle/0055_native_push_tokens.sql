-- 앱(안드로이드·iOS) 푸시 토큰. 웹 푸시(push_subscriptions)와 따로 둔다.
--
-- token: Firebase Cloud Messaging 등록 토큰. 앱을 지우거나 토큰이 바뀌면 FCM이 거절하고, 그때 지운다.
-- platform: android | ios
-- lang: ko | en. 비어 있으면 한국어로 보낸다.

CREATE TABLE IF NOT EXISTS native_push_tokens (
  token TEXT PRIMARY KEY NOT NULL,
  platform TEXT NOT NULL,
  lang TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_native_push_tokens_updated
  ON native_push_tokens (updated_at);
