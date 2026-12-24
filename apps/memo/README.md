# Memo

구글 독스처럼 바로 글을 쓰는 문서형 메모 앱. 정적 HTML(`index.html`) 단일 파일.

- 문서는 contenteditable 하나(`#doc`). 글상자 없음. 왼쪽 메뉴(아이콘만)로 사진·도형·다이어그램·표·그래프·영상·소리를 커서가 있는 줄 다음에 넣고, 개체는 한 줄을 통째로 차지한다(정렬 왼쪽·가운데·오른쪽, 오른쪽 아래 점으로 크기 조절).
- 표는 문서 안의 진짜 `<table class="tbl">`(칸에서 Tab = 다음 칸, 마지막 칸이면 새 행). 나머지 개체는 `<div class="blk" data-o="{json}">` 로 저장하고 열 때 다시 그린다.
- 옛 자유 배치 메모(`objs`)는 열 때 위→아래 순서로 문서로 바뀐다(연결선은 없어짐). Firestore 문서는 `doc`(HTML)·`v:2`, `data` 는 `'[]'`.

- 저장: 비로그인은 브라우저 localStorage, 로그인 시 Firebase Firestore(`users/{uid}/memos/{id}`)로 기기 간 동기화
- Firebase 프로젝트: whyhot-60910 (설정은 auth.eunupark.com `/api/config` 에서 받음)
- 한계: 메모 1개가 약 900KB를 넘으면 동기화 제외(사진/영상은 추후 Firebase Storage 필요)

- 예전 "트리 다이어그램" 메모(`kind:'tree'`)는 WAE 관리자 화면의 Plan(admin.eunupark.com/plan)으로 옮겼다. 메모 앱은 그런 문서를 건드리지 않고 목록에서 숨긴다.
