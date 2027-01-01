# EP Music (music.eunupark.com)

FL Studio를 단순화한 웹 작곡 앱. 정적 단일 HTML + 클래식 스크립트(`js/core.js → audio.js → playlist.js → piano.js → main.js`, 전역 공유).

- 로그인: SSO(`auth.eunupark.com`) → Firestore `music_users/{uid}/projects/{id}` = `{ name, bpm, duration, updated, data }`. `data` 는 `{ channels, patterns, tracks, clips }` JSON 문자열. `*.eunupark.com` 이 아니면 localStorage(`epmusic-projects`).
- 시간 단위는 스텝(16분음표)이고 1/24 스텝까지 소수로 저장한다(`TICK`·`tk`, 셋잇단·1/32·스냅 없는 자리). 값을 `Math.round` 로 스텝에 맞추지 말고 `tk()`, 격자에는 `toGrid`·`gridDown` 을 쓸 것. 재생은 `fireStep` 이 한 스텝 안에서 시작하는 것을 모두 울린다. 패턴 = 채널별 노트 `{ t, len, key, vel }`, 플레이리스트 클립 = `{ track, pattern, start, len }`.
- 플러그인: 채널 목록 아래 `+` → EP Music 공식 플러그인 목록(`js/plugins.js` 의 `PLUGINS`, 순서는 `PLUGIN_ORDER`: Synth, Piano, E. Piano, Organ, Strings, Flute & Mallets, Choir, Guitar, Bass Guitar, Brass). 목록에 있는 것만 넣을 수 있다. 채널 `{plugin:{id, params, preset}}`. 새 엔진은 아래 "프리셋과 악기 엔진". 플러그인 채널을 더블클릭하면 플러그인 창(`js/plugwin.js`: 노브는 드래그·휠·화살표·더블클릭=기본값, Synth 는 파형·필터 응답·엔벌로프 그림, 아래 미니 건반·PC 키 A–K)이 열리고, 창 하나의 조작이 undo 한 번이다. 레이아웃은 플러그인의 `ui` 섹션 목록, 예전 Synth 값은 `migrate()` 가 새 키로 옮긴다. 새 노래 Preset 1·2 의 멜로디 채널은 Piano.
- **드럼**(`js/drums.js`): `+` › Drums. 종류(`DRUMS` = Kick·808·Snare·Clap·Hi Hat·Open Hat·Cymbal·Perc·FX)를 고르고 소리를 눌러 들어 본 뒤 Add(더블클릭 = 넣고 닫기), Random kit = 여섯 종류를 하나씩. 소리는 Cloud 의 공식 드럼 + 이 브라우저의 드럼 파일이고, **Cloud 탭 목록에는 드럼이 안 나온다**(대신 Drums 버튼, 관리자가 지우는 것도 드럼 목록의 휴지통). 채널은 샘플 채널 + `drum {cat, tune, att, len}`(`drumChan`), 두 번 누르면 악기 창과 같은 창(`openDrum`)에서 소리 바꾸기(‹ ›·목록·↑↓)·Tune·Fade in·Length·Keys(Melody = 노트 길이만큼). 이름이 드럼인 파일을 끌어 놓은 채널도 드럼 채널이 된다(`sampleChan`). 채널에는 이름·크기 키만 저장하고 소리는 쓸 때 받는다. 새 프로젝트의 Preset 1·2 는 첫 소리로 시작(`startDrums`). 별표는 `epmusic-ui` 의 `dfav`.
- 믹서: Piano/Each 옆 Mixer 탭(`js/mixer.js`). 채널마다 3밴드 EQ(Lo 200Hz 셸프·Mid 1kHz·Hi 5kHz 셸프)·Rev(공용 리버브 보내기)·Pan·Mute/Solo·페이더(`vol`)·레벨 미터, Master 는 볼륨·리버브 크기(빈 칸을 둬서 페이더·FX 줄이 채널 스트립과 같은 높이). 오디오 경로는 출력 노드마다 만든 그래프(`chanIn`)라 재생·미리듣기·WAV 내보내기가 같다. 값은 채널(`pan, rev, mute, solo, eq`)과 프로젝트 `master` 에 저장.
- FX 슬롯: 스트립마다(Master 포함) 페이더 아래 10칸. 마지막 이펙트 다음 칸의 `+` 로 추가(`js/fx.js`: EQ(4밴드, 곡선)·Compressor·Reverb·Delay(템포 동기, 핑퐁)·Distortion·Chorus·Filter·Limiter), 누르면 플러그인 창과 같은 창에서 노브 조절, LED 로 켜고 끄기, × 로 삭제, 위아래로 끌어 순서 변경. 채널 FX 는 스트립 EQ 앞, Master FX 는 모든 스트립·리버브 합 뒤. 저장은 채널 `fx` 와 `master.fx`(`[{type, on, p}]`).
- EQ 는 점 편집: 곡선(또는 빈 곳)을 누르면 점이 생기고, 끌면 주파수·게인, 점 위 휠은 폭(Q, 위로 굴리면 넓게), 더블클릭·Delete 는 삭제, 최대 24개. 아래 노브는 고른 점의 Type(Bell·Low/High shelf·Low/High cut)·Freq·Gain·Q. 저장은 `p.pts = [{t,f,g,q}]`, 옛 4밴드 값은 점으로 옮겨진다. 이펙트 창은 흰 톤(`#dlgPlug.light`), 악기 창은 어두운 톤.
- 녹음(`js/record.js`): 툴바 빨간 버튼 → 마이크 권한 → 재생과 함께 녹음, 다시 누르거나 정지하면 끝. 첫 박까지의 지연을 잘라 WAV 샘플(IndexedDB)로 저장하고 새 채널 `Rec n` 을 만든다. SONG 모드는 새 패턴 + 녹음을 시작한 자리의 클립, PAT 모드는 지금 패턴 0스텝. undo 한 번.
- 패턴 목록은 Piano/Each/Mixer 칸 맨 왼쪽(채널 목록 옆). 두 목록 모두 위에 눈금자 높이만큼 빈칸.
- 패널 사이 틈(Files | Playlist·Piano roll, Playlist / Piano roll)을 끌면 크기 조절, 더블클릭하면 원래대로(`js/gutter.js`, 값은 `epmusic-ui`). Video Edit·Image Edit 도 같은 `js/gutter.js`.
- Download 를 누르면 렌더링하는 동안 버튼이 아래부터 진행률만큼 보라색으로 찬다(`btnProg`, Video Edit 내보내기도 같음).
- 툴바: Design·House 와 같은 막대(`../studio.css` 의 `.st-bar`, `../studio-bar.js`). 제목 줄 = 홈·이름(바로 고침)·저장 상태·오른쪽 끝 패널 스위치 셋(Files·Playlist·Piano roll). 도구 줄 = Undo·Redo·Download ▾·Settings | Play·Rec·`지금 시간 / 전체 길이`·BPM·SONG/PAT·Metronome·Loop | Copy·Download melody·키보드/스케일(`#prTools`) | Snap·Chord·Note tools(`#noteTools`) | 오른쪽 끝 Tutorial(?)·Shortcuts. `#prTools`·`#noteTools` 는 피아노 칸이 꺼졌거나 맞지 않는 탭이면 흐려진다(`toolState`, `inert`). 글꼴은 Inter 만.
- 휴대폰(`js/phone.js`, `body.phone`, 공용 `../studio-bar.js`): 제목 줄 + 도구 한 줄, 위 칸 = 간단한 PlayTable, 아래 칸 = 패턴(Piano·Each·Mixer), 사이 손잡이로 크기를 나눈다(가로로 눕히면 왼쪽·오른쪽). 한 손가락 = 넘기기, 두 손가락 = 확대, 톡 = 고르기·넣기, 꾹 누르고 끌기 또는 고른 것을 끌기 = 옮기기, 오른쪽 손잡이 = 길이. 고르면 도구 줄이 그것의 도구(Split·Duplicate·Loop·Delete…)로 바뀌고, 나머지(Sounds·Snap·Chord·Settings·Tutorial…)는 `⋯` 메뉴.
- PlayTable(Playlist): 빈 곳을 누르면 바로 패턴이 놓이고 누른 채 옮길 수 있다. Ctrl+끌기 = 범위 선택(Shift 추가), Ctrl+클릭 토글, 선택한 클립을 함께 이동·길이 조절. Ctrl+A/C/X/V(마우스 자리)/D, Delete, 화살표(좌우 스냅·Shift 1마디, 상하 트랙). 표는 늘 패널을 꽉 채운다(트랙·마디 자동 추가). Alt+휠·Alt+드래그는 트랙 높이.
- PlayTable 자유 편집: 클립은 **양 끝**을 끌어 길이를 바꾼다(왼쪽 끝은 `off` 도 같이 옮겨 안의 음악이 제자리, `trimClips`). 스냅은 툴바 Playlist snap(`UI.plSnap`, 기본 Auto = 확대할수록 촘촘, Bar…1/32·None)이고 **Alt 를 누르고 끌면 무시**. Shift+끌기 = 복사, Ctrl+Shift+끌기 = 클립 안의 내용만 밀기, 오디오 클립 오른쪽 끝을 Shift+끌기 = 음정 그대로 늘이기(`clip.fit` = 파일 전체가 차지하는 스텝, `stretch`·`clipBuf`, BPM 을 바꿔도 따라감), 우클릭·우클릭 끌기 = 지우기, Ctrl+B 바로 뒤에 반복, M 뮤트(`clip.mute`). 이름 줄 ▾ 메뉴: Make unique(그 클립만의 패턴)·Fit to tempo(이름의 `120bpm` 이나 길이로 마디에 맞춤)·Original speed. 끌다가 가장자리에 닿으면 화면이 따라간다(`scroller`).
- 트랙 이름을 끌면 트랙째 위아래로, 우클릭 메뉴(Move·Insert·Clone·Clear·Delete). 패턴을 목록에서 PlayTable 로 끌어 놓을 수 있다.
- 확대: Ctrl+휠·트랙패드 벌리기(`wheelZoom`, 손가락이 움직인 만큼만)·툴바 −/+. PlayTable 1~120, 피아노롤 3~200 px/스텝.
- PlayTable 오디오 클립: 파일 패널이나 PC 에서 오디오 파일을 PlayTable 에 끌어 놓으면 그 샘플 채널(같은 샘플이면 재사용)과 클립 `{audio: chId, start, len}` 을 만든다. 채널 색 헤더 + 같은 색 파형, 믹서·FX 적용, 중간부터 재생해도 오프셋으로 이어 재생, WAV 에도 들어간다.
- 키보드 버튼(툴바의 피아노 모양, `js/tools.js`): 컴퓨터 키보드 연주, FL Studio 와 같은 자리. 스케일 없음 = 피아노 배열(Z 줄 C4~·Q 줄 한 옥타브 위). 스케일(17개)을 고르면 **건반이 그 키로 바뀐다**: Z·A·Q·1 이 근음, 그 오른쪽은 다음 음이 차례로(A 메이저면 A=A3 S=B3 D=C#4 …), 줄마다 한 옥타브 위. 자판 그림이 창에 있고 −/= 는 옥타브. 키는 자리(`e.code`)로 읽어 한글 입력 상태에서도 되고, 누르는 동안 소리가 난다(`midiOn`·`midiOff`). 악기 창이 열려 있어도 연주된다. `Snap notes to scale` 스위치를 켜면 피아노롤에서 찍기·끌기·화살표 위아래도 스케일 음으로만. 설정은 브라우저 `UI.keys`.
- Tutorial: 툴바 오른쪽 끝 `?` 버튼(`js/tutorial.js`). 부분마다 테두리로 강조하고 설명 카드(Back/Next/Skip, 화살표·Enter·Esc). 필요한 패널·탭을 열어 보여 주고 끝나면 원래 배치로 되돌린다. 단계 목록은 `TOUR`.
- 피아노롤은 C1~C8, 처음 열면 C4 가 가운데. 선택한 음 화살표: ↑↓ 반음(스케일 스냅이면 스케일 음), Shift+↑↓ 늘 반음, Ctrl+↑↓ 한 옥타브, ←→ 한 칸.
- 채널 목록: Delete 로 삭제, 끌어서 순서 바꾸기(패턴 목록도 같음, `listDrag`), 목록에서 ↑↓ 다음 것·Alt+↑↓ 옮기기, 왼쪽 점은 뮤트, 우클릭 메뉴(Open·Rename·Clone·Mute·Delete). 패턴 목록 우클릭은 Rename·Clone·Delete. 패턴 버튼 높이는 채널과 같은 28px. **Ctrl+C/X/V/D 는 채널 목록을 눌렀어도 언제나 노트만**(고른 노트, 없으면 그 악기의 이 패턴 노트 전부) 복사한다. 악기째 복사는 우클릭 메뉴의 Copy instrument·Paste, Alt+C(소리만, 노트 없이). 패턴 목록에서는 패턴째 복사. 코드는 `js/tools.js`.
- 악기 플러그인 창도 흰 톤. 머리에 Volume 노브(채널 볼륨)와 삭제 버튼.
- 멜로디 파일 `.epmn`(JSON `{app:'ep-music', kind:'pattern'|'melody', bpm, name, len, channels:[{name,color,tonal,vol,plugin,sample,notes}]}`): 툴바의 Copy·Download melody 버튼 → 패턴 전체 또는 지금 악기 멜로디. Copy 후 Ctrl+V 로 붙이고, 파일은 Files 패널(폴더)이나 컴퓨터에서 Piano 칸에 끌어 놓거나 더블클릭하면 불러온다. 패턴은 새 패턴으로, 멜로디는 지금 채널에 더한다. 채널은 이름·소리로 찾고 없으면 만든다.
- 피아노롤 자유 편집: 노트도 양 끝을 끌고, Alt = 스냅 무시, Shift+끌기 = 복사, 우클릭 끌기 = 지우기, Alt+휠 = 벨로시티, Ctrl+E 마우스 자리에서 자르기, Ctrl+G 붙이기, Ctrl+B 바로 뒤에 반복, Tools 의 Chop = 스냅 크기로 쪼개기(롤). Snap 에 1/8 T·1/16 T·1/32·1/64·None.
- 피아노롤 편집: 빈 곳을 누르면 바로 노트가 생기고 누른 채 옮길 수 있다. 노트 더블클릭 = 지우기(두 번째 클릭을 **뗄 때** 세므로 클릭하고 바로 끌면 옮겨진다). Ctrl+끌기 = 사각형 선택(Shift 추가), Ctrl+클릭 토글, 선택 노트 드래그 = 함께 이동/길이, Ctrl+A/C/X/V(다른 악기·패턴이면 같은 자리에)/D, Delete, Esc. Ctrl+휠 가로 확대, Ctrl+Shift+휠 세로(건반 높이), 플레이리스트 Ctrl+휠. 확대 값은 `epmusic-ui` 에 저장.
- **끝 손잡이는 자리가 있을 때만**(`noteW`·`noteCls`, `clipCls`): 짧은 노트·클립은 전체가 옮기기 자리다. 손잡이를 다시 넓히지 말 것(짧은 음을 옮길 수 없던 버그). 대신 끝 바로 바깥(몇 px)을 끌어도 그 끝이 잡힌다(`endNear`, 끌지 않고 누르기만 하면 새 노트). **길이는 자리보다 촘촘하다**(`lenSnap`·`sizeGrid`: Auto·Step 이면 1/4 칸, 확대하면 1/8 칸): 한 칸보다 짧게 못 줄이게 되돌리지 말 것. 끄는 동안에는 움직이는 것만 고쳐 그린다(`placeNotes`·`placeClips`), 전체 다시 그리기는 놓을 때 한 번.
- **마우스 도구**(`js/keys.js` `TOOLS`, 툴바 `#bTool`, 휴대폰은 ⋯ 메뉴): Draw P·Paint B·Delete D·Mute T·Slip S·Slice C·Select E, 노트와 클립에 같이. 뮤트한 노트 `n.mute`, 묶은 노트 `n.g`(Shift+G / Alt+G).
- **FL 노트 도구 창**(`js/notewin.js` `NWIN`): Alt+E Riff machine·A Arpeggiate·S Strum·F Flam·L Articulate·Q Quantize·U Chop·W Claw machine·K Limit·Y Flip·R Randomize·X Scale levels·O LFO. 고른 노트(없으면 이 악기 전부)에, 바꾸는 대로 바로 보이고 들린다. Enter 적용, Esc 되돌림. 새 도구 = `{ name, key, params, run(notes, p) }` 하나.
- 단축키는 모두 `js/keys.js` 한 곳(F5 Playlist·F6 Each·F7 Piano·F9 Mixer·F8 악기·F2 이름·F4 새 패턴·L·R …). 글자는 `keyOf(e)` 로 읽는다(한글 입력·맥의 Alt).
- 샘플: 상단 폴더 버튼으로 파일 패널(`js/files.js`)을 열어 PC 폴더(File System Access, 핸들은 IndexedDB `epmusic/handles`)나 Cloud(아래)에서 파일을 채널 목록에 끌어 놓는다. 빈 곳에 놓으면 새 채널, 채널 위에 놓으면 그 채널 소리 교체, 타일 더블클릭도 새 채널. 채널에 넣은 샘플은 브라우저 IndexedDB(`epmusic/samples`)에 저장되고, 다른 기기에서 열어 없으면 이름·크기가 같은 Cloud 파일을 받아 온다(Cloud 에도 없으면 그 채널은 무음). 키 60(C4)이 파일 원래 음높이.
- 재생: Web Audio 미리 예약 스케줄러(25ms마다 300ms 앞까지, `AHEAD`). SONG = 플레이리스트, PAT = 선택한 패턴 반복. **끊김·깨짐 막기**: ① `js/bounce.js` 가 무거운 신스 음을 한가할 때 미리 소리로 구워 두고(`BNC`) 재생은 그 버퍼만 튼다(설정·길이·세기가 같으면 재사용, 모노·옛 플러그인은 그대로 실시간) ② `js/limiter.js` 가 악기가 겹쳐 0 dB 를 넘을 때만 눌러 찌그러지지 않게(그 밑에서는 한 샘플도 안 바뀜, WAV 에도 같은 리미터 `limitBuffer`) ③ 화면이 멈췄다 돌아오면 지난 음은 건너뛴다.
- 내보내기: 같은 스케줄을 `OfflineAudioContext` 로 렌더링해 16-bit WAV.
- 아직 없음(2단계): 녹음, PC 폴더 브라우저, `.EPMS` 업로드/내보내기.
- 프로 기능(FL·Ableton 참고):
  - 툴바 메트로놈(`UI.metro`, 박마다 클릭·마디 첫 박 높게, 켜져 있으면 녹음 전 1마디 카운트인, 내보내기에는 안 들어감)·루프 버튼(`P.loop = {a,b,on}` 스텝, PlayTable 눈금자를 끌면 마디 단위로 구간 설정, 띠 더블클릭 = 끔/켬, 클릭만 하면 예전처럼 재생 커서).
  - 스윙: Settings 의 Swing 0~100%(`P.swing`), 홀수 16분음을 최대 반 스텝 늦게(재생·WAV 공용 `swingAt`).
  - PlayTable 트랙 헤더(`#plHeads`, 이름 더블클릭 이름 바꾸기·M 뮤트·S 솔로, 트랙 `mute/solo`, 꺼진 트랙 클립은 흐리게). `Ctrl+E` 는 선택 클립(없으면 마우스 아래 클립)을 마우스 자리(없으면 재생 커서)에서 둘로 자름 — 뒤 클립은 `off`(패턴 안 시작 스텝, 오디오 클립은 파일 안 시작) 만큼 밀려 재생·그림.
  - 피아노롤 도구(`js/notetools.js`): Snap(Bar·Beat·1/8·Step, `UI.prSnap`, 찍기·옮기기·길이), Chord 도장(Major·Minor·7·Maj7·m7·Sus2·Sus4·Dim·Power, `UI.prStamp`, 스케일 스냅이면 스케일 음으로), Tools(Quantize `Q`·Legato `Ctrl+L`·Humanize·Reverse·Double·Half·Louder·Softer, 선택 없으면 채널 전체). 노트 밝기 = 벨로시티, 아래 벨로시티 레인(`#prVel`, 끌어 그리기, 선택이 있으면 선택만, undo 한 번).
  - Download 버튼 메뉴: WAV · Stems(채널마다 WAV, 무압축 .zip `zipStore`) · MIDI. 렌더는 `renderSong(only)` 공용.
  - MIDI(`js/midi.js`): `.mid` 내보내기(SMF 1, PPQ 96, 채널마다 트랙, 드럼 샘플 채널은 MIDI 채널 10, 노래는 클립을 펼침·Piano 칸 Download 메뉴의 Pattern as MIDI 는 지금 패턴), `.mid` 불러오기(Files 패널·Piano 칸 드롭·더블클릭, 트랙×채널마다 GM 프로그램에 맞는 공식 플러그인 채널 + 새 패턴), MIDI 키보드(키보드 버튼 창의 MIDI keyboard 스위치, Web MIDI, `UI.midi`, 지금 채널 연주).
  - 믹서 Master 피크 dB(1.5초 유지, 0 dB 에 닿으면 빨강, 클릭 초기화, 실제 출력 `AU.an`).
  - `?` 또는 툴바 맨 오른쪽 키보드 버튼 = 단축키 창 `#dlgHelp`.
- Cloud(`js/cloud.js` ↔ `apps/studio/api/cloud.js`): EP Music 이 회원 모두에게 주는 공식 소리(예전 Library 탭 자리). 듣고 쓰는 것은 회원 누구나, 올리고 지우는 것은 관리자(`ALLOWED_EMAILS`)만. 올릴 때 '모두가 쓸 수 있게 된다'고 한 번 묻는다. 관리자가 아닌 사람이 넣은 파일은 자기 브라우저의 `This browser` 분류에. **다른 사람에게 나눠 줘도 되는 소리만** 올린다. 샘플 팩은 저작권이 있으니 **공개 저장소에 커밋하지 않고** Firebase Storage 에 둔다(규칙 `firebase/storage.rules`).
  - 넣기: `+` 또는 패널에 파일·폴더·`.zip` 끌어 놓기. zip 은 풀지 않고 안의 deflate 바이트를 그대로 올린다. 소리·`.mid`·`.epmn` 만, 이름·크기가 같으면 건너뜀(끊겨도 다시 넣으면 이어 감). 타일 우클릭 = 삭제(하나 / 같이 올린 것 모두).
  - 저장: 파일을 이어 붙여 4MB 조각으로(파일마다 올리면 1,000번이 넘음) `music/<올린 관리자>/<묶음>/<번호>`, 목록은 묶음마다 `index.json`. 1,037개·419MB = 조각 105개.
  - 분류: `soundCat` 이 파일 이름에서 정함(`종류 - 이름` 의 앞부분 → 이름 전체 → 폴더 이름, 마지막에 나온 종류 단어가 이김). 기본은 All. 새 단어는 `CAT_WORDS` 에 넣고 `tests/unit/cloud.test.mjs` 에 예를 추가.
  - 손님·정지 계정·Storage 를 안 켰거나 규칙 미게시(503, 이유를 토스트로)·로컬에서는 이 브라우저에 저장된 소리만 보인다. Cloud 가 될 때 브라우저에만 있는 소리는 `This browser` 분류에 따로.
- **블록 크기**: 클립을 줄이거나 누르면 그 모양(패턴·길이·`off`)이 붓(`PL.brush`, `setBrush`)이 되어 다음에 놓는 것도 같은 크기이고, 빈틈이 좁으면 그만큼만 들어간다. 패턴 전체를 보이던 클립은 패턴 길이가 바뀌면 같이 늘고 준다(`followPats`). 짧은 클립·노트를 하나 고르면 끝 바로 바깥에 검은 손잡이(`.grip`)가 나온다. 노트도 마지막에 만진 길이를 따른다(`PR.lastLen`). 같은 자리에 똑같은 클립·노트가 겹쳐 쌓이지 않게 한다.
- **자동화**(`js/automation.js`, FL 의 automation clip): 믹서 노브·페이더·FX 노브를 우클릭(휴대폰은 꾹) › Automate → PlayTable 에 선 하나 `{auto:{ch, k, fx?}, pts:[[스텝, 0..1]…]}`. 누르면 점, 끌면 옮김, 더블클릭·우클릭은 지움. 첫 선 전에는 노브 값, 끝난 뒤에는 마지막 값. 재생과 WAV 가 같은 길(`fireAuto`), 노브가 없어지면 선도 지움(`pruneAuto`). 같은 메뉴의 Type a value 는 "-6", "2.5k", "30L" 처럼 그 노브의 단위로.
- **움직이기**(`js/flow.js`): 가운데 버튼 끌기 = 화면 옮기기, Ctrl+우클릭 끌기 = 그 상자만큼 확대, Ctrl+우클릭 = 전부 보기, 재생 중에는 화면이 따라가고 직접 움직이면 놓아 준다(`followHead`). 채널 메뉴 Steps(2·4·8칸마다 채우기·밀기·Random), Ctrl+Shift+←/→ 밀기, Tools › Add what I played(방금 건반으로 친 것을 노트로), 흐린 노트를 우클릭 두 번 = 그 악기로, 클립 메뉴 Split by instrument, 소리 채널을 PlayTable 로 끌면 오디오 클립.
- **Each**: 칸 오른쪽 끝을 끌면 길이, 우클릭 끌기 = 지우기, Alt+휠 = 벨로시티(진하기로 보임).
- **파일 찾기**: Files 패널 위 검색(폴더는 하위 폴더까지 8,000개), 화살표로 옮겨 다니며 듣고 Enter 로 넣기(`filesKey`).
- **PlayTable 은 바뀐 것만 다시 그린다**(`renderPlaylist`: `PL.els` 에 클립 요소를 두고 `sig` 가 다를 때만). `innerHTML` 로 통째로 그리게 되돌리지 말 것: 큰 곡에서 누를 때마다 30ms 넘게 걸려 버벅였다.
- 다음 후보: 사이드체인, 아르페지에이터·1/32, 박자·템포 변화, 마커, MIDI/키보드 녹음.
- 디버그: `window.__epm`.

## 프리셋과 악기 엔진
- **엔진 두 벌**: `params.v`(2) 가 있으면 새 엔진(`js/synth.js`·`js/sampler.js`), 없으면(프리셋 전에 만든 곡) `plugins.js` 의 옛 엔진 `classic`. 고르는 곳은 `plugDef(channel.plugin)` 하나이니 `PLUGINS[id]` 를 바로 쓰지 말 것. **옛 곡의 소리가 바뀌면 안 된다**: `plugins.js` 의 옛 음색 코드는 고치지 않는다. 옛 채널은 창에 `Classic` 으로 보이고, 프리셋을 고르면 새 엔진으로 바뀐다.
- **Synth**(`js/synth.js`): 파형 `WAVES` 19개(저장된 번호라 맨 끝에만 더할 것), 오실레이터 둘(스테레오 유니즌 9), B→A FM, 서브, 노이즈, 필터 엔벌로프, 피치 엔벌로프(808), Mono·Glide, LFO 둘. 악기에 딸린 이펙트(`x*` 노브)와 Level 은 음마다가 아니라 채널에 한 번(`plugFx` → `mixer.js` `setStrip`, 채널 FX 앞). 한꺼번에 울리는 오실레이터가 `VOX.max` 를 넘으면 오래된 음부터 끈다(재생할 때만, WAV 는 그대로). LFO·필터 값은 3ms 마다 읽는다(`kr`).
- **녹음 악기**(`js/sampler.js`, `data/inst/<이름>.bin`): 채널이 쓸 때만 받고(`instFor`), 받는 동안과 못 받았을 때는 옛 합성음. 재생은 4초까지, WAV·Stems 는 끝까지 기다린다(`ensureSamples`). 만들기 `tools/make-inst.py`, 출처 `data/inst/CREDITS.md` + `?` 단축키 창(**지우지 말 것**). 다시 나눠 줘도 되는 라이선스(CC0·CC BY)만 넣는다. E. Piano·Organ(드로바)·Choir 는 합성음.
- **프리셋**(`js/presets.js`): 한 줄 = `[이름, 종류, '장르,장르', {기본값과 다른 값}]`, 첫 줄이 그 악기의 기본 소리. id 가 이름에서 나와 곡에 저장되니 이름을 바꾸지 말고 새로 더할 것. 더하거나 고치면 `node tools/level-presets.cjs --write`(모두 렌더해서 소리 크기를 같게 `LEVELS`, 무음·클리핑·음정·너무 비슷한 것도 알려 줌, 약 1분) 뒤 `node --test tests/unit/music-presets.test.mjs`. 상용 프리셋의 이름·값과 아티스트 이름은 쓰지 않는다.
- **고르는 화면**(`js/presetui.js` 의 `presetBrowser`): 악기 창 왼쪽 목록(폭 1000px 이하·휴대폰은 창을 덮음)과 `+` › Search presets(모든 악기, 누르면 들리고 Add channel) 두 곳이 같이 쓴다. 검색은 이름·종류·장르·악기 이름(한글로도 됨, `KO`), 장르·종류 칩은 여러 개, ↑↓ 다음 소리, Enter 닫기/추가. 재생 중이면 미리듣기 없이 노래에서 바로 바뀐다.
- **내 프리셋**: `music_users/{uid}/presets/{id}` = `{name, plugin, cat, tags, updated, data}`(`data` = 노브 값 JSON). 규칙이 게시되지 않았거나 `*.eunupark.com` 밖이면 localStorage `epmusic-presets` 에 두었다가 다음에 계정으로 올린다. 별표는 `epmusic-ui` 의 `fav`.

`js/assist.js` is what the AI chat at the bottom can do here (see `../README.md`, AI chat).
