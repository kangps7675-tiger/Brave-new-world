/**
 * 보내는 주소(EMAIL_FROM) 정리.
 *
 * - 주소만 들어 있으면 받는 사람 메일함에 서비스 이름이 보이도록 `CrossCheckGlobe <주소>`로 감싼다.
 * - Resend 시험용 주소(`@resend.dev`)는 Resend 계정 주인 메일로만 배달된다. 구독자에게는 가지 않으므로
 *   발송할 때 경고를 남긴다. 발송 자체는 막지 않는다(운영자 확인 메일까지 끊기면 더 모르게 된다).
 */

export const MAIL_FROM_NAME = "CrossCheckGlobe";

export type MailFrom = {
  /** Resend `from`에 그대로 넣을 값. 비어 있으면 null */
  from: string | null;
  /** 메일 주소 부분 (소문자) */
  address: string | null;
  /** Resend 시험용 발신 주소인지 */
  testSender: boolean;
};

const ANGLE = /<\s*([^<>\s]+@[^<>\s]+)\s*>\s*$/;
const BARE = /^[^\s<>@]+@[^\s<>@]+$/;

export function resolveMailFrom(raw: string | undefined | null): MailFrom {
  const value = raw?.trim() ?? "";
  if (!value) return { from: null, address: null, testSender: false };

  let address: string | null = null;
  let from = value;
  const angled = ANGLE.exec(value);
  if (angled) {
    address = angled[1]!.toLowerCase();
  } else if (BARE.test(value)) {
    address = value.toLowerCase();
    from = `${MAIL_FROM_NAME} <${value}>`;
  }

  const domain = address?.split("@")[1] ?? "";
  const testSender = domain === "resend.dev" || domain.endsWith(".resend.dev");
  return { from, address, testSender };
}

let warnedTestSender = false;

/** 시험용 주소 경고는 워커 인스턴스마다 한 번만 남긴다 */
export function warnIfTestSender(mailFrom: MailFrom): void {
  if (!mailFrom.testSender || warnedTestSender) return;
  warnedTestSender = true;
  console.warn(
    "[email] EMAIL_FROM이 Resend 시험용 주소(resend.dev)다. Resend 계정 주인 메일로만 배달되고 구독자에게는 가지 않는다. " +
      "crosscheckglobe.com을 Resend에서 인증한 뒤 EMAIL_FROM을 바꾼다(docs/email-sender-domain.md).",
  );
}

/** 테스트용 — 경고 한 번 상태를 되돌린다 */
export function resetMailFromWarningForTest(): void {
  warnedTestSender = false;
}
