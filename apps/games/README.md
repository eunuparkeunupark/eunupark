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
| C | Line challenge after a close call (2 per match) |
| H / Esc | Controls / pause |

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

**Lobby and party.** The lobby shows your profile (click the name to rename it), your record and rank, and the menu: Join Party, Make Party, Practice and PLAY, plus Records, Analytics, Plan, Training, Season, Settings and Roster. Make Party creates a 6-digit code; friends enter it under Join Party (up to 3 players). The host picks 3v3 or Practice co-op and presses PLAY. Everyone plays on the same team, each controlling their own player with the usual controls, while the host's browser runs the game and streams it to the others. Connections go through PeerJS (loaded from jsDelivr, public cloud broker, WebRTC). If PeerJS cannot load, the party falls back to browser tabs on the same device (BroadcastChannel).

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
