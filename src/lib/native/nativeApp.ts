/**
 * 스토어 앱(Capacitor) 안에서 열렸는지 판별한다.
 *
 * 앱은 운영 웹을 그대로 띄우고, Capacitor가 페이지가 뜨기 전에 window.Capacitor 다리를 심는다.
 * 그래서 웹 코드 한 벌이 브라우저와 앱 양쪽에서 돈다. 앱에서만 다르게 할 일은 이 함수로 가른다.
 */
import { Capacitor } from "@capacitor/core";

export type NativePlatform = "android" | "ios";

export function nativePlatform(): NativePlatform | null {
  if (typeof window === "undefined") return null;
  try {
    if (!Capacitor.isNativePlatform()) return null;
    const platform = Capacitor.getPlatform();
    return platform === "android" || platform === "ios" ? platform : null;
  } catch {
    return null;
  }
}

export function isNativeApp(): boolean {
  return nativePlatform() !== null;
}
