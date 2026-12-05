# EP Music (music.eunupark.com)

FL Studio를 단순화한 웹 작곡 앱. 정적 단일 HTML + 클래식 스크립트(`js/core.js → audio.js → playlist.js → piano.js → main.js`, 전역 공유).

- 로그인: SSO(`auth.eunupark.com`) → Firestore `music_users/{uid}/projects/{id}` = `{ name, bpm, duration, updated, data }`. `data` 는 `{ channels, patterns, tracks, clips }` JSON 문자열. `*.eunupark.com` 이 아니면 localStorage(`epmusic-projects`).
- 시간 단위는 스텝(16분음표). 패턴 = 채널별 노트 `{ t, len, key, vel }`, 플레이리스트 클립 = `{ track, pattern, start, len }`.
- 플러그인: 채널 목록 아래 `+` → EP Music 공식 플러그인 목록(`js/plugins.js` 의 `PLUGINS`: Piano, Synth). 목록에 있는 것만 넣을 수 있다. 채널 `{plugin:{id, params}}`, 소리는 Web Audio 합성(파일 없음), 채널 더블클릭 대화상자에서 노브 조절. 프리셋의 멜로디 채널은 Piano.
- 샘플: 내장 드럼 소리는 없다. 상단 폴더 버튼으로 파일 패널(`js/files.js`)을 열어 PC 폴더(File System Access, 핸들은 IndexedDB `epmusic/handles`)나 Library(이 브라우저에 저장된 샘플)에서 파일을 채널 목록에 끌어 놓는다. 빈 곳에 놓으면 새 채널, 채널 위에 놓으면 그 채널 소리 교체, 타일 더블클릭도 새 채널. 샘플 파일은 브라우저 IndexedDB(`epmusic/samples`)에만 있고 서버에 올리지 않는다(다른 기기에서는 그 채널이 무음). 키 60(C4)이 파일 원래 음높이.
- 재생: Web Audio 미리 예약 스케줄러(25ms마다 120ms 앞까지). SONG = 플레이리스트, PAT = 선택한 패턴 반복.
- 내보내기: 같은 스케줄을 `OfflineAudioContext` 로 렌더링해 16-bit WAV.
- 아직 없음(2단계): 믹서·Reverb/EQ, EQ 곡선, 녹음, PC 폴더 브라우저, `.EPMS` 업로드/내보내기.
- 디버그: `window.__epm`.
