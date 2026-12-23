---
paths:
  - "apps/memo/**"
---

# memo (`apps/memo`, memo.eunupark.com (옛 whymemo. 도 연결됨))

- 정적 단일 HTML. 구글 독스식 문서(`#doc` contenteditable, 글상자 없음), 왼쪽 아이콘 메뉴로 넣은 개체(사진·도형·다이어그램·그래프·영상·소리 = `.blk` `data-o` JSON, 표 = 진짜 `table.tbl`)는 한 줄을 통째로 차지.
- Firestore `doc`·`v:2`, 옛 자유 배치 `objs` 는 열 때 문서로 바꿈
