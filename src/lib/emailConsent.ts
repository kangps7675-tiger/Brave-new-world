/**
 * 이메일 구독 동의 문구 — 수집 항목·목적·보관·해지·거부 결과를 한 번에 보여 준다.
 * 화면(구독 칸)과 확인 메일이 같은 문구를 쓰도록 여기서만 관리한다.
 * ※ 법적 검토를 거친 문구가 아니다. 서비스 개시 전에 개인정보 처리방침과 함께 검토할 것.
 */
export const EMAIL_CONSENT = {
  ko: {
    label: "이메일 수집·이용에 동의합니다 (필수)",
    items: [
      "수집 항목: 이메일 주소, 브리핑 판(언어), 접속 국가(두 글자 코드), 동의 시각",
      "이용 목적: 매일 아침 한 번, CrossCheckGlobe 브리핑(예측시장 24시간 급변, 선행 물리·매크로 신호, 1차 공식 원문, 전선별 새 소식 — 한국어 판은 한국 시사점 포함) 메일 발송",
      "보관 기간: 구독을 해지할 때까지. 해지 후에는 다시 구독하지 않는 한 발송하지 않으며, 주소는 중복 방지를 위해 해지 상태로 남을 수 있습니다",
      "동의를 거부할 수 있으며, 거부하면 메일을 받을 수 없습니다. 모든 메일 하단의 링크로 언제든 해지할 수 있습니다",
    ],
    required: "동의에 체크해 주세요.",
  },
  en: {
    label: "I agree to the collection and use of my email (required)",
    items: [
      "Collected: email address, edition language, connection country (two-letter code), time of consent",
      "Purpose: one email each morning — the CrossCheckGlobe daily briefing (24h prediction-market movers, leading physical & macro signals, first-party official dispatches and front-by-front news; the Korean edition adds what it means for Korea)",
      "Retention: until you unsubscribe. After that nothing is sent unless you subscribe again; the address may remain marked as unsubscribed to prevent duplicates",
      "You may decline; without consent you cannot receive the email. Every email has an unsubscribe link",
    ],
    required: "Please tick the consent box.",
  },
} as const;

/**
 * 심층 보고서 메일 신청 동의 문구. 일간 브리핑 동의(EMAIL_CONSENT)에 더해 따로 받는다.
 * 보내는 시점은 두 가지다 — 확인 링크를 누른 직후 고른 분야를 1회씩, 그 뒤로는 분야별로 정해진 요일.
 * ※ 법적 검토를 거친 문구가 아니다. 서비스 개시 전에 개인정보 처리방침과 함께 검토할 것.
 */
export const EMAIL_CONSENT_DEEP = {
  ko: {
    label: "심층 보고서 메일도 함께 받겠습니다 (선택)",
    items: [
      "이용 목적: 분야별 심층 보고서(줄글로 풀고 근거를 인용·주석으로 단 보고서) 발송. 분야는 7개이고 요일마다 한 분야씩이라, 고른 분야의 요일에 한 통이 갑니다(하나만 고르면 주 1통, 7개를 다 고르면 매일). 확인 링크를 누른 직후에는 고른 분야를 1회씩 바로 보내 드리고, 그 뒤로는 이 요일 일정을 따릅니다. 분야는 메일의 링크에서 언제든 바꿀 수 있습니다",
      "Pro 요금은 첫 2개월 $29/월, 이후 $49/월로 준비 중이고 결제는 아직 열리지 않았습니다. 유료로 바뀌어도 동의 없이 결제되지 않습니다",
      "일간 브리핑과 심층 보고서는 따로 해지됩니다. 각 메일 맨 아래 「수신 해지」는 그 메일만 멈춥니다",
    ],
  },
  en: {
    label: "Also send me the in-depth reports (optional)",
    items: [
      "Purpose: in-depth reports written as prose with sources quoted and footnoted. There are 7 topics, one per weekday, and you get one report on the weekday of each topic you pick (one topic = weekly, all seven = daily). Right after you press the confirmation link, every topic you picked is sent once; after that the weekday schedule takes over. You can change topics any time from a link in the email",
      "Pro is being prepared at $29/mo for the first two months, then $49/mo; checkout is not open yet. Nothing is charged without your consent",
      "The daily briefing and the in-depth reports are unsubscribed separately: “Unsubscribe” at the bottom of each email stops only that email",
    ],
  },
} as const;
