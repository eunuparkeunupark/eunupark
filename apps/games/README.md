# Games

A collection of small browser games. Open `index.html` (or the GitHub Pages site) to pick a game.

The hub (`index.html`, `GAMES` list) shows only Swarm, Village, Liar and World (a link to world.eunupark.com, thumbnail `assets/world.jpg`). The other games have `hidden: true`: they are left out of the list and the Character ranks, but their folders still open by URL. Category pills with no visible game are hidden.

## Games

### Badminton (`badminton/`)
3D badminton in a single HTML file (Three.js r128 from cdnjs). Play against an AI, practice, or run drills. Keyboard and mouse.

| Input | Action |
|---|---|
| WASD / arrows | Move |
| Mouse | Aim |
| PLAY | Pick the opponent level, then the match starts |
| Hold click, release | Charge power, then hit (ring shows power; green circle = predicted landing) |
| Click | Auto shot by height: lift, drive, clear, net kill |
| Shift + click | Spike (smash) |
| Z + click | Lift |
| X + click | Drop shot |
| Space / Space twice | Jump / lunge |
| F | Sprint |
| Scroll or V | Switch view: court, side, first person |
| Right mouse drag | Look around in first person (R to reset) |
| L | Line challenge after a close call (2 per match) |
| H / Esc | Controls / pause |

### 1v1 Local (one phone, two players)
Lobby > **1v1 Local**. The screen is split: the bottom half is player 1, the top half (turned upside down) is player 2. Each side has its own pad, HIT and Jump, and its own score bar, so both can play at the same time. Same gestures as the touch controls below. Pause and full screen sit in the middle strip. Local matches are not saved to Records. No keyboard for player 2 yet.

### Touch controls (phones, tablets, or a mouse)
Shown automatically on touch devices. Settings > Touch controls: Auto / On / Off (On also works with a mouse).

- **Left cross pad**: move. 8 directions, with extra-wide zones for straight forward, back, left and right.
- **HIT** (one button): just tap = a soft shot, hold about 30% = a normal shot, hold until the ring fills (label turns **STRIKE**, orange) = spike. Push the knob up = **UPPER** (lift), push it down = **STRIKE** right away. Slide toward L or R to aim. The label returns to HIT after each shot.
- **Jump**: tap to jump, double-tap to lunge (same as pressing Space once or twice).
- First-person view: drag an empty part of the screen to look around, tap it to face forward.
- **Full screen**: the button next to your avatar in the lobby (and next to Pause in a game) goes full screen and asks for landscape. iPhone Safari cannot do this, so add the page to your Home Screen and open it from there.
- The game starts in first person (change it in Settings > Starting view).

### Party (online 1v1)
The lobby follows the boxing game's layout: name and record top-left, text menu on the right, small links bottom-left.

- **Make Party** creates a 6-digit code. You are the host (crown). Share the code.
- **Join Party** takes the code. Up to 2 players per party.
- The host presses **PLAY** to start a 1v1 against the party member. The guest sees "Waiting for host". With nobody in the party, PLAY is a match against the AI.
- The host runs the match and the guest sends inputs, so the guest feels the network round-trip time. Fever, replays and line challenges are off online. Pause does not stop the match.
- Connections use [PeerJS](https://peerjs.com) (WebRTC) with the free public signaling server `0.peerjs.com` and Google STUN. There is no TURN server, so a few strict networks cannot connect.
- For local testing run a PeerJS server (`npm i peer`, `PeerServer({port:9000})`) and open the page with `?peerHost=127.0.0.1&peerPort=9000`.

The fever gauge fills with good contacts and points. When full, the next spike is a killer smash.

Records, analytics and settings are stored in the browser (`localStorage`).

### Village (`village/`)
A low-poly village on an island in the sky in a single HTML file (three.js 0.160, bundled): a lobby laid out like the EP World lobby, then a walk around the island. Everything is flat-shaded geometry with plain colours (no textures apart from the name boards). Built from the Vite + TypeScript project in `village/source/` (`npm ci && npm run build:single`, then copy `dist-single/village.html` to `village/index.html` and delete `dist-single/`; `npm test` runs the tests).

- Lobby: 3D EUNUPARK / VILLAGE signs, name, character editor (31 hairstyles, 10 hair colours, skin, eye colour, and the face itself: jaw, eyes, brows, nose and lips each have kinds and sliders, with undo, reset and a random face; no clothes, everyone wears a white T-shirt and black trousers and starts with a lined-up buzz cut), Enter. `?enter` skips it.
- Character: two heads tall, a simple body with sleeved arms and mitten hands, and a handsome square-jawed face cut in flat facets like the rest of the village. It is the EP World character with a slightly smaller head (`HEAD_K` in `src/low/person.ts`), which imports `apps/world/js/low/`, so rebuild Village after changing those files.
- Island: fountain square, town hall, homes, windmill hill, pond with ducks, campfire, sheep. Around it there is nothing, just air: walk off the cliff and you fall, then drop back into the square.
- People (from EP World): signed in, everyone is on the same island with voice, chat, speech bubbles, name tags and report/block. Without signing in you walk alone. Outside `*.eunupark.com` tabs of one browser meet each other (`?name=`, `?solo`). Needs the `village_*` Firestore rules and `village_rt` Realtime Database rules to be published.
- Places (`places.ts`): shop, workshop, estate agency, armoury, storehouse, factory, farm. Only the shop is open; the others are buildings for now.
- Mine (`mine.ts`): a mountain on the north headland with a cavern inside. Stone, coal, copper, iron and gold veins: hold the button (or click) to swing, a broken vein grows back after 25 to 90 s. What you dig is yours alone; others see you swing. Needs a pickaxe.
- Shop and smith (`play/store.ts`, rules in `play/bag.ts`): the shop sells the wooden pickaxe (30), axe (20) and shovel (10) for the 60 coins you start with, and buys what you gathered. Better tools come from the smith at the armory: put a tool and a metal on his table (5 copper, iron or gold) and he makes the copper, iron or gold one, which works 2, 3 or 5 times as fast (`TIER`). There is no limit to what you carry. Kept in `localStorage` as `village.bag`.
- Five slots along the bottom: the wheel or 1–5 chooses what is in your hand (Ctrl + wheel zooms). In the E window an item goes into a slot by pressing both, by dragging, or with 1–5. A vein needs the pickaxe in hand, a tree the axe, the ground the shovel. Others see what you hold (`hd`, a number from `low/tools.ts`, over P2P and the relay only; new things go at the end of `THINGS`).
- Digging (`low/turf.ts`): the grass of one square of the ground comes off and leaves a hole with earth in it, then up to three layers of earth. Not on paths, the square, yards, the shore or the mountain. Only for you, and it grows back after 90 seconds once you have left.
- Trees (`woods.ts`): four blows with the axe fell one for 3 wood, it grows back after a minute. Leaves between you and the camera turn see-through.
- Buttons, windows and the map are cut like stones (`low/shards.css`): crooked polygons with flat facets, nothing round.
- Keys: WASD, Space jump, Shift sit / lie down, Tab view, M mic, Enter chat, click for whatever is in front of you (shop, vein, tree), E what you have, R emotes, T dances, C photo, I settings (leaving is in there), F full screen.
- Graphics (`play/gfx.ts`, settings I): presets 가볍게 / 보통 (default) / 최고 화질, or frame rate, resolution, shadows, edge smoothing one by one, and a readout. By default it draws near 60 fps on whole screen refreshes (30 in the lobby), at most about 2.6 million pixels (never under 65 %), and the shadows of everything that never moves (`still`) are drawn once and copied each frame. Anything that moves must stay out of `still`.
- Code also in `src/net/` (session, store, P2P), `src/play/` (moves, people, HUD, shop, sounds, settings) and `voice/` (audio worklets, loaded at run time).
- Code: `src/main.ts` (lobby, controls, camera), `src/low/` (`kit` flat-shaded builder, `land` island shape and collisions, `village` scene, `person` character, `title` signs, `letters` made by `scripts/make-letters.py`).
- **Set aside for now**: production (factories, crops, workers), crafting and building your own land. The code is kept in `src/main-full.ts`, `src/core/` and `src/three/` but is not bundled, and old saves (`red-border-village-*` in `localStorage`) are not touched.

| Input | Action |
|---|---|
| WASD / arrows (Shift runs), or drag the left side on a phone | Move |
| Drag, wheel | Look around, zoom |
| Space, or the jump button | Jump |

### Tribe to Nation (`tribe/`)
Survive from the Stone Age and grow a tribe into a nation. A 3D game in a single HTML file with Three.js r160 (bundled in `tribe/vendor/`, no CDN), drawn as a 3D game that looks like a flat storybook: unlit colours (sky #9FC5E8, field and tree crowns #166F3C, tiger #E69138, spear and trunks #603F24, apples #CC0000), no outlines, soft cut-out drop shadows, white round people with black afros, a cute orange tiger whose head always turns to you, and apple trees. Only the opening is built so far.

- **Solo**: you alone. **Team**: two friends follow you and wander nearby. Online team play comes later.
- First person by default: your two hands are at the bottom corners and the right one holds a spear. Scroll down to pull the camera back into third person, scroll up to return.
- A tiger roams the field. Stab it with the spear and it backs off for a few seconds. It does not attack yet.

| Input | Action |
|---|---|
| Click the screen | Lock the mouse (Esc to release) |
| Mouse | Look |
| WASD / arrows | Move |
| Space | Jump |
| Left click / F | Stab with the spear |
| 1 / 2 / 3 / 4 | Item slots, top right: tools / blocks / food / other. Press the selected slot again to list the other items of that kind you own; wheel to pick, click (or Enter) to switch, Esc to close. On touch, tap the slots and items |
| Scroll down / up | Third person / first person |
| Touch | Left side drag = move, right side drag = look, SPEAR and JUMP buttons |

### Boxing (`boxing/`)
Low-poly 3D boxing in a single HTML file (three.js 0.160 from jsDelivr). Four opponents (out-boxer, in-fighter, counter-puncher, boss brawler), 3 rounds, knockdowns and judges' scorecards. Desktop and mobile/tablet.

| Input | Action |
|---|---|
| Mouse | Look; aim up/down for head or body |
| Click | Jab (left/right button = left/right hand) |
| Hold, release | Charged hook |
| 1 + click / 2 + click | Uppercut / kick |
| Q / E, Shift | Slip left/right, duck |
| Space / Space twice | Guard / dash |
| C | Clinch (stamina 50% or less) |
| Ctrl, wheel | Switch first/third person, zoom |

**1v1 Local** (menu): split screen on one device, player 2's half is rotated 180°, each half has its own pad and buttons.

Mobile: left joystick, swipe the big JAB button left/right to punch; Upper / Kick / Slip switch what it does; Guard (double-tap = dash).
When the special gauge is full, your next hook becomes the special.

**Party (online 1v1)**: create or join a party from the Games menu (the party button next to your avatar). The leader opens Boxing, the friend taps the banner, and the leader presses START for a 3-minute match (KO or higher HP wins). Peer-to-peer over WebRTC via PeerJS (public broker), with the hub party code as the room id; some strict networks/NATs may block the direct connection.

Boxer model: "Boxer Low Poly 3D Model XD" by LowPolyFigures (Printables), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Rigged and textured for this game.

### Basketball (`basketball/`)
3D basketball in a single HTML file (Three.js r128 from cdnjs). Modes: Practice, 1v1, 3v3 and Real 5v5 with stamina and subs, plus season play and highlight replays. Keyboard and mouse.

| Input | Action |
|---|---|
| WASD / arrows | Move |
| Shift | Sprint |
| Left drag | Draw a pass (end on a teammate, or on the hoop to shoot); curve up for a lob, down for a bounce pass |
| Right drag | Draw a movement path |
| Click a player | Take control of that player (defence auto-picks the nearest) |
| 1 / 2 / 3 / 4 / 5 | Dunk / layup / floater / jump shot / step-back (on defence: steal / foul) |
| Hold 3 or 4, release | Shot timing gauge (release in the green zone) |
| Space | Jump (rebound, block); then 1-4 chains a jump dunk, layup, floater or jump shot |
| Space + 1 | Extreme dunk |
| Q W E R T | Dribble moves: spin, cross, between the legs, behind the back, hesitation |
| F | Pick and roll |
| B | Substitutions (Real 5v5) |
| Ctrl / V | Switch view (full court, half court) |
| Scroll | Zoom |
| Alt + 1-4 | Set play |
| Esc | Pause |

Progress and settings are stored in the browser (`localStorage`).

**Lobby and party.** The lobby shows your Google profile name and photo, your record and rank, and the menu: Practice and PLAY, plus Records, Analytics, Plan, Training, Season, Settings and Roster. Parties are made and joined in the Games menu (up to 3 players). The host opens Basketball, picks 3v3 or Practice co-op and presses PLAY. Everyone plays on the same team, each controlling their own player with the usual controls, while the host's browser runs the game and streams it to the others. The hub party code is the room code; connections go through PeerJS (WebRTC) with MQTT relay brokers as a fallback.

## Shared login + party (hub only)
Login and parties live in the Games menu, not in each game. Backend: Firebase (Google Auth + Firestore). There is no login gate: anyone can play right away, and the hub shows a Sign in button at the top right. Login is only needed for parties and for syncing trophies and the character to the account.

Setup once:
1. Firebase Console: create a project, enable Authentication > Google, create a Firestore database.
2. Add your Vercel domain under Authentication > Settings > Authorized domains.
3. Paste the web app config into `shared/config.js`.
4. Publish `firestore.rules`.

Each game removes its own login/party code and includes:
```html
<script src="/shared/config.js"></script>
<script src="/shared/whygames.js"></script>
```
Then use `WhyAuth.user`, `WhyAuth.userKey("records")`, `WhyParty.current`, `WhyParty.memberList()`, `WhyParty.onChange(cb)`, `WhyParty.setGame(id, "playing" | "lobby")` (host). Full API is in the header of `shared/whygames.js`.

## Hub: Games / Character / Friends
- **Games**: category pills (All, Sports, Fantasy, Party; All is the default and shows every game) and a card per game with your tier and trophies (`Bronze 0 🏆` ... `Master 2500+ 🏆`).
- **Character**: your 3D avatar (drag to turn) and per-game ranks. **Customize** edits skin color, hair style/color (Bald, Afro, Skin Head, Long Hair) and shirt style/color (None, T-Shirts, Tank top, Long Shirts, Suit).
- **Friends**: make or join a party.

Character and trophies are stored in Firestore `users/{uid}` when signed in (in the browser when signed out, carried over on first sign-in).
Games report results with `WhyProfile.reportResult(gameId, win)`: +30 trophies for a win, -15 for a loss.
The character is used in every game: Boxing (you, the AI opponents and the friend you fight in a party), Basketball (every player wears the team kit; the home team's first starter has your skin and hair) and Badminton (you and the AI).
Each game keeps its own rig for gameplay (hidden) and the character copies its pose every frame (`avatar.bindRig` / `avatar.sync` in `shared/character-core.js`, two-bone IK so hands and feet land where the game puts them).
`shared/character-core.js` works with r128 (classic script) and 0.160 (ES module via `shared/character.js`).

Character models: "Animated Men" by Quaternius (CC0), converted to GLB in `assets/character/`.

### Service War (`servicewar/`) — Fantasy
3D team shooter with hero skills (Overwatch × LoL style). Flat arena, bots only for now (Practice, 1v1, 2v2, 5v5). Only **Study** is playable (enemy HP bars are hidden; enemies flash red when hit); the other heroes are shown as "Coming soon". Win/loss goes to Games trophies (`servicewar`).

| Input | Action |
|---|---|
| WASD / Space | Move / jump |
| Left click | Power of Knowledge! — throw a book (12 damage) |
| Right click | Remind — meditate, take 80% less damage for 8 s (can't move; click again to cancel) |
| Shift | Respect of Studying — float 6 m up, then left-click 5 times: wide-area laser, 30 damage per shot (needs full gauge) |
| Ctrl or V | Third / first person |
| Esc | Pause menu |

Unlike the other games this one is a Vite + TypeScript + three.js project. Source is in `dev/servicewar/`; `servicewar/` is the built output that gets served.

```
cd dev/servicewar
npm install
npm run dev     # local dev server
npm run build   # rebuilds ../../servicewar
```
Characters: the four `Male_*.fbx` models (with animations) in `dev/servicewar/public/models/`. Balance numbers are in `src/heroes/whyStudy.ts` and `src/config.ts`.

### Liar (`liar/`) — Party
라이어게임. One phone passed around 3–10 players in order. Set the number of players (− / +) and type their names on the setup screen (blank = P1, P2 …; saved in `localStorage` `liar.players`, default 소원, 해민, 유나, 서준, 은우). The names stay on top. Single HTML file, no login, no Firebase.

1. Pick a topic: 음식, 동물, 물건, 장소, 직업, 스포츠, 영화/애니, 나라, 과일, 탈것, 전체 랜덤, or 직접 입력 (your own word list).
2. Tap the card to see your word, tap again to hide it and pass the phone on.
3. One random player is the liar and gets a different word from the same topic. The others get the same word.
4. After everyone has looked, explain the word in order, then **라이어 공개** shows the liar and both words.

It has no trophies (`solo: true` in the hub's `GAMES` list), so it is left out of the Character ranks and does not touch the party.

### Swarm (`swarm/`) — Fantasy
Pixel-style 3D tower defense in a single HTML file (three.js r128 from cdnjs). Everyone defends the same waves on their own board. Monsters walk the white road; towers go on the grey blocks, one block higher. This copy is the source of truth (it loads `shared/whygames.js` and PeerJS for party play).

Main menu:
- **START**: `1P 기록 도전` (solo record run, best stage saved in `localStorage` `swarm.best`), or **2 / 3 / 4 Players** free-for-all (1 player per team, last board standing wins).
- **PARTY**: create or join a hub party (`WhyParty`, max 4). The leader picks 2-4 players; friends take seats and AI fills the rest. Knocked-out players spectate. Online matches with 2+ humans report trophies (`WhyProfile.reportResult('swarm', win)`).
- Online sync (PeerJS id `wgswarm-<code>`): the leader runs the stage clock and the AI boards; each player simulates only their own board and sends 8 snapshots/s, relayed by the leader. Sent monsters are routed through the leader. A player who leaves is replaced by AI. ICE uses several STUN servers plus the public Open Relay TURN (for phones on mobile data); a join times out after 12 s and retries up to 8 times. The leader's START screen shows each party member as connected or still connecting, and starting while someone is still connecting needs a second tap. `?netmock=1` swaps PeerJS for a BroadcastChannel between tabs (tests).
- AI rates each option (new tower on the best free spot vs. upgrade) by damage per coin weighted by road coverage (more weight near the exit in later stages) and by skills (slow, buffed neighbours, chain), favours whatever covers the monster closest to leaking, picks Lv 4 branches, keeps an element mix, spends everything when monsters get close, and only attacks the weakest rival when its own defence is comfortable.

- Towers cost 20C and stack up to Lv 4 (upgrades 30C / 50C / 80C); selling returns exactly half of what was paid. The game clock runs at 2x tempo; the level symbol (circle, triangle, square, star) is painted on the head.
- Fire: splash + burn. Electric: chains with a short stun. Ice: splash + slow. Nature: speeds up nearby towers.
- Lv 4 branch (Lv 3 → 4 asks for one; keys 1 / 2, Esc cancels). The head star turns white or black:
  - Fire: white 불길 (burning monsters leave fire on the road), black 폭발 (burning monsters explode on death and spread fire).
  - Electric: white 낙뢰 (every 5th attack a sky bolt hits an area for 2.2x ATK), black 방전 (chain reaches 3.2 blocks and 3 more targets).
  - Ice: white 빙결 (4 hits freeze for 1 s, then 1.5 s immune; boss 8 hits), black 미끄럼 (hits push the target back).
  - Nature: white 확산 (every 10th attack buffs allies in twice the range for 3 s), black 흡수 (6% per hit to remove the monster; boss 1.5%).
- Monsters start slow and get tougher every stage on a smooth curve (HP 9.8 x1.2 per stage, speed capped at 1.6x, boss 8x HP and 6 HP leak), so there is no sudden wall. 100C start, 2C/s income, clear bonus 12+4n; 1.2 s breaks (3 s before the first wave); leaks cost about half as much HP as before. Each upgrade multiplies ATK by 1.6; tower range is 3.6 blocks (+0.22 per level).
- Ctrl looks at another player's board, where the colour buttons send that element's monster for 40C.

| Input | Action |
|---|---|
| 1-4 / colour buttons | Pick a tower (stays picked; press again to unpick) |
| Click or drag over grey blocks | Place one, or many along the drag. Leaving the grey blocks cancels it |
| Click a tower, Space (or U) | Select, upgrade |
| Esc / right click | Unpick |
| Ctrl | Next player's board |
| P | Pause |
| F / FULL button | Fullscreen (hidden where the browser has none, e.g. iPhone Safari) |

## Adding a game
Create a folder with an `index.html`, then add a card to the root `index.html`.

### Networth (`networth/`)
출생부터 80살까지 15챕터 동안 선택을 하고 최종 재산으로 AI 라이벌과 겨루는 픽셀 인생 게임. 소스는 `dev/networth/`(Vite + React + TS), `npm run build` 하면 `networth/`에 빌드 결과와 `api/networth/_spec.json`(프롬프트·스키마)이 생성된다.

- AI Director: `api/networth/{health,director,chronicle}.js`(Vercel Functions). 환경변수 `ANTHROPIC_API_KEY` 필요, `NETWORTH_PASS`(AI 사용 비밀번호, 필수. 없으면 AI 꺼짐), `NETWORTH_MODEL`(기본 claude-haiku-5-5).
- 키가 없거나 비밀번호가 틀리면 미리 짜둔 데이터만으로 로컬 Director가 진행한다.
- 자세한 내용: `dev/networth/README.md`

