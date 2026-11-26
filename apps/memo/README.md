# WhyMemo

도형·이미지·표·다이어그램·그래프를 자유 배치하는 카드형 메모 앱. 정적 HTML(`index.html`) 단일 파일.

- 저장: 비로그인은 브라우저 localStorage, Google 로그인 시 Firebase Firestore(`users/{uid}/memos/{id}`)로 기기 간 동기화
- Firebase 프로젝트: whymemo-a3d5b (설정 값은 `index.html` 하단 module script)
- 한계: 메모 1개가 약 900KB를 넘으면 동기화 제외(사진/영상은 추후 Firebase Storage 필요)

- 메모 형태: 일반(캔버스) / 트리 다이어그램. 트리 메모는 `tree/`(iframe 편집기: 트리 + 서비스 표)가 편집하고 `kind:'tree'`, `tree`(상태 JSON)로 같은 메모 문서에 저장된다. `wae-tree` 메모(Wae 전체 트리 + 서비스 표)가 계정마다 한 번 등록된다.
