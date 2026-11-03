// Firebase 콘솔 → 프로젝트 설정 → 일반 → 내 앱(웹 앱) → SDK 설정 및 구성 값을 아래에 붙여넣기.
// 웹 config 는 비밀값이 아님(공개돼도 됨). 접근 제어는 firestore.rules 와 Authorized domains 가 담당.
// 비워 두면 로그인 기능이 꺼지고, 검색만 동작함.
window.WI_FIREBASE = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  appId: '',
};
