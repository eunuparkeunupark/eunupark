# WhyMemo

도형·이미지·표·다이어그램·그래프를 자유 배치하는 카드형 메모 앱. 정적 HTML(`index.html`) 단일 파일.

- 저장: 비로그인은 브라우저 localStorage, Google 로그인 시 Firebase Firestore(`users/{uid}/memos/{id}`)로 기기 간 동기화
- Firebase 프로젝트: whymemo-a3d5b (설정 값은 `index.html` 하단 module script)
- 한계: 메모 1개가 약 900KB를 넘으면 동기화 제외(사진/영상은 추후 Firebase Storage 필요)

- 예전 "트리 다이어그램" 메모(`kind:'tree'`)는 WAE 관리자 화면의 Plan(why.eunupark.com/admin/plan)으로 옮겼다. 메모 앱은 그런 문서를 건드리지 않고 목록에서 숨긴다.
