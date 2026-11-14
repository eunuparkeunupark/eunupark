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

### Cam mode (swing in front of your webcam)
Press **C** (or the Cam button) and allow the camera. A mirrored preview appears bottom-right with a red dot on your moving hand. Swing your arm like a racket to hit:

- Down swing = spike, up swing = lift, other swings = automatic shot.
- Faster swing = stronger shot. Swinging left or right aims that way.
- Works for serving too. Movement and jump stay on keys or the touch pad. Settings > Cam sensitivity: Low / Normal / High.
- It tracks the biggest moving thing in view by comparing frames, so keep the background still and well lit. The video is analysed on your device and never uploaded.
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

**Party (online 1v1)**: *Make Party* gives a 6-digit code; a friend taps *Join Party* and enters it. The leader presses START for a 3-minute match (KO or higher HP wins). Peer-to-peer over WebRTC via PeerJS (public broker), so no game server is needed; some strict networks/NATs may block the direct connection.

Boxer model: "Boxer Low Poly 3D Model XD" by LowPolyFigures (Printables), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Rigged and textured for this game.

## Adding a game
Create a folder with an `index.html`, then add a card to the root `index.html`.
