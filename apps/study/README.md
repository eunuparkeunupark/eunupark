# Study

SAT practice-test builder built on top of the College Board Question Bank.

- `tools/parse_qb.py`: converts Question Bank PDF exports into `bank.json`
  ```
  python3 -I tools/parse_qb.py bank.json export1.pdf export2.pdf ...
  ```
  It merges into an existing `bank.json` when there is one. Upload the result in the app under 문제 가져오기 (Import questions).
- `src/`, `index.html`, `vite.config.ts` …: Vite + React web app (this folder is the app root; Vercel Root Directory = `apps/study`). API function: `api/ai.js`. With no Firebase env vars it runs in local mode (IndexedDB).
- Firebase: the shared project `whyhot-60910` is the default (`src/lib/config.ts`); rules are in the repo's `firebase/firestore.rules`. Env vars override it:
  `VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_STORAGE_BUCKET, VITE_FIREBASE_MESSAGING_SENDER_ID, VITE_FIREBASE_APP_ID, VITE_ALLOWED_EMAILS`

- `tools/parse_math.py`: Math PDFs → bank JSON. Equations are vector drawings, so question/choices/rationale are rendered as images.
  ```
  python3 -I tools/parse_math.py bank-math.json math1.pdf math2.pdf ...
  ```
- `tools/validate_bank.py`: checks an R&W bank against its PDFs. `tools/build_vocab_data.py`: extracts the word lists (SAT vocab, math terms, transitions) into `public/vocab/data.json`.

Do not commit question data (`*.json` banks). It is College Board content.

