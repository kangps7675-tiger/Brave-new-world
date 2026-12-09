-- 심층 보고서 메일 신청 — 매일 아침 브리핑과 별개로 추가 신청한 구독자.
-- deep_report_pending: 신청했지만 확인 링크를 아직 누르지 않음(확인 전에는 보내지 않는다).
-- deep_report: 확인 링크를 눌러 신청이 끝남.
-- deep_categories: 받기로 한 분야(쉼표로 이은 id). 요일마다 분야가 하나씩 정해져 있어 고른 분야의 요일에만 한 통이 간다.
-- deep_unsub_token: 심층 보고서 메일 맨 아래 해지 링크용 열쇠. 일간 브리핑의 unsub_token과 따로라서,
--   한쪽을 해지해도 다른 쪽은 그대로 간다.
-- 심층 보고서 발송은 아직 시작 전이다. 이 칸들은 신청을 받아 두는 데만 쓴다.
ALTER TABLE email_subscribers ADD COLUMN deep_report INTEGER NOT NULL DEFAULT 0;
ALTER TABLE email_subscribers ADD COLUMN deep_report_pending INTEGER NOT NULL DEFAULT 0;
ALTER TABLE email_subscribers ADD COLUMN deep_report_at TEXT;
ALTER TABLE email_subscribers ADD COLUMN deep_categories TEXT NOT NULL DEFAULT '';
ALTER TABLE email_subscribers ADD COLUMN deep_unsub_token TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_email_sub_deep_unsub ON email_subscribers (deep_unsub_token);
