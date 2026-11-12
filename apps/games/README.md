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

## Adding a game
Create a folder with an `index.html`, then add a card to the root `index.html`.
