-- 요일별 정기 심층 보고서 발송 — 크론(한국시간 07:30)이 하루 한 번, 그날 요일의 분야 하나를 보낸다.
--
-- deep_report_runs: 하루 한 번 잠금. (날짜, 분야) 하나에 한 줄.
--   started_at 만 있고 finished_at 이 없으면 그 실행은 끊긴 것이라 10분 크론이 이어서 한다.
--   보낼 사람이 없던 날도 한 줄 남긴다(같은 날 다시 돌지 않게).
--
-- deep_report_sends: 누구에게 나갔는가. (날짜, 분야, 구독자 해시) 하나에 한 줄.
--   **보낸 뒤에만** 쓴다 — 실패한 통은 남기지 않아 다음 재시도가 다시 보낼 수 있다.
--   Resend 의 Idempotency-Key(`deep-weekly-{날짜}-{분야}-{구독자 해시}`)와 같은 값을 idempotency_key 에 남긴다.
--   주소 원문 대신 SHA-256 앞 16바이트를 쓴다(장부가 곧 주소 목록이 되지 않게).

CREATE TABLE IF NOT EXISTS deep_report_runs (
  date_key TEXT NOT NULL,              -- 한국시간 YYYY-MM-DD
  category TEXT NOT NULL,              -- 그날 요일의 분야(deepReportCategories id)
  started_at TEXT NOT NULL,
  finished_at TEXT,
  recipient_count INTEGER NOT NULL DEFAULT 0,
  sent INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0,
  news_count INTEGER NOT NULL DEFAULT 0, -- 첫 통에 실린 소식 수
  doc_count INTEGER NOT NULL DEFAULT 0,  -- 첫 통에 실린 공식 문서 수
  error TEXT,
  PRIMARY KEY (date_key, category)
);

CREATE INDEX IF NOT EXISTS idx_deep_report_runs_started
  ON deep_report_runs (started_at);

CREATE TABLE IF NOT EXISTS deep_report_sends (
  date_key TEXT NOT NULL,
  category TEXT NOT NULL,
  email_key TEXT NOT NULL,             -- 구독자 주소의 SHA-256 앞 32자(hex)
  sent_at TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT '',
  idempotency_key TEXT NOT NULL DEFAULT '',
  news_count INTEGER NOT NULL DEFAULT 0,
  doc_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (date_key, category, email_key)
);

CREATE INDEX IF NOT EXISTS idx_deep_report_sends_at
  ON deep_report_sends (sent_at);
