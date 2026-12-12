# WAE (Why 서비스 모노레포)

`*.eunupark.com`에서 돌아가는 Why 서비스들을 한 저장소에 모아 둔 곳이다. 앱마다 Vercel 프로젝트가 따로 있고 Root Directory가 `apps/<name>`이다.

| 앱 | 폴더 | 도메인 | 형태 |
|---|---|---|---|
| auth (SSO 서버) | `apps/auth` | auth.eunupark.com | Vercel Functions + 정적 로그인 |
| services (Vercel 프로젝트 `why`) | `apps/services` | eunupark.com (`/`, `/settings`; 옛 `/admin` 은 admin. 으로 리다이렉트) | 정적. 메인 + 설정 |
| admin | `apps/admin` | admin.eunupark.com (`/manage`, `/plan`) | 정적. 관리자 화면(Manage 가입자·정지/밴, Plan 서비스 구조 편집기 `editor/` iframe) |
| memo | `apps/memo` | memo.eunupark.com (옛 whymemo. 도 연결됨) | 정적 단일 HTML |
| hot | `apps/hot` | whyhot.eunupark.com (whyhot.net은 리다이렉트) | Vite + React + `/api` |
| study | `apps/study` | study.eunupark.com (옛 whystudy. 도 연결됨) | Vite + React + TS + `/api`, Python `tools/` |
| invest | `apps/invest` | invest.eunupark.com (옛 whyinvest. 도 연결됨) | Node `/api` + 정적 `public/` + 크론 |
| home (Vercel 프로젝트 `whypin`, 옛 이름 Pin) | `apps/home` | (home).eunupark.com | Vite + React. 북마크 보드 |
| connect | `apps/connect` | connect.eunupark.com (옛 whyconnect. 도 연결됨) | 정적 ES 모듈 |
| games (표시 이름 Games, 게임 이름에 Why 없음) | `apps/games` | games.eunupark.com (옛 whygames. 도 연결됨) | 정적, 공용 `shared/whygames.js`, 로그인 게이트 없음 |
| design | `apps/design` | design.eunupark.com (옛 whydesign. 도 연결됨) | 정적 단일 HTML, SSO + Firestore `design_users/{uid}` |
| video (Video Edit) | `apps/video` | video.eunupark.com | 정적 단일 HTML 영상 편집기, SSO + Firestore `video_users/{uid}/projects`(타임라인 JSON). 미디어는 브라우저 IndexedDB·PC 폴더(File System Access), MP4 내보내기는 WebCodecs + `vendor/mp4-muxer.js`. AI VST 는 브라우저 MediaPipe, 자동 자막은 브라우저 Whisper + `/api/subs`(Claude Haiku, env `ANTHROPIC_API_KEY`) |
| music (Music) | `apps/music` | music.eunupark.com | 정적 단일 HTML 작곡 앱(FL Studio 단순화), SSO + Firestore `music_users/{uid}/projects`(채널·패턴·플레이리스트 JSON). 채널은 공식 플러그인(`js/plugins.js`: Piano·E. Piano·Organ·Synth·Strings·Choir·Guitar·Bass Guitar·Brass, Web Audio 합성, 채널 목록 `+`, 더블클릭하면 `js/plugwin.js` 플러그인 창). 믹서 탭(`js/mixer.js`: 밝은 스트립, EQ·리버브 보내기·팬·M/S·페이더·미터, 스트립·Master 마다 FX 슬롯 10칸 `js/fx.js`(EQ 는 점 편집·Compressor·Reverb·Delay·Distortion·Chorus·Filter·Limiter, 흰 이펙트 창), WAV 에도 반영), 마이크 녹음(`js/record.js`, 새 채널·패턴·클립), PlayTable 범위 선택·복붙(Alt 로 트랙 높이)·오디오 파일 클립, 컴퓨터 키보드 연주·스케일 연주·스냅(피아노롤 C1~C8), 채널 Delete·끌어 순서·우클릭 메뉴(`js/tools.js`), 맨 오른쪽 위 작은 회색 Tutorial 안내(`js/tutorial.js`), 멜로디 파일 `.epmn` 복사·다운로드·끌어 불러오기, 피아노롤 드래그 선택·Ctrl+A/C/X/V/D·화살표, Ctrl+휠 확대 또는 파일 패널(PC 폴더, File System Access)에서 끌어 놓은 샘플(브라우저 IndexedDB), WAV 내보내기 |
| imageedit (Image Edit) | `apps/imageedit` | imageedit.eunupark.com | 정적 단일 HTML 사진 보정 앱(Lightroom Develop 목표), SSO + Firestore `imageedit_users/{uid}/projects`(보정값·기록 JSON + 썸네일)·`presets`. 원본 사진은 브라우저 IndexedDB(`epimage`), 보정은 `grade.js` WebGL 셰이더(미리보기·내보내기 공용) |
| fitness (Fitness) | `apps/fitness` | fitness.eunupark.com | 정적 단일 HTML, AI 가 순위를 매긴 목표(목록에서 고름, 규칙은 `coach.js` 의 `GOALS`)·하루 시간에 맞춰 주간 분할(A·B·C…)을 짜 주고 교체를 제안. SSO + Firestore `fitness_users/{uid}/plans/main`(플랜 JSON). AI 는 `/api/plan`(Claude, env `ANTHROPIC_API_KEY`, `ALLOWED_EMAILS` 기본 tcoaep@gmail.com), 운동 목록 `exercises.json` 은 화면·서버 공용 |
| group (Group) | `apps/group` | group.eunupark.com | 정적 HTML + ES 모듈(`js/`), Discord/Band 같은 그룹: 채널 채팅·통화(WebRTC mesh P2P, Firestore 신호 `call`/`call_signals`, STUN 만·TURN 없음)·플랜 달력·Log. 가입은 초대 링크 `?join=<코드>`(`group_invites/{code}` + 규칙이 `joins/{uid}` 의 코드 확인). SSO + Firestore `group_groups/{gid}`(channels/messages·plans·log·reads·call). `*.eunupark.com` 밖에서는 브라우저 저장 데모(`js/store-local.js`) |
| world (World, EP World) | `apps/world` | world.eunupark.com | 정적 HTML + ES 모듈(`js/`, three.js 0.160 `vendor/` + addons `RoomEnvironment`·`BufferGeometryUtils`), Games 로비를 대신할 3D 보스턴 공원. 들어오면 먼저 입장 로비(`js/lobby.js`: 지금 공원 시간 그대로의 배경·EP 배너 로고 모양 제목(검정 EUNUPARK 아래 초록 리본 WORLD)·이름 칸(처음엔 빈칸 + 회색 "이름 입력", 비우면 세션 이름)·캐릭터 수정 → `js/lookui.js` 꾸미기: 머리 13·머리색 5·수염 4(없음·인중수염·인중+턱수염·Full Beard(귀 밑~턱), 인중 수염은 `cat.js` 의 `mustacheGeo` 팔자 수염, 머리색과 같은 색)·상의 4·하의 2·옷색 8·장신구 3, 부품은 `js/look.js` 의 3D 메시(머리는 `js/hair.js`: 두개골을 감싸는 껍데기를 방향마다 두께·머리선·결 홈으로 빚고 머리선 아래 정점을 머리선 위로 모아 가장자리가 매끈, 덮머리 앞머리는 지그재그로 갈라져 끝이 뜸, 긴 머리는 결 있는 커튼, 땋은 머리는 좌우 마디가 번갈아 내려가는 세 가닥, 뽀글·곱슬 펌은 굵은 스프링 컬(나선 관 `helix`, 뽀글은 0.7배로 촘촘히), 빡빡이는 파르스름한 민 두피, 레이어드 컷·웨이브 울프컷·하이 포니테일은 두피를 따라 눕다 중력으로 떨어지고 끝이 모이는 넓은 다발(`lockGeo`, 위쪽 뿌리 다발이 더 떠서 아래를 덮어 볼륨, 결 텍스처 + anisotropy 윤기 `lockMat`), 단발 앞머리는 일자 앞머리 + 턱선 커튼 + 흰 리본, 수염은 같은 껍데기를 위아래로 뒤집어 얼굴 아래를 덮음), 9자리 문자열 `look`(머리 2자리 + 나머지 한 자리씩 + 수염, 옛 7자리도 읽음) 을 presence 행·P2P `lk` 로 보냄, 이름·꾸미기는 이 브라우저 localStorage `epw.name`·`epw.look`, `?enter` 로 건너뜀), 입장 전에는 접속 표시 없음(공원 ±120×±90m, 배치 간격 배율 `K`·스포츠 구역 x 이동 `SDX` 는 `js/layout.js`). 그림체·캐릭터·건물은 Village(`apps/games/village`)의 TS 를 타입만 벗겨 `js/v/` 로 옮겨 씀(MeshStandard + 실그림자 PCFSoft, ACES, 해가 나를 따라다님, 정적 물체는 `gfx.js` 의 `bake` 로 재질별 합치기). 맵(`js/map.js`): 분수 광장·연못·책상 광장·벤치(길가 8m 간격·연못 둘레·잔디밭 무더기)·나무 330그루·가스등·철 울타리(경계), 울타리 밖 차도·건물(`js/city.js` + 외관 부품 `js/facade.js`: 벽돌·브라운스톤·석조, 1층 상가와 가게 안, 창 유리·커튼은 아틀라스 평면 하나로 겹치는 면 없이)·State House(벽돌·퀸·아치 회랑·기둥 현관·갈빗대 돔), 신호등(50초 주기)에 서는 차(`js/car.js`: 세단·해치백·SUV, 휠아치가 파인 압출 차체·유리 캐빈), 횡단보도는 낡은 흰 띠 텍스처 한 장 + 차가 서는 자리의 정지선, 행인·점원(`js/street.js`, `Date.now()` 기준 일정이라 모두에게 같게, 문을 열고 드나듦). 꽃은 공원 곳곳에 무더기로만(PC 150·모바일 70곳, 12~24송이가 작은 덩이 2~4개, 한 송이짜리 없음), 무더기 34곳에 벌·나비가 꽃 위에 자주 내려앉음(나비는 모두 critters.js 의 디자인, 꽃 없이도 공원을 자유롭게 다니는 나비 PC 24·모바일 9마리, 밤에는 사라지고 반딧불), 잔디에 애벌레·지렁이(`js/critters.js`, 클릭으로 줍고 다시 클릭으로 던짐·꾹 누르면 멀리, 던진 애벌레는 벽·나무·고양이·사람에 붙었다 떨어짐(던진 쪽이 판정, 사람에게 붙으면 그 사람 1인칭 화면을 기어 지나감), P2P 이벤트 `crit`), 연못 오리(수염 없음). 잔디(`js/meadow.js`)는 낮고(4.5cm) 촘촘한 잔디밭: 가는 2단 풀잎·노이즈 바람·역광 반투과, 바닥은 잔디결 텍스처. 분수 물은 흐르는 줄무늬 물막 + `js/water.js` 의 길쭉한 fresnel 물방울(인스턴스)·물안개(털기도 같은 물방울). 연못(`map.pond`, `pondDist`)은 돌 테두리를 점프로만 넘고(분수·연못은 각자 자기 바닥으로만 가장자리 판정) 안에서는 엎드려 수영(포즈 'swim': 몸을 눕히고 자유형 팔·발차기, 0.55배 속도, 가장자리에서 Space 로 나옴, 나오면 털기), 오리는 수영하는 사람을 피함. 나무를 Hit 하면(`js/fruit.js`) 흔들리고(bake 전에 넣은 `aTree` 속성 + 나무 재질 셰이더) 잎이 떨어지며 세 번째부터 35% 로 과일(사과·배·오렌지·체리·솔방울, 나무당 3개, 1분 뒤 다시 열림): 클릭으로 줍고 클릭(꾹 누르면 멀리)으로 던지고 Shift(모바일 Sit 이 Eat)로 세 입에 먹는다(들고 있는 동안 Shift 로 앉지 않음, 솔방울은 던지기만), P2P 이벤트 `fruit`. 벌을 Hit 하면 화나서 빨갛게 깜빡이며 때린 사람 머리 둘레를 맴돌다 쏜다(30초 뒤 다시), 쏘인 사람이 볼·눈두덩이·입술·이마·손·몸 중 하나를 골라 20초 부어오름(`avatar.swell`, 화면 가장자리 붉게), P2P `crit` 의 `anger`·`sting`. 생물 얼굴은 `cat.js` 의 `addFace`(동그란 검은 눈 + 팔자 수염), 고양이 3마리(`js/cat.js`, 주황·젖소·흰색, 크기 0.7배, 동그란 머리에 흰 OO 주둥이와 = = 수염, 클릭·Hit 쓰다듬기(냐옹·골골, 3.6초 동안 땅에 앉아(포즈 'petC') 손으로 머리→등을 쓸어내리고 고양이는 고개를 들어 쓰다듬는 사람을 올려다봄, 움직이거나 다시 누르면 멈춤, 쓰다듬고 나면 25~40초 그 사람 옆을 따라다님(`follow` 모드, 가속·감속하는 이동, `catS` 의 `fu`))·Shift 참치캔, 마리마다 uid 작은 쪽이 P2P 로 동기화). 접속한 모두가 한 공원: 시점 뒤→앞→1인칭(Ctrl, 경기 중에도, 1인칭은 손 `js/hands.js`)·마우스 바라보기(포인터 락)·분수에 점프로 들어가면 젖고 나오면 털기(`js/water.js`)·벤치 앉기(Shift, 3자리)·그 밖에서는 Shift 땅에 앉기→눕기, Space 일어나기·Hit·점프·채팅(Tab, 닫혀 있으면 새 메시지 뒤 12초만 보임)·마이크(말하면 머리가 커짐, 거리 따라 소리 작아짐), 모바일은 작은 반투명 조이스틱(112px) + 오른쪽 아래 엄지 호 버튼(Hit·Jump 66px, Sit·View 48px), 채팅은 오른쪽 위 채팅 버튼으로 열고 메시지는 사람 목록 아래에 작게. SSO + Firestore `world_players/{uid}`(접속 표시, 10초 갱신·35초 지나면 나감)·`world_chat`, 실시간 위치·음성은 WebRTC mesh P2P(신호 `world_signals`, STUN 만·TURN 없음). 동쪽 스포츠 구역의 농구(`js/court.js`·`js/games/basketball.js`)·배드민턴(`js/games/badminton.js`)·복싱(`js/games/boxing.js`)은 공용 `js/games/arena.js`: 펜스 앞 발판에 혼자 서면 연습(슛·셔틀 머신·샌드백), 반대 발판에 한 명 더 서면 1v1, uid 작은 쪽이 판정해 P2P 로 모두에게 보냄(밖에서 구경 가능). 나가기는 펜스 출입구(복싱은 링 계단) 앞 원에 1.5초 서 있기(Leave 버튼 없음). 배드민턴 조작·물리·판정은 Games 원작(`apps/games/badminton`)을 옮긴 것(길게 눌러 차징 링 → 떼서 스윙, 낙하 예측 원, 뒤 시점은 원작의 천장 고정 코트 카메라 + 조준점: 게임이 `overhead()`·`aim()` 을 주면 main.js 가 그 카메라를 씀). 복싱은 Games 원작(`apps/games/boxing`)의 시스템을 단순하게: 클릭 잽(손은 알아서 번갈아), 꾹 눌렀다 떼면 차지 훅, Shift+클릭 킥, Space 가드·Space×2 대시, 화면 아래 원작의 쿨타임 원 버튼(조작 안내 글 없음), 스태미나·스페셜 게이지·카운터·다운 카운트(Space 연타 기상)·KO/TKO·10점제 라운드, 펀치·킥은 1인칭 손(`hands.js`)·3인칭 몸 모두 크게 움직임. 타격감은 `js/juice.js`(히트스톱·카메라 흔들림·1인칭 고개 꺾임·별 섬광·충격 링·땀·화면 가장자리 번쩍 `#hitFlash`·KO 슬로모션·진동) + `sound.punch`, fx 의 `pow`·`hard`·`ko` 로 세기를 정하고 맞은 사람이 가장 크게. 호스트도 자기가 만든 fx·샌드백을 `seen(G)` 로 받는다(`frame` 에서도 부름). 농구는 호스트가 공 물리(중력·바운드·백보드·림, 골대 둘)를 돌림: 길게 눌렀다 놓기 = 가까운 골대로 슛(초록이면 오차 0, 공중에서 쏘면 착지가 느려지는 점프샷 = 게임의 `grav()`), 짧게 = 던지기, Q/E 손 바꾸기(바닥에 한 번 튕김), 골대 3.2m 안에서 점프 + 클릭 = 레이업, 골밑 1.8m 안에서 Space 두 번(점프 중 한 번 더) = 덩크(붙어서 점프한 상대는 블록), 수비는 상대 드리블 손에 맞는 Q/E 로 스틸, 연습은 코트 전체. 왼쪽 위 접속자 목록(5명 + "+N more…", 채팅을 열면 전부 스크롤). 풋살장은 장식. 책상 광장 책상 7개(의자 4개, `map.desks`)에 앉으면 아래 가운데 패널(`js/table/table.js`)에서 게임을 골라(숫자 키 1~6, 시작·다시 Enter, Games 로 Backspace, 클릭도 됨) 앉은 사람끼리 한다: 끝말잇기(`wordchain.js`, 패널 대신 차례인 사람 머리 위 흰 카드 `js/table/wccard.js`(남은 초·앞 단어·치는 글자, 내 차례면 위 가운데 고정 + 숨긴 입력칸, 치는 글자는 P2P `tbld`, 로봇은 한 자씩 치는 모습), 맞으면 0.9초 초록 카드, 틀리거나 15초 지나면 빨간 카드 + 삐삐로 그 사람이 지고 판이 끝남, 내장 사전 `data/ko-nouns.txt` = npm dictionary-ko 명사 3.2만 개, GPL-3.0/CC-BY-SA 라이선스 `data/ko-nouns.LICENSE`, 만들기 `tools/make-ko-nouns.py`, 두음법칙·한방 단어 금지), Color Cards(`cards.js`, UNO 방식이지만 이름·그림은 직접, L 은 Last), Fruit Bell(`bell.js`, 할리갈리 방식, 과일 대신 고양이 4색 `CATS`, Space 뒤집기·B 종), 오목(`omok.js`, 2명, 앉은 사람이 더 많으면 `pickPlayers` 로 앞 두 명만, 30초 시간 초과 패), 마피아(`mafia.js`, 4명), 라이어게임(`liar.js`, 3~4명, 제시어 `liar-words.js` 는 Games 라이어에서). Color Cards·Fruit Bell·오목(`three:true`)은 패널 대신 책상 위 3D(`js/table/table3d.js`, 카드·판은 캔버스 텍스처): 시작하면 1인칭으로 책상을 내려다보고(끝말잇기는 앞을, 오목은 책상 바로 위에서 판을 크게 내려다보는 윗뷰 `table.overhead()`(내 의자가 화면 아래, 마우스 자리로 조준), 끝나면 이전 시점), 내 손패는 앞에 든 부채·다른 사람은 뒷면 부채 + 머리 옆 장 수, 조준(포인터 락이면 가운데 점 `#aim`, 아니면 마우스 자리, 모바일은 톡)해 클릭으로 카드 내기·더미 뽑기·Wild 색 칩·LAST 판, 종·내 더미, 오목 교차점(빨간 고리, 내 차례면 판에 빨간 테두리, 알은 각자 통에서 날아감). 위 가운데 상태 줄 `#tblStat`, 내 장 수는 왼쪽 아래 `.tb-mine`, 카드 게임은 내 차례면 내 손패 카드·Fruit Bell 내 더미·1인칭 손(`hands.setTurn`)에 빨간 테두리, 손 내밀기 포즈 'deal', 소리 `sound.bell`·`card`·`stone`. 호스트는 앉은 사람 중 uid 가 가장 작은 쪽, P2P `tbl`(공개 상태 방송)·`tblp`(손패·역할 같은 숨긴 정보, 그 사람에게만)·`tbli`(입력, 연결이 아직 안 열렸으면 5초 다시 시도). 게임 중에는 그 책상 의자에 새로 못 앉고(`lockedSeats` → main.js `taken()`), 일어나면 기권. 시간·밤낮(`js/daytime.js`, `Date.now()` 기준 실제 1분 = 공원 1시간, 모두에게 같음, `?t=21` 로 고정): 해·달·별·하늘색·안개·빛이 바뀌고 밤에는 가스등 불빛(가까운 가스등에만 PointLight), 켜진 창, 차 전조등, 행인 절반. 소리(`js/sound.js`, Web Audio 합성·위치 소리): 바닥 따라 다른 발소리(뒤꿈치·앞꿈치 쿵 '터벅'), 복싱 퍼억(Games 복싱 sfx 방식)·휙·KO 쿵, 차 엔진·경적, 바람·도시·분수, 낮 새·밤 귀뚜라미, 오리. 관리자 채팅 명령(`js/bots.js`): `/bot stop`·`/bot move` 로봇 사람 소환, `/bot`(책상 의자에 앉아 있으면 그 책상 빈 의자에 앉은 봇, 호스트가 각 게임의 `bot()` 으로 대신 둠, 사람이 다 떠나면 5초 뒤 사라짐)·`/bot remove` 전부 없앰(관리자 브라우저가 움직이고 P2P `bots` 로 모두에게). 오른쪽 위는 마이크·설정·전체화면·프로필(같은 크기). Esc(포인터 락이 풀리는 순간) 또는 톱니 버튼 = 설정 창(`js/settings.js`: 전체·BGM·효과음·사람 목소리·내 목소리(GainNode), 마이크 장치, 마우스 감도·상하 반전, FOV 50~110(110 = Quake Pro), 해상도, 이름표, 화면 흔들림, 로비로 나가기, localStorage `epw.set`). BGM 은 `data/bgm.mp3`(첫 입력 때 시작, 버스 0.3배). 분수 소리는 분수 근처(linear 16m)만. 자유 이동 속도는 경기장 밖에서 1.2배. 코트 표지판은 나무(양옆 기둥). `?lite` 는 풀을 빼고 띄움(테스트용). `*.eunupark.com` 밖에서는 같은 브라우저 탭끼리만 공유하는 데모(`js/store-local.js`, BroadcastChannel) |
| diary | `apps/diary` | diary.eunupark.com (옛 whydiary. 도 연결됨) | 정적 ES 모듈 |

## 반드시 지킬 것 (실제로 사고가 났던 것들)

### Firebase는 프로젝트 하나
- 모든 앱이 Firebase 프로젝트 **`whyhot-60910`** 하나를 쓴다. 새 Firebase 프로젝트를 만들지 않는다(계정 한도에 걸린다).
- **컬렉션 이름은 앱 접두사를 붙인다**: `invest_users`, `pin_users`, `connect_posts`, `games_parties` … 공용 이름(`users/{uid}` 문서, `posts`, `parties`)을 새로 쓰지 않는다. 예전에 세 앱이 `users/{uid}`를 서로 다른 구조로 덮어썼다.
  - home 앱은 예전 이름(Pin)의 컬렉션 `pin_users`와 localStorage 키 `pinit:*`를 그대로 쓴다(이름을 바꾸면 저장된 북마크가 사라진다). 바꾸지 말 것.
  - 예외(기존): whymemo `users/{uid}/memos/*`, whystudy `users/{uid}/*` 하위 컬렉션과 `bank`/`figs`/`figures`, whyhot `keywordReactions`/`dailyTrends`/`searchEvents`.
- **게시하는 규칙 파일은 `firebase/firestore.rules` 하나뿐**이다. 앱 폴더의 `firestore.rules`는 참고용이고 게시하면 안 된다(게시는 프로젝트 전체 규칙을 통째로 교체한다).
- 규칙을 바꾸면 **`firebase/test/rules.test.js`에 시나리오를 추가하고** `cd firebase/test && npm test`로 에뮬레이터 테스트를 돌린다(Java 필요).
- 서버 코드의 `firebase-admin`은 **13.x만** 쓴다. 14.x는 ESM 전용 `jose`를 끌어와서 Vercel 런타임에서 `ERR_REQUIRE_ESM`으로 죽는다.

### 로그인은 SSO (`apps/auth`)
- 세션 쿠키 `why_session`(`Domain=.eunupark.com`) → 각 앱이 `auth.eunupark.com/client.js`의 `fetchSession()`으로 확인 → `signInWithCustomToken`.
- 커스텀 토큰 사용자는 Firebase `User`에 이름/이메일이 **없다**. 세션 프로필(`user.name/email/picture`)을 합쳐서 쓴다. 이메일 기반 규칙은 `sso_email`/`sso_email_verified` 클레임을 쓴다.
- Firebase가 저장된 로그인을 복원하기 전에 비교하지 않는다: `await auth.authStateReady()` 후에 세션과 맞춘다.
- `fetchSession()`의 `{error:true}`(서버 장애)는 **로그아웃이 아니다**. 이때 기존 로그인 상태를 건드리지 않는다.
- return URL은 `*.eunupark.com`만(`apps/auth/lib/returnUrl.js`). 다른 도메인은 `EXTRA_ALLOWED_DOMAINS`에 정확한 호스트로 등록하고 코드 교환(`/api/authorize`, `/api/exchange`)으로만 연동한다. 토큰을 URL에 싣지 않는다.
- 개발 서버(`import.meta.env.DEV`)와 `*.eunupark.com`이 아닌 호스트에서는 SSO를 끄고 기존 팝업 로그인을 쓴다.

### 비밀값
- 서비스 계정 키, API 키는 저장소에 넣지 않는다. Vercel 환경변수에만 둔다(`.claude/hooks/guard-git.sh`가 커밋을 막는다).
- Firebase **웹** API 키(`AIza…`)는 공개 값이라 코드에 있어도 된다.
- Vercel에서 **Sensitive로 가려진 값을 복사해 붙여넣지 않는다**(점 `•`이 그대로 들어가서 키가 깨진 적이 있다).
- whystudy의 문제 은행 `bank*.json`은 College Board 콘텐츠라 절대 커밋하지 않는다.

### 공통 디자인 (`packages/wae-ui`)
- 모든 앱이 같은 규격을 쓴다: 배경 `#fafafa`, 영어 Inter·한글 Asta Sans(Google Fonts), 왼쪽 위 EP 배너 로고(Montserrat 900: 검정 "EP" + 앱 색 리본에 흰 대문자 앱 이름, Why 없음. CSS `.w-logo` 가 그린다, 리본만: `.w-no-ep`), 오른쪽 위 아바타만(이름 없음, 누르면 메뉴 + `Sign out`), 로그인 전에는 로그인 게이트(eunupark.com 메인·Games 제외. Games 는 로그인 없이 플레이하고 오른쪽 위 Sign in 버튼, 파티·랭크 동기화만 로그인 필요. whydiary 는 로그인 전에도 피드를 보여 주고 오른쪽 위 Sign in 버튼, 더 읽기·좋아요·댓글·쓰기에서 로그인 창), 작성 `+` 는 오른쪽 아래 고정. 이모지와 지나친 안내 문구는 쓰지 않는다.
- 정본은 `packages/wae-ui/wae.css`(토큰·부품)와 `wae-shell.js`(정적 앱용 로고·프로필·게이트·+버튼). **앱 안의 `wae/` 복사본은 직접 고치지 말고** 정본을 고친 뒤 `scripts/sync-ui.sh` 를 돌린다(`check.sh` 가 다르면 실패). 앱 폴더만 배포되므로 앱 밖 파일을 직접 불러오지 않는다.
- 탭 아이콘은 앱 색 리본(왼쪽 ◀ 끝, 오른쪽 제비꼬리, EP 배너의 앱 리본 조각) + 큰 흰 글자 하나(표시 이름의 첫 글자: MEMO→M, WHYHOT→W), Montserrat Black(`scripts/fonts/Montserrat-Black.woff2`). 메인·로그인은 검정 리본에 E. 손으로 그리지 말고 `python3 scripts/make-icons.py`(앱 목록·색은 스크립트 안)로 `favicon.svg`·`apple-touch-icon.png`·`scripts/avatars/<앱>.png` 를 만든다. avatars 가 바뀌어 `main` 에 푸시되면 `.github/workflows/avatars.yml` 이 Vercel 프로젝트 아이콘을 바꾼다(배포 한도와 무관).
- **공통 설정**: 프로필 메뉴의 Settings → `eunupark.com/settings`(`apps/services/settings.html`). 언어(English/한국어)를 고르면 계정(`wae_prefs/{uid}`, auth `POST /api/prefs`, `/api/session` 의 `user.prefs`)과 `wae_lang` 쿠키(`Domain=.eunupark.com`, JS 에서 읽음)에 저장되고, 세션 확인 시 계정 값이 이긴다(`client.js` 의 `getPrefs/setPrefs/onPrefs`, 바뀌면 `wae:prefs` 이벤트). 공통 문구(메뉴·게이트·정지 안내)는 `packages/wae-ui/wae-lang.js`(`t()`, `waeLang()`, `onWaeLang()`)를 쓴다. 언어 전환이 있는 앱(hot·pin·invest)은 공통 설정을 고른 적 있으면 그 값으로 시작하고 이벤트를 따른다. 나머지 앱 본문은 아직 번역 안 됨. 다크 모드는 아직 없음(설정 페이지에 Coming soon!). 앱이 메뉴에 "Settings" 항목을 넘기면 공통 Settings 와 겹쳐서 빠진다.
- React 앱(hot, study, home)은 같은 클래스(`.w-logo`, `.w-avatar`, `.w-menu`, `.w-gate`, `.w-fab` …)를 쓰는 자체 컴포넌트를 둔다. 앱 색은 `--w-app` 으로 준다.
- 테스트는 이름 대신 아바타 이니셜·게이트로 로그인 상태를 본다(`tests/sso/ui.cjs`). `SHOT=<폴더> node tests/sso/run.cjs` 로 주요 화면 스크린샷을 찍을 수 있다.

## 작업 방식
- 작업이 끝나고 `scripts/check.sh` 가 통과하면 **허락을 따로 묻지 말고 바로 `main`에 푸시한다**(브랜치를 쌓아 두지 않는다. 사용자가 정한 방식). 브랜치를 쓴 경우에도 검사 후 바로 `main`에 합치고 그 브랜치는 지운다.
- **푸시 전에 `scripts/check.sh`** (hook이 자동으로 돌리고, 실패하면 푸시를 막는다). 크게 바꿨으면 `scripts/check.sh --full`(규칙 테스트 + React 앱 빌드).
- 로그인 흐름을 바꾸면 `tests/sso`의 브라우저 테스트(Playwright, 가짜 인증 서버 응답 + Firebase API 응답)를 돌리고, 새 동작이면 시나리오를 추가한다. 새 앱은 `tests/sso/<app>.cjs`와 `run.cjs`의 `APPS`에 추가한다. 확인하지 못한 것은 "확인하지 못했다"고 말한다.
- 의존성은 Dependabot(`.github/dependabot.yml`)이 PR로 올린다. CI가 초록색일 때만 머지한다. `firebase-admin` 메이저 업데이트는 막아 두었다.
- **배포는 GitHub Actions(`.github/workflows/deploy.yml`)가 한다.** `main`에 푸시되면 바뀐 `apps/<앱>` 폴더만 골라 그 Vercel 프로젝트에만 `vercel deploy --prod` 한다. Vercel의 Git 자동 배포는 모든 앱 `vercel.json`의 `"git": {"deploymentEnabled": false}`로 꺼 두었다(모노레포라 푸시 한 번에 프로젝트 12개가 배포를 시도해 Hobby의 하루 배포 한도를 다 써 버렸다). 이 설정을 되돌리지 않는다.
  - 저장소 Secret `VERCEL_TOKEN`(eunupark 팀 범위)이 필요하다. 앱 폴더 → 프로젝트 이름 표는 `deploy.yml` 안에 있다. 새 앱을 추가하면 표에 넣는다.
  - 다시 배포: Actions → deploy → Run workflow → `apps`에 `diary memo`처럼 폴더 이름(또는 `all`).
  - 앱 밖의 파일(예: `apps/auth/public/client.js`)에 기대는 빌드를 새로 만들면, 그 파일이 바뀔 때도 배포되도록 `deploy.yml`의 앱 고르기를 다시 본다.
  - `ignoreCommand`는 그대로 둔다(0 건너뜀·1 빌드, 다른 코드는 배포 실패. 얕은 클론이라 `git cat-file -e` 확인 후 `|| false`).
- 새 앱을 추가하거나 기존 앱을 SSO/통합 Firebase로 옮길 때는 `.claude/skills/new-app` 스킬을 따른다.
- 원본(옛) 저장소에서 코드를 가져올 때는 **모든 브랜치**를 확인한다(기본 브랜치만 가져와서 최신 버전이 빠진 적이 있다).

## 명령
```bash
scripts/check.sh            # 빠른 검사 (인증 서버 테스트, 정적 JS 문법, 규칙 변경 시 규칙 테스트)
scripts/check.sh --full     # 전체 검사 (+ 규칙 테스트, hot/home/study 빌드, SSO 브라우저 테스트)
node tests/sso/run.cjs home # SSO 브라우저 테스트 일부만 (hot/home/study 는 먼저 빌드)
cd apps/auth && npm test    # 인증 서버 단위 테스트
cd firebase/test && npm test  # Firestore 규칙 테스트 (에뮬레이터, Java 필요)
```

## 관리자 (admin.eunupark.com)
- 관리자: 코드에 고정된 `tcoaep@gmail.com`(`apps/auth/lib/members.js` 의 `DEFAULT_ADMINS`) + 환경변수 `ADMIN_EMAILS`(쉼표 구분). 이메일이 **검증된** 경우만. Firestore 규칙(`waeAdmin()`)에도 같은 이메일이 있으니 관리자를 바꾸면 둘 다 고친다.
- `apps/admin`(도메인 admin.eunupark.com, Vercel 프로젝트는 Root Directory `apps/admin` 으로 새로 만들 것): `/manage`, `/plan`(상단 메뉴 Manage / Plan). SSO 로그인, 관리자 아니면 막는다. `apps/services` 의 `/admin` 은 여기로 리다이렉트한다.
  - Manage: `GET auth.eunupark.com/api/members`(가입자 목록: Firebase Auth 사용자 + `wae_members` 기록) + `POST /api/memberStatus`(정지·밴·해제). 둘 다 관리자만, `admin.eunupark.com` Origin 에서만 읽을 수 있다(`apps/auth/lib/config.js` 의 `adminOrigins`).
  - Plan: 서비스 구조 트리 + 서비스 표(`apps/admin/editor/`, iframe 편집기). 저장은 Firestore `wae_plan/main`(관리자만). 저장할 때 링크·색이 정해진 서비스만 `pub` 필드([{n,u,c}])에 같이 넣고, 메인(`apps/services/app.js`)은 `auth.eunupark.com/api/services` 로 그 목록만 받아 태그를 그린다(못 받으면 `data.js`). 표의 칸에는 Public 버튼(링크 아이콘, `pub`)과 Private 버튼(자물쇠, `priv`)이 있다. Private 서비스는 `/api/services?private=1` 이 서버에서 관리자 세션 쿠키를 확인했을 때만 내려가고(아니면 빈 목록, no-store), 메인에서는 줄무늬 태그로 보인다. Public/Private 은 서로 배타적이다. 링크는 이름으로 정해진다: `<이름 소문자>.eunupark.com`. 처음엔 예전 WhyMemo 의 `users/{uid}/memos/wae-tree` 를 가져온다.
- 정지/밴: `wae_members/{uid}` 의 `status`('banned'|'suspended')·`reason`·`until`(ms). 제한이 걸리면 `/api/session` 이 `user:null, blocked:{status,reason,until}` 을 주고 `client.js` 가 모든 서비스 위에 사유 안내 화면을 덮는다. 로그인(`sessionLogin`)·코드 교환(`exchange`)도 막는다. 제한을 걸 때 그 사람의 refresh token 도 폐기한다. 관리자 자신과 다른 관리자는 제한할 수 없다.
- 프로필 메뉴(공통 `wae-shell.js`, React 앱은 자체 컴포넌트): Settings(`eunupark.com/settings`), Sign out, 그리고 관리자에게만 맨 아래 빨간 Admin(`admin.eunupark.com`). 관리자 여부는 `/api/session` 의 `user.admin`(`window.__waeUser`)에서 온다.

- 서비스 도메인은 앞에 why 가 없는 `<앱>.eunupark.com`(whyhot 만 예외). `.github/workflows/domains.yml` 이 각 Vercel 프로젝트에 붙인다. 옛 `why<앱>.` 도메인도 남아 있다.

## 아직 안 된 것
- whyconnect의 Cloud Storage(사진·영상 업로드)는 Blaze 요금제 전환 전까지 꺼져 있다(`apps/connect/public/firebase-config.js`의 `storageEnabled`).
