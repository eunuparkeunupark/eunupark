# WhyGames

A collection of small browser games. Open `index.html` (or the GitHub Pages site) to pick a game.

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
| C | Cam mode on/off (see below) |
| H / Esc | Controls / pause |

### Cam mode (swing your hand in front of the webcam)
The camera starts by itself when a game starts (the browser asks for permission). Press **C** to switch it off or on. A mirrored preview appears bottom-right.

- **Palm tracking**: MediaPipe Hand Landmarker (`@mediapipe/tasks-vision` 1.1.1 from jsDelivr, model in `badminton/models/hand_landmarker.task`) finds your hand. A red dot sits on your palm and the hand skeleton is drawn over the preview. If the tracker cannot load, it falls back to basic motion tracking ("BASIC TRACKING").
- **Swing**: the palm's path is measured in hand-sizes, so distance from the camera does not matter. A quick stroke of at least about two hand-lengths is a swing. Down = spike, up = lift, sideways = a hit aimed that way. Faster = stronger. If the hand blurs and disappears mid-swing, the swing is finished from the path so far. Slow movement and holding still do nothing.
- **Your player moves by itself** (Settings > Cam auto-move). Keys and the touch pad still win while you press them.
- **Settings > Camera**: live preview with the palm dot and the last swing ("Last swing: SPIKE · 72% · left"), a camera picker when the device has more than one camera, racket hand (Auto / Right / Left), Cam on when a game starts, Cam auto-move, Cam sensitivity.
- The video is analysed on your device and never uploaded. Needs https or localhost.

### Touch controls (phones, tablets, or a mouse)
Shown automatically on touch devices. Settings > Touch controls: Auto / On / Off (On also works with a mouse).

- **Left cross pad**: move. 8 directions, with extra-wide zones for straight forward, back, left and right.
- **HIT**: a short pill. Hold to charge (longer = stronger), release to hit. Slide it toward L or R to aim.
- **Strike / Upper**: tap to turn the next HIT into a spike or a lift. It returns to HIT after one shot. Tap again to cancel.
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

Mobile: left joystick, swipe the big JAB button left/right to punch; Upper / Kick / Slip switch what it does; Guard (double-tap = dash).
When the special gauge is full, your next hook becomes the special.

**Party (online 1v1)**: create or join a party from the WhyGames menu (the party button next to your avatar). The leader opens Boxing, the friend taps the banner, and the leader presses START for a 3-minute match (KO or higher HP wins). Peer-to-peer over WebRTC via PeerJS (public broker), with the hub party code as the room id; some strict networks/NATs may block the direct connection.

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

**Lobby and party.** The lobby shows your Google profile name and photo, your record and rank, and the menu: Practice and PLAY, plus Records, Analytics, Plan, Training, Season, Settings and Roster. Parties are made and joined in the WhyGames menu (up to 3 players). The host opens Basketball, picks 3v3 or Practice co-op and presses PLAY. Everyone plays on the same team, each controlling their own player with the usual controls, while the host's browser runs the game and streams it to the others. The hub party code is the room code; connections go through PeerJS (WebRTC) with MQTT relay brokers as a fallback.

## Shared login + party (hub only)
Login and parties live in the WhyGames menu, not in each game. Backend: Firebase (Google Auth + Firestore).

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
- **Games**: category pills (Sports, Fantasy) and a card per game with your tier and trophies (`Bronze 0 🏆` ... `Master 2500+ 🏆`).
- **Character**: your 3D avatar (drag to turn) and per-game ranks. **Customize** edits skin color, hair style/color (Bald, Afro, Skin Head, Long Hair) and shirt style/color (None, T-Shirts, Tank top, Long Shirts, Suit).
- **Friends**: make or join a party.

Character and trophies are stored in Firestore `users/{uid}` when signed in (in the browser when signed out, carried over on first sign-in).
Games report results with `WhyProfile.reportResult(gameId, win)`: +30 trophies for a win, -15 for a loss.
`shared/character.js` builds the customized avatar (three 0.160 ES module) so games can reuse it.

Character models: "Animated Men" by Quaternius (CC0), converted to GLB in `assets/character/`.

### Service War (`servicewar/`) — Fantasy
3D team shooter with hero skills (Overwatch × LoL style). Flat arena, bots only for now (Practice, 1v1, 2v2, 5v5). Only **WhyStudy** is playable (enemy HP bars are hidden; enemies flash red when hit); the other heroes are shown as "Coming soon". Win/loss goes to WhyGames trophies (`servicewar`).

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

## Adding a game
Create a folder with an `index.html`, then add a card to the root `index.html`.
