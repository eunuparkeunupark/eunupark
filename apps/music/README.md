# EP Music (music.eunupark.com)

FL Studio를 단순화한 웹 작곡 앱. 정적 단일 HTML + 클래식 스크립트(`js/core.js → audio.js → playlist.js → piano.js → main.js`, 전역 공유).

- 로그인: SSO(`auth.eunupark.com`) → Firestore `music_users/{uid}/projects/{id}` = `{ name, bpm, duration, updated, data }`. `data` 는 `{ channels, patterns, tracks, clips }` JSON 문자열. `*.eunupark.com` 이 아니면 localStorage(`epmusic-projects`).
- 시간 단위는 스텝(16분음표). 패턴 = 채널별 노트 `{ t, len, key, vel }`, 플레이리스트 클립 = `{ track, pattern, start, len }`.
- 소리: 채널마다 내장 합성음(`SYN` in `audio.js`: kick, snare, clap, hat, openhat, 808, keys, pluck, pad) 또는 사용자가 올린 샘플. 샘플 파일은 브라우저 IndexedDB(`epmusic/samples`)에만 있고 서버에 올리지 않는다(다른 기기에서는 내장음으로 대신 재생). 키 60(C4)이 파일 원래 음높이.
- 재생: Web Audio 미리 예약 스케줄러(25ms마다 120ms 앞까지). SONG = 플레이리스트, PAT = 선택한 패턴 반복.
- 내보내기: 같은 스케줄을 `OfflineAudioContext` 로 렌더링해 16-bit WAV.
- 아직 없음(2단계): 믹서·Reverb/EQ, EQ 곡선, 녹음, PC 폴더 브라우저, `.EPMS` 업로드/내보내기.
- 디버그: `window.__epm`.
