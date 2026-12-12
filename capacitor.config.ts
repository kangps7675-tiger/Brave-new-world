/// <reference types="@capacitor-firebase/messaging" />
/// <reference types="@capacitor/splash-screen" />

import type { CapacitorConfig } from "@capacitor/cli";

/**
 * 구글 플레이·앱스토어용 네이티브 껍데기(Capacitor).
 *
 * 앱은 운영 웹(conflict-view.vercel.app)을 그대로 띄운다. 이 앱은 API 라우트 70여 개와
 * D1·R2를 서버에서 읽기 때문에 정적 파일로 묶을 수 없고, 웹에 배포하면 앱도 같이 바뀐다.
 * 앱에만 있는 것은 FCM 푸시, 스플래시, 시스템 바 색, 연결이 끊겼을 때 보여 줄 오프라인 화면이다.
 *
 * 개발 서버나 미리보기를 앱으로 보고 싶으면 CAP_SERVER_URL을 주고 `npm run cap:sync`를 다시 돌린다.
 *
 * appId는 스토어에 처음 올린 뒤에는 바꿀 수 없다. 서비스명이 바뀌어도 이 값은 그대로 둔다.
 */
const APP_URL = (process.env.CAP_SERVER_URL || "https://conflict-view.vercel.app").replace(/\/+$/, "");

const config: CapacitorConfig = {
  appId: "com.philsolution.conflictview",
  appName: "CONFLICT-VIEW",
  // 운영 웹을 띄우므로 번들에는 오프라인 화면만 들어간다.
  webDir: "native/www",
  backgroundColor: "#02040a",
  // 서버 로그·분석에서 앱 방문을 웹 방문과 나눠 보려고 붙인다.
  appendUserAgent: "ConflictViewApp/1",
  server: {
    url: APP_URL,
    androidScheme: "https",
    errorPath: "offline.html",
  },
  android: {
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
  },
  ios: {
    // 웹이 safe-area를 직접 계산한다(viewport-fit=cover). 네이티브가 여백을 또 넣지 않게 한다.
    contentInset: "never",
  },
  plugins: {
    // Capacitor 8에 들어 있는 시스템 바 처리. 웹이 viewport-fit=cover로 safe-area를 직접 잡는다.
    SystemBars: {
      insetsHandling: "native",
      initialViewportFitValueHint: "cover",
      style: "DARK",
    },
    SplashScreen: {
      // 웹 첫 화면이 그려진 뒤 NativeAppBoot가 닫는다. 그래도 안 닫히면 6초 뒤에 닫힌다.
      launchAutoHide: true,
      launchShowDuration: 6000,
      launchFadeOutDuration: 250,
      backgroundColor: "#02040a",
      showSpinner: false,
      androidScaleType: "CENTER_CROP",
      splashFullScreen: false,
      splashImmersive: false,
    },
    FirebaseMessaging: {
      presentationOptions: ["alert", "badge", "sound"],
    },
  },
  experimental: {
    ios: {
      spm: {
        packageOptions: {
          // firebase-ios-sdk 패키지 이름 충돌을 피한다(플러그인 README 안내).
          "@capacitor-firebase/messaging": { symlink: true },
        },
      },
    },
  },
};

export default config;
