# EP Chill 을 Google Play 에 올리기

앱은 TWA(크롬이 chill.eunupark.com 을 주소창 없이 띄우는 방식)다. 웹을 배포하면 앱 내용도 바로 바뀌고, 앱 파일(AAB)은 이름·아이콘·패키지 설정이 바뀔 때만 다시 올린다.

## 순서
1. **Play Console 가입**(18세 이상, 25달러 한 번, 신분증 확인). 새 개인 계정은 비공개 테스트에서 **12명이 14일 연속** 참여해야 정식 출시를 신청할 수 있다.
2. **앱 파일 만들기**: 저장소 밖 폴더에 `twa-manifest.json` 을 복사하고 Node 22·JDK 17 이 있는 컴퓨터에서

   ```bash
   npx @bubblewrap/cli@1.28.1 update --skipVersionUpgrade
   ```

   ```bash
   npx @bubblewrap/cli@1.28.1 build
   ```

   첫 파일(1.0.0, versionCode 1)은 2027-01-01 에 만들었다. (eunupark.com 은 www. 로 넘어가서 구글이 연결을 못 읽는다. 다음 파일부터 `additionalTrustedOrigins` 의 www.eunupark.com 이 들어가면 앱 안 설정·약관 화면에서도 주소창이 안 보인다.) 다음에 올릴 때는 **같은 업로드 키**로 서명하고 `appVersionCode` 를 올린다. 빌드가 jcenter·Maven 429 로 멈추면 `build.gradle` 의 `jcenter()` 를 `maven { url 'https://maven-central.storage-download.googleapis.com/maven2/' }` + `mavenCentral()` 로 바꾼다. 업로드 키 SHA-256(공개 값): `D0:AC:5D:0D:48:AE:CF:93:6A:8E:84:99:08:9B:7F:8E:98:F3:44:0C:89:01:31:1D:68:CB:38:CB:90:97:33:56`

   `android.keystore`(업로드 키)와 비밀번호를 물어보면 새로 만들고 안전한 곳에 백업한다. **저장소가 공개라 키·비밀번호는 절대 커밋하지 않는다**(`.gitignore` 에도 있음).
3. Play Console 에서 앱을 만들고(패키지 `com.eunupark.chill`) 나온 `app-release-bundle.aab` 을 내부 테스트에 올린다.
4. **주소창 없애기**: Play Console 앱 무결성 → 앱 서명(왼쪽 메뉴 Protected with Play → Play Store protection → app signing)의 SHA-256 을 넣고 푸시한다(2027-01-01 에 넣음: 앱 서명 키가 여러 개라 "Copy all certificate fingerprints" 로 나온 셋 + 업로드 키). 이걸 하기 전에는 위에 주소창이 보인다.

   ```bash
   node scripts/assetlinks.mjs <앱 서명 키 지문> <업로드 키 지문>
   ```
5. 실제 안드로이드 폰에서 확인: 로그인, 카메라·마이크 권한, 통화 중 화면 끄기, 뒤로 가기, 비행기 모드, **통화하면서 다른 앱으로 나가기**(목소리가 이어지는지·작은 창), **앱을 끈 채 친구가 부르기**(알림이 오고 누르면 그 방으로).
6. 스토어 글·그림은 `store/` 에 있다. 아래 양식을 채우고 비공개 테스트(12명·14일) → 정식 출시 신청.

## Play Console 양식에 쓸 답
| 항목 | 답 |
|---|---|
| 개인정보처리방침 | https://eunupark.com/privacy |
| 계정·데이터 삭제 주소 | https://eunupark.com/delete-account |
| 아동 안전 기준 주소 | https://eunupark.com/child-safety |
| 앱 액세스 | 로그인 없이 손님으로 모든 기능 사용 가능 |
| 알림 | 친구가 방을 열거나 부를 때만. 사용자가 켠 기기에만 보냄(광고 알림 없음) |
| 광고 / 앱 내 구매 | 없음 / 없음 |
| 사용자 제작 콘텐츠 | 있음(영상 통화·채팅·사진·이름). 신고(멤버 목록 ⋯, 그 사람이 쓴 채팅이 함께 실림)·차단·방장 내보내기 있음 |
| 생성형 AI | 있음(게임 단어 채우기). 만든 내용마다 신고 버튼 있음 |
| 대상 연령 | 만 14세 이상이므로 13세 미만은 고르지 않는다 |

데이터 보안 양식은 `apps/home/privacy.html` 의 모으는 정보 표와 똑같이 적는다(다르면 거절 사유).
