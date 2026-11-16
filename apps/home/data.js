// Service map. Each service: n = name, s = alternative, m = memo.
// "live" services get their logo and link on the public page.
const LIVE = {
  WaeMemo:    { t: ['Wae', 'Memo'],   color: '#679acc', url: 'https://whymemo.eunupark.com' },
  WaeInvest:  { t: ['Wae', 'Invest'], color: '#6cc373', url: 'https://whyinvest.eunupark.com' },
  WaeHot:     { t: ['Wae', 'Hot'],    color: '#d9523b', url: 'https://whyhot.net' },
  WaeStudy:   { t: ['Wae', 'Study'],  color: '#ffca18', url: 'https://whystudy.eunupark.com' },
  WaeGames:   { t: ['Wae', 'Games'],  color: '#b451de', url: 'https://whygames.eunupark.com' },
  WaeConnect: { logo: 'logos/waeconnect.png', url: 'https://whyconnect.eunupark.com' }
};

// Logo markup for a live service: Outfit Bold text (Wae in black) or an image.
function logoHTML(n) {
  var l = LIVE[n];
  var inner = l.logo
    ? '<img src="' + l.logo + '" alt="' + n + '" />'
    : '<span class="wl" aria-label="' + n + '"><b>' + l.t[0] + '</b><i style="color:' + l.color + '">' + l.t[1] + '</i></span>';
  return '<a href="' + l.url + '" target="_blank" rel="noopener">' + inner + '</a>';
}

const COLS = 5;
const BOARD = {
  left: [
    { id: 'core', name: 'Core', color: '#efefef', items: [
      { n: 'Wae', m: '치면 다림' },
      { n: 'WaeAI', s: 'ChatGPT/Claude', m: 'API / Model' },
      { n: 'WaeRoutine', m: '뭐하면 뭐하게 연동' },
      { n: 'WaePin', m: 'Smart Wallpaper\nApps, Usage' },
      { n: 'WaeTheme', m: '모든 서비스 디자인\n색 테마로\n유동적으로 관리' } ] },
    { id: 'discover', name: 'Discover', color: '#fbe9e6', items: [
      { n: 'WaeHot', m: '트렌드 검색' },
      { n: 'WaeSearch', s: 'Google', m: 'People / Place\n핵심만 정리' },
      { n: 'WaeNews', s: 'Google News' },
      { n: 'WaePoll', s: 'Google Forms' },
      { n: 'WaeReview', m: 'Place\nBook / Music' } ] },
    { id: 'learn', name: 'Learn', color: '#e4f2e3', items: [
      { n: 'WaeStudy', s: 'Khan Academy', m: '온라인강의,\n전문지식\n수학, 영어' },
      { n: 'WaeClass', s: 'Google Classroom', m: '반이나 수업같은거\n진행공간' },
      { n: 'WaeLearn', m: 'Hobby\n낚시, 종이접기' },
      { n: 'WaeAsk', s: 'Quora, 지식in' } ] },
    { id: 'create', name: 'Create', color: '#ece9fb', items: [
      { n: 'WaeEdit', s: 'Photoroom', m: 'AI 색보정' },
      { n: 'WaeCut', s: 'Capcut + Davinci', m: 'AI 컷편집\nAI 자막' },
      { n: 'WaeCompose', s: 'FL studio', m: '음악 편집' },
      { n: 'WaeSlides', s: 'Google Slides' },
      { n: 'WaeDocs', s: 'Google Docs' } ] },
    { id: 'media', name: 'Media', color: '#f8ecd6', items: [
      { n: 'WaeBlog', s: 'Naver Blog', m: '일기, 블로그\n사진 영상 글\n유기적으로 배치' },
      { n: 'WaePhoto', s: 'Pinterest' },
      { n: 'WaeVideo', s: 'Youtube' },
      { n: 'WaeMusic', s: 'Spotify', m: '모인 음악 갤러리\n외부 음악' } ] },
    { id: 'manage', name: 'Manage', color: '#e3eefa', items: [
      { n: 'WaeMemo', s: 'Google Keep', m: 'Memo' },
      { n: 'WaeDrive', m: 'Files' },
      { n: 'WaeCalendar', s: 'Samsung', m: '날짜보기' },
      { n: 'WaeTodo', m: 'Managing Habit\nTodo' } ] }
  ],
  right: [
    { id: 'people', name: 'People', color: '#e3eefa', items: [
      { n: 'WaePeople', s: 'Facebook', m: '사람검색\n친구 관리' },
      { n: 'WaeMessage', s: 'DM, Kakaotalk', m: 'Call' },
      { n: 'WaeMeet', m: '만난 사람들 다\n보여줌' },
      { n: 'WaeGroup', s: 'band', m: 'Club\nParty Members' } ] },
    { id: 'community', name: 'Community', color: '#fbe9e6', items: [
      { n: 'WaeConnect', s: 'Instagram' },
      { n: 'WaeCommunity', s: 'Reddit, DC inside' },
      { n: 'WaeWork', s: 'Linkedin' } ] },
    { id: 'place', name: 'Place', color: '#d3e5e1', items: [
      { n: 'WaeMap', s: 'Google Maps' },
      { n: 'WaeFood', m: '맛집\nReview /\nBooking' },
      { n: 'WaePlace', m: '장소 검색\nReview /\nBooking' },
      { n: 'WaeTravel', m: 'AI 맞춤 여행 계획' } ] },
    { id: 'life', name: 'Life', color: '#f8ecd6', items: [
      { n: 'WaeFitness', m: '운동\nAI 맞춤 루틴' },
      { n: 'WaeGames', s: 'Roblox', m: '게임' } ] },
    { id: 'shop', name: 'Shop', color: '#fbe4e4', items: [
      { n: 'WaeBuy', s: 'Amazon', m: 'Shop' },
      { n: 'WaeBook', s: 'Amazon Kindle', m: 'E book\n현실 책\n전용 리더 기기' },
      { n: 'WaeDeal', s: 'FB Marketplace' },
      { n: 'WaeWear', m: '옷 피팅 AI' } ] },
    { id: 'money', name: 'Money', color: '#ece9fb', items: [
      { n: 'WaeInvest', s: 'Yahoo Finance' },
      { n: 'WaeBudget', m: '지출액\n가계부 작성, 관리' },
      { n: 'WaePay', s: 'Apple Pay' },
      { n: 'WaeCollect', m: 'Data 수집한거\nPay\n수집 Data 거래' } ] }
  ]
};
