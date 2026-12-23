---
paths:
  - "apps/studio/music/**"
---

# studio/music (`apps/studio/music`, studio.eunupark.com/music/)

- 정적 단일 HTML 작곡 앱(FL Studio 단순화), SSO + Firestore `music_users/{uid}/projects`(채널·패턴·플레이리스트 JSON).
- 채널은 공식 플러그인(`js/plugins.js`: Piano·E. Piano·Organ·Synth·Strings·Choir·Guitar·Bass Guitar·Brass, Web Audio 합성, 채널 목록 `+`, 더블클릭하면 `js/plugwin.js` 플러그인 창).
- 믹서 탭(`js/mixer.js`: 밝은 스트립, EQ·리버브 보내기·팬·M/S·페이더·미터, 스트립·Master 마다 FX 슬롯 10칸 `js/fx.js`(EQ 는 점 편집·Compressor·Reverb·Delay·Distortion·Chorus·Filter·Limiter, 흰 이펙트 창), WAV 에도 반영), 마이크 녹음(`js/record.js`, 새 채널·패턴·클립), PlayTable 범위 선택·복붙(Alt 로 트랙 높이)·오디오 파일 클립, 컴퓨터 키보드 연주·스케일 연주·스냅(피아노롤 C1~C8), 채널 Delete·끌어 순서·우클릭 메뉴(`js/tools.js`), 맨 오른쪽 위 작은 회색 Tutorial 안내(`js/tutorial.js`), 멜로디 파일 `.epmn` 복사·다운로드·끌어 불러오기, 피아노롤 드래그 선택·Ctrl+A/C/X/V/D·화살표, 프로 기능(메트로놈·카운트인, 루프 구간 `P.loop`, 스윙 `P.swing`, 트랙 헤더 M/S, 클립 자르기 Ctrl+E·`off`, 피아노롤 Snap·Chord 도장·Tools(Quantize Q·Legato·Humanize…)·벨로시티 레인 `js/notetools.js`, Download 메뉴 WAV·Stems .zip·MIDI, `.mid` 불러오기·MIDI 키보드 `js/midi.js`, Master 피크 dB, `?` 단축키 창), Ctrl+휠 확대 또는 파일 패널(PC 폴더, File System Access)에서 끌어 놓은 샘플(브라우저 IndexedDB), WAV 내보내기
