# EPVIDEO

Browser video editor at video.eunupark.com. Single static `index.html`, no build step. Requires sign-in (WAE SSO).

- **Home**: New (16:9 2560×1440, 16:9 1920×1080, 9:16 1080×1920, 4:3 1440×1080, Custom), Record (saved projects), Upload `.EPVD` (not yet — shown as Soon).
- **Editor**: top bar toggles Timeline / Preview / Properties / Files. Color tracks with text, image, video and audio clips: drag files from the Files panel (or the OS) onto a track, double-click a lane for a text clip, drag to move, drag edges to trim, `S` split, `Ctrl+D` duplicate, `Delete`, `Ctrl+Z` / `Ctrl+Shift+Z`, `Space` play, `Ctrl+wheel` zoom. Properties: 위치 / 크기 / 밝기 / 채도 / 투명 / 볼륨 + text options, and presets.
- **Files**: opens a folder on the computer (File System Access API, Chrome/Edge; the folder is remembered). Other browsers use Add files.
- **Storage**: project (timeline JSON) in Firestore `video_users/{uid}/projects/{id}`. Media files never leave the device: a copy is kept in this browser's IndexedDB (`epvideo`) so projects reopen; on another device the clips show as missing until relinked. Outside `*.eunupark.com` (local dev) projects are saved in localStorage.
- **Export**: MP4 rendered frame by frame with WebCodecs (H.264, falls back to VP9/AV1 in MP4; AAC or Opus audio) and `vendor/mp4-muxer.js` (MIT). Without WebCodecs it records in real time with MediaRecorder (MP4 or WebM).
