// Service map. n = name, s = alternative, m = memo, u = link URL, c = logo color.
// A service with both u and c shows as a colored logo + link on the public page.
const COLS = 5;
const BOARD = {
  left: [
    { id: 'core', name: 'Core', color: '#efefef', items: [
      { n: 'Why', m: '치면 다림' },
      { n: 'AI', s: 'ChatGPT/Claude', m: 'API / Model' },
      { n: 'Routine', m: '뭐하면 뭐하게 연동' },
      { n: 'Home', m: 'Smart Wallpaper\nApps, Usage' },
      { n: 'Theme', m: '모든 서비스 디자인\n색 테마로\n유동적으로 관리' } ] },
    { id: 'discover', name: 'Discover', color: '#fbe9e6', items: [
      { n: 'WhyHot', u: 'https://whyhot.net', c: '#d9523b', m: '트렌드 검색' },
      { n: 'Search', s: 'Google', m: 'People / Place\n핵심만 정리' },
      { n: 'News', s: 'Google News' },
      { n: 'Poll', s: 'Google Forms' },
      { n: 'Review', m: 'Place\nBook / Music' } ] },
    { id: 'learn', name: 'Learn', color: '#e4f2e3', items: [
      { n: 'Study', u: 'https://study.eunupark.com', c: '#ffca18', s: 'Khan Academy', m: '온라인강의,\n전문지식\n수학, 영어' },
      { n: 'Class', s: 'Google Classroom', m: '반이나 수업같은거\n진행공간' },
      { n: 'Learn', m: 'Hobby\n낚시, 종이접기' },
      { n: 'Ask', s: 'Quora, 지식in' } ] },
    { id: 'create', name: 'Create', color: '#ece9fb', items: [
      { n: 'Edit', s: 'Lightroom', m: 'AI 색보정', u: 'https://imageedit.eunupark.com', c: '#7b52c4' },
      { n: 'Cut', s: 'Capcut + Davinci', m: 'AI 컷편집\nAI 자막' },
      { n: 'Compose', s: 'FL studio', m: '음악 편집', u: 'https://music.eunupark.com', c: '#5b3fd6' },
      { n: 'Slides', s: 'Google Slides' },
      { n: 'Docs', s: 'Google Docs' } ] },
    { id: 'media', name: 'Media', color: '#f8ecd6', items: [
      { n: 'Blog', s: 'Naver Blog', m: '일기, 블로그\n사진 영상 글\n유기적으로 배치' },
      { n: 'Photo', s: 'Pinterest' },
      { n: 'Video', s: 'Youtube' },
      { n: 'Music', s: 'Spotify', m: '모인 음악 갤러리\n외부 음악' } ] },
    { id: 'manage', name: 'Manage', color: '#e3eefa', items: [
      { n: 'Memo', u: 'https://memo.eunupark.com', c: '#679acc', s: 'Google Keep', m: 'Memo' },
      { n: 'Drive', m: 'Files' },
      { n: 'Calendar', s: 'Samsung', m: '날짜보기' },
      { n: 'Todo', m: 'Managing Habit\nTodo' } ] }
  ],
  right: [
    { id: 'people', name: 'People', color: '#e3eefa', items: [
      { n: 'People', s: 'Facebook', m: '사람검색\n친구 관리' },
      { n: 'Message', s: 'DM, Kakaotalk', m: 'Call' },
      { n: 'Meet', m: '만난 사람들 다\n보여줌' },
      { n: 'Group', s: 'band', m: 'Club\nParty Members' } ] },
    { id: 'community', name: 'Community', color: '#fbe9e6', items: [
      { n: 'Connect', u: 'https://connect.eunupark.com', c: '#79a6b0', s: 'Instagram', m: '사람과 사람을 잇는 곳' },
      { n: 'Diary', u: 'https://diary.eunupark.com', c: '#3f7f95', m: '일기' },
      { n: 'Community', s: 'Reddit, DC inside' },
      { n: 'Work', s: 'Linkedin' } ] },
    { id: 'place', name: 'Place', color: '#d3e5e1', items: [
      { n: 'Map', s: 'Google Maps' },
      { n: 'Food', m: '맛집\nReview /\nBooking' },
      { n: 'Place', m: '장소 검색\nReview /\nBooking' },
      { n: 'Travel', m: 'AI 맞춤 여행 계획' } ] },
    { id: 'life', name: 'Life', color: '#f8ecd6', items: [
      { n: 'Fitness', m: '운동\nAI 맞춤 루틴' },
      { n: 'Games', u: 'https://games.eunupark.com', c: '#b451de', s: 'Roblox', m: '게임' } ] },
    { id: 'shop', name: 'Shop', color: '#fbe4e4', items: [
      { n: 'Buy', s: 'Amazon', m: 'Shop' },
      { n: 'Book', s: 'Amazon Kindle', m: 'E book\n현실 책\n전용 리더 기기' },
      { n: 'Deal', s: 'FB Marketplace' },
      { n: 'Wear', m: '옷 피팅 AI' } ] },
    { id: 'money', name: 'Money', color: '#ece9fb', items: [
      { n: 'Invest', u: 'https://invest.eunupark.com', c: '#6cc373', s: 'Yahoo Finance', m: '투자 정보' },
      { n: 'Budget', m: '지출액\n가계부 작성, 관리' },
      { n: 'Pay', s: 'Apple Pay' },
      { n: 'Collect', m: 'Data 수집한거\nPay\n수집 Data 거래' } ] }
  ]
};
