-- 심층 보고서 메일 신청 — 매일 아침 브리핑과 별개로 추가 신청한 구독자.
-- deep_report_pending: 신청했지만 확인 링크를 아직 누르지 않음(확인 전에는 보내지 않는다).
-- deep_report: 확인 링크를 눌러 신청이 끝남. 해지하면 둘 다 0으로 돌아간다.
-- 심층 보고서 발송은 아직 시작 전이다. 이 칸은 신청을 받아 두는 데만 쓴다.
ALTER TABLE email_subscribers ADD COLUMN deep_report INTEGER NOT NULL DEFAULT 0;
ALTER TABLE email_subscribers ADD COLUMN deep_report_pending INTEGER NOT NULL DEFAULT 0;
ALTER TABLE email_subscribers ADD COLUMN deep_report_at TEXT;
