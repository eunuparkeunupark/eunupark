# WhyStudy

SAT practice-test builder built on top of the College Board Question Bank.

- `tools/parse_qb.py`: converts Question Bank PDF exports into `bank.json`
  ```
  python3 -I tools/parse_qb.py bank.json export1.pdf export2.pdf ...
  ```
  It merges into an existing `bank.json` when there is one. Upload the result in the app under 문제 가져오기 (Import questions).
- `app/`: Vite + React web app. With no Firebase env vars it runs in local mode (IndexedDB).
- Firebase: set these env vars, then paste `firestore.rules` into the Firestore console.
  `VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_STORAGE_BUCKET, VITE_FIREBASE_MESSAGING_SENDER_ID, VITE_FIREBASE_APP_ID, VITE_ALLOWED_EMAILS`

Do not commit question data (`*.json` banks). It is College Board content.
