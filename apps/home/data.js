// Service map. Each service: n = name, s = alternative, m = memo.
// "live" services get their logo and link on the public page.
const LIVE = {
  WhyHot:     { logo: 'logos/whyhot.png',     url: 'https://whyhot.net' },
  WhyStudy:   { logo: 'logos/whystudy.png',   url: 'https://whystudy.eunupark.com' },
  WhyMemo:    { logo: 'logos/whymemo.png',    url: 'https://whymemo.eunupark.com' },
  WhyInvest:  { logo: 'logos/whyinvest.png',  url: 'https://whyinvest.eunupark.com' },
  WhyGames:   { logo: 'logos/whygames.png',   url: 'https://whygames.eunupark.com' },
  WhyConnect: { logo: 'logos/whyconnect.png', url: 'https://whyconnect.eunupark.com' }
};

const COLS = 5;
const BOARD = {
  left: [
    { id: 'core', name: 'Core', color: '#efefef', items: [
      { n: 'Why', m: '치면 다림' },
      { n: 'WhyAI', s: 'ChatGPT/Claude', m: 'API / Model' },
      { n: 'WhyRoutine', m: '뭐하면 뭐하게 연동' },
      { n: 'WhyPin', m: 'Smart Wallpaper\nApps, Usage' },
      { n: 'WhyTheme', m: '모든 서비스 디자인\n색 테마로\n유동적으로 관리' } ] },
    { id: 'discover', name: 'Discover', color: '#fbe9e6', items: [
      { n: 'WhyHot', m: '트렌드 검색' },
      { n: 'WhySearch', s: 'Google', m: 'People / Place\n핵심만 정리' },
      { n: 'WhyNews', s: 'Google News' },
      { n: 'WhyPoll', s: 'Google Forms' },
      { n: 'WhyReview', m: 'Place\nBook / Music' } ] },
    { id: 'learn', name: 'Learn', color: '#e4f2e3', items: [
      { n: 'WhyStudy', s: 'Khan Academy', m: '온라인강의,\n전문지식\n수학, 영어' },
      { n: 'WhyClass', s: 'Google Classroom', m: '반이나 수업같은거\n진행공간' },
      { n: 'WhyLearn', m: 'Hobby\n낚시, 종이접기' },
      { n: 'WhyAsk', s: 'Quora, 지식in' } ] },
    { id: 'create', name: 'Create', color: '#ece9fb', items: [
      { n: 'WhyEdit', s: 'Photoroom', m: 'AI 색보정' },
      { n: 'WhyCut', s: 'Capcut + Davinci', m: 'AI 컷편집\nAI 자막' },
      { n: 'WhyCompose', s: 'FL studio', m: '음악 편집' },
      { n: 'WhySlides', s: 'Google Slides' },
      { n: 'WhyDocs', s: 'Google Docs' } ] },
    { id: 'media', name: 'Media', color: '#f8ecd6', items: [
      { n: 'WhyBlog', s: 'Naver Blog', m: '일기, 블로그\n사진 영상 글\n유기적으로 배치' },
      { n: 'WhyPhoto', s: 'Pinterest' },
      { n: 'WhyVideo', s: 'Youtube' },
      { n: 'WhyMusic', s: 'Spotify', m: '모인 음악 갤러리\n외부 음악' } ] },
    { id: 'manage', name: 'Manage', color: '#e3eefa', items: [
      { n: 'WhyMemo', s: 'Google Keep', m: 'Memo' },
      { n: 'WhyDrive', m: 'Files' },
      { n: 'WhyCalendar', s: 'Samsung', m: '날짜보기' },
      { n: 'WhyTodo', m: 'Managing Habit\nTodo' } ] }
  ],
  right: [
    { id: 'people', name: 'People', color: '#e3eefa', items: [
      { n: 'WhyPeople', s: 'Facebook', m: '사람검색\n친구 관리' },
      { n: 'WhyMessage', s: 'DM, Kakaotalk', m: 'Call' },
      { n: 'WhyMeet', m: '만난 사람들 다\n보여줌' },
      { n: 'WhyGroup', s: 'band', m: 'Club\nParty Members' } ] },
    { id: 'community', name: 'Community', color: '#fbe9e6', items: [
      { n: 'WhyConnect', s: 'Instagram' },
      { n: 'WhyCommunity', s: 'Reddit, DC inside' },
      { n: 'WhyWork', s: 'Linkedin' } ] },
    { id: 'place', name: 'Place', color: '#d3e5e1', items: [
      { n: 'WhyMap', s: 'Google Maps' },
      { n: 'WhyFood', m: '맛집\nReview /\nBooking' },
      { n: 'WhyPlace', m: '장소 검색\nReview /\nBooking' },
      { n: 'WhyTravel', m: 'AI 맞춤 여행 계획' } ] },
    { id: 'life', name: 'Life', color: '#f8ecd6', items: [
      { n: 'WhyFitness', m: '운동\nAI 맞춤 루틴' },
      { n: 'WhyGames', s: 'Roblox', m: '게임' } ] },
    { id: 'shop', name: 'Shop', color: '#fbe4e4', items: [
      { n: 'WhyBuy', s: 'Amazon', m: 'Shop' },
      { n: 'WhyBook', s: 'Amazon Kindle', m: 'E book\n현실 책\n전용 리더 기기' },
      { n: 'WhyDeal', s: 'FB Marketplace' },
      { n: 'WhyWear', m: '옷 피팅 AI' } ] },
    { id: 'money', name: 'Money', color: '#ece9fb', items: [
      { n: 'WhyInvest', s: 'Yahoo Finance' },
      { n: 'WhyBudget', m: '지출액\n가계부 작성, 관리' },
      { n: 'WhyPay', s: 'Apple Pay' },
      { n: 'WhyCollect', m: 'Data 수집한거\nPay\n수집 Data 거래' } ] }
  ]
};
