-- 0068: 베타 얼리버드 예약 표 — 모닝 브리핑·심층 보고서 구독자와 구분한다.
-- tier: 'earlybird' 는 얼리버드 예약자. 일반 구독자와 기존 행은 빈 문자열이다.
-- earlybird_reserved_at: 처음 예약을 받은 시각(ISO UTC). 다시 신청해도 덮어쓰지 않고, 운영자 알림은 이 값이 비어 있을 때 한 번만 보낸다.
ALTER TABLE email_subscribers ADD COLUMN tier TEXT NOT NULL DEFAULT '';
ALTER TABLE email_subscribers ADD COLUMN earlybird_reserved_at TEXT;
