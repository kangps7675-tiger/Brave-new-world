-- 확인 직후 1회 발송 기록 — 확인 링크를 두 번 눌러도 같은 메일이 두 번 가지 않게 하는 잠금이다.
-- welcome_sent_at: 처음 구독을 확인한 직후 보낸 아침 브리핑 1통의 시각(이미 구독 중이던 사람은 비어 있다).
-- deep_welcome_at: 심층 보고서 신청이 확인된 직후 고른 분야를 1통씩 보낸 시각.
-- 두 칸이 NULL이 아니면 그 종류의 확인 직후 발송은 이미 끝난 것으로 보고 다시 보내지 않는다.
ALTER TABLE email_subscribers ADD COLUMN welcome_sent_at TEXT;
ALTER TABLE email_subscribers ADD COLUMN deep_welcome_at TEXT;
