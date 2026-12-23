// 메인 태그의 예비 목록. 평소에는 auth.eunupark.com/api/services(관리자 화면 Plan 의 Public 서비스)를 쓰고, 그 응답을 못 받을 때만 이 목록을 그린다.
// n = 이름, u = 링크, c = 색. 공개 서비스가 바뀌면 여기도 맞춘다.
var SERVICES = [
  { n: 'Games', u: 'https://games.eunupark.com', c: '#b451de' },
  { n: 'Invest', u: 'https://invest.eunupark.com', c: '#6cc373' }
];
