-- 이메일 구독자의 접속 국가 — 구독 신청 때 요청 헤더(CF-IPCountry / x-vercel-ip-country)로 감지해 저장한다.
-- ISO 3166-1 alpha-2 대문자 두 글자. 모르면 빈 문자열(기존 행도 빈 문자열로 남아 지금처럼 한국어 판을 받는다).
-- 브리핑 판(kr | global-en)은 이 값과 lang으로 정해진다 — 언어를 고른 구독자는 언어가 먼저다(resolveBriefEdition).
ALTER TABLE email_subscribers ADD COLUMN country TEXT NOT NULL DEFAULT '';
