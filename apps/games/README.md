# WhyGames

A collection of small browser games. Open `index.html` (or the GitHub Pages site) to pick a game.

## Games

### Badminton (`badminton/`)
3D badminton in a single HTML file (Three.js r128 from cdnjs). Play against an AI, practice, or run drills. Keyboard and mouse.

| Input | Action |
|---|---|
| WASD / arrows | Move |
| Mouse | Aim |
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

### Cam mode (stand up and play with your webcam)
Press **C** (or the Cam button) and allow the camera. A mirrored preview appears bottom-right.

1. **Step out of the frame** for a moment while it learns the empty room (a countdown shows), then **stand straight** in the middle. It says "LEAN to move · SWING to hit" when ready. Click the cam card to calibrate again.
2. **Lean to move**: lean forward, back, left or right and your player goes that way. Standing straight stops. A small cross on the card shows your lean.
3. **Swing to hit**: swing your arm like a racket. Down = spike, up = lift, a sideways swing hits and aims the way it went. Faster = stronger. It also serves.
- Settings: Cam lean move (On/Off), Cam lean sensitivity and Cam sensitivity (Low / Normal / High). Keys and the touch pad still work and win while you press them.
- It compares frames of the video (no model): keep the background still and well lit, show your upper body, and keep other people out of view. Forward/back lean is judged from how big you look, so it is rougher than left/right. The video is analysed on your device and never uploaded.
- Needs https or localhost. It does not work in the Claude artifact preview.

### Touch controls (phones, tablets, or a mouse)
Shown automatically on touch devices. Settings > Touch controls: Auto / On / Off (On also works with a mouse).

- **Left cross pad**: move. 8 directions, with extra-wide zones for straight forward, back, left and right.
- **HIT**: hold to charge (longer = stronger), release to hit. Slide it toward L or R to aim.
- **Strike / Upper**: tap to turn the next HIT into a spike or a lift. It returns to HIT after one shot. Tap again to cancel.
- **Jump**: tap to jump, double-tap to lunge (same as pressing Space once or twice).
- First-person view: drag an empty part of the screen to look around, tap it to face forward.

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

## Adding a game
Create a folder with an `index.html`, then add a card to the root `index.html`.
