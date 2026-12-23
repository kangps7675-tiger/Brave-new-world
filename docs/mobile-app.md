# 스토어 앱 (안드로이드 · iOS)

CrossCheckGlobe 앱은 Capacitor 8로 만든 껍데기다. 앱을 열면 운영 웹(`https://www.crosscheckglobe.com`)을 그대로 띄우고, 푸시 알림·스플래시·뒤로 가기·시스템 바처럼 웹이 못 하는 부분만 네이티브가 맡는다.

## 왜 웹을 묶어 넣지 않고 주소를 여는가

이 앱은 API 경로가 70개가 넘고, D1·R2를 서버에서 읽는다. 정적 파일로 내보낼 수 없으니 앱 안에 묶어 넣으면 화면만 있고 데이터가 안 나온다. 주소를 여는 방식이면 웹을 배포하는 순간 앱도 같이 바뀌고, 스토어 심사를 다시 받을 일은 네이티브 쪽을 고칠 때만 생긴다.

대신 인터넷이 끊기면 앱에 넣어 둔 `native/www/offline.html`이 뜬다. 연결이 돌아오면 저절로 다시 불러온다.

애플은 웹사이트를 감싸기만 한 앱을 거절한다(심사 지침 4.2). 그래서 앱 전용으로 다음을 붙였다.

- FCM 푸시 알림: 웹 푸시와 같은 때, 같은 문구로 앱에도 간다. 알림을 누르면 그 화면이 열린다.
- 앱 안에서는 웹의 "홈 화면에 추가" 안내를 띄우지 않고, 알림 허용 안내는 네이티브 권한 창으로 묻는다.
- 안드로이드 뒤로 가기, 다크 시스템 바, 스플래시, 적응형 아이콘, 알림 아이콘.

## 파일 위치

| 위치 | 내용 |
|------|------|
| `capacitor.config.ts` | 앱 id(`com.philsolution.conflictview`), 여는 주소, 플러그인 설정 |
| `native/www/` | 오프라인 화면. 앱에 묶여 들어가는 웹 파일은 이것뿐이다 |
| `android/` | 안드로이드 스튜디오 프로젝트 |
| `ios/` | Xcode 프로젝트(Swift Package Manager) |
| `src/lib/native/`, `src/components/NativeAppBoot.tsx` | 앱 안에서만 도는 웹 코드 |
| `src/app/api/push/native/route.ts` | 앱 FCM 토큰 저장 |
| `workers/cron-ingest/src/fcm.ts` | 워커의 FCM 발송 |
| `drizzle/0055_native_push_tokens.sql` | 토큰 테이블 |
| `scripts/generate-brand-assets.py` | 웹·스토어 아이콘·스플래시·파비콘 생성(`npm run icons:native` = `npm run brand:assets`, Pillow) |

앱 id는 첫 업로드 뒤에는 바꿀 수 없다. 바꾸려면 첫 업로드 전에 `capacitor.config.ts`, `android/app/build.gradle`의 `applicationId`와 `namespace`, Xcode의 Bundle Identifier를 같이 고친다.

## 처음 한 번 하는 설정

### Firebase (푸시)

1. Firebase 콘솔에서 프로젝트를 만들고 안드로이드 앱(`com.philsolution.conflictview`)과 iOS 앱(같은 번들 id)을 등록한다.
2. `google-services.json`을 `android/app/`에, `GoogleService-Info.plist`를 `ios/App/App/`에 넣는다. 두 파일은 저장소에 올리지 않는다(.gitignore). 없으면 앱은 푸시 없이 빌드된다.
3. Apple Developer에서 APNs 인증 키(.p8)를 만들어 Firebase 프로젝트 설정 > 클라우드 메시징에 올린다. iOS 알림은 이 키로 FCM이 대신 보낸다.
4. Firebase 프로젝트 설정 > 서비스 계정에서 새 비공개 키(JSON)를 받아 워커 시크릿으로 넣는다.

   ```bash
   npx wrangler secret put FCM_SERVICE_ACCOUNT_JSON -c wrangler.ingest.toml
   ```

   이 값이 없으면 워커는 웹 푸시만 보낸다.

### 안드로이드 서명

업로드 키를 만들고 `android/keystore.properties`에 경로와 비밀번호를 적는다. 형식은 `android/keystore.properties.example`에 있다. 키 파일과 `keystore.properties`는 저장소에 올리지 않는다. 키를 잃어버리면 Play Console에서 업로드 키 재설정을 요청해야 하니 따로 보관한다.

```bash
keytool -genkey -v -keystore conflict-view-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
```

### iOS 서명

Xcode에서 `ios/App/App.xcodeproj`를 열고 App 타깃의 Signing & Capabilities에서 팀을 고른다. Push Notifications와 Background Modes(Remote notifications)는 이미 켜져 있다. 배포 빌드에서는 `App.entitlements`의 `aps-environment`를 Xcode가 production으로 바꿔 서명한다.

## 빌드

```bash
npm ci
npx cap sync            # android·ios 둘 다. 플러그인과 오프라인 화면을 복사한다
npm run cap:open:android
npm run cap:open:ios    # macOS와 최신 Xcode가 있어야 한다
```

- 안드로이드: 안드로이드 스튜디오에서 Build > Generate Signed App Bundle, 또는 `cd android && ./gradlew bundleRelease`. 결과는 `android/app/build/outputs/bundle/release/app-release.aab`.
- iOS: Xcode에서 Product > Archive → Distribute App → App Store Connect.

출시할 때마다 버전을 올린다. 안드로이드는 `android/app/build.gradle`의 `versionCode`(정수, 매번 +1)와 `versionName`, iOS는 Xcode의 Version과 Build.

다른 주소로 시험하려면 `CAP_SERVER_URL=https://미리보기주소 npx cap sync`처럼 덮어쓴다. 스토어에 올리는 빌드는 기본값(운영 주소)으로 만든다.

## CI

`.github/workflows/mobile.yml`이 `android/`, `ios/`, `native/`, `capacitor.config.ts`, 패키지 파일이 바뀐 PR에서 안드로이드 디버그 빌드와 iOS 시뮬레이터 빌드를 돌린다. 서명과 업로드는 하지 않는다.

## 스토어 제출 전에 확인할 것

- Google Play: 개인 개발자 계정은 정식 출시 전에 테스터 12명 이상이 14일 동안 비공개 테스트를 해야 한다.
- 개인정보처리방침 URL이 있어야 한다. 앱이 모으는 것은 푸시 토큰과 언어 설정, 익명 이용 이벤트다. Play의 데이터 보안 양식과 App Store의 개인정보 라벨도 이 기준으로 적는다.
- 스크린샷: 안드로이드 휴대폰, iPhone 6.9인치. iOS 타깃은 iPhone 전용이라 iPad 스크린샷은 필요 없다.
- 데이터 라이선스: 스토어 배포는 공개 배포다. Yahoo 시세, Databento 선물, ADSBexchange 표시처럼 웹에서도 걸려 있는 약관 문제는 앱에서도 똑같이 걸린다. 출시 전에 정리하거나 해당 기능을 꺼 둔다. 자세한 내용은 [`commercial-licensing.md`](commercial-licensing.md).
