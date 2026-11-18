// Firebase 웹 설정 (공개 값 — 비밀 아님). 접근 제어는 firestore.rules 와 Authorized domains 가 담당.
window.WI_FIREBASE = {
  apiKey: 'AIzaSyBJ4B1HZCK9SWSHlrA1kti8EkW-04HQna4',
  authDomain: 'whyinvest-bb141.firebaseapp.com',
  projectId: 'whyinvest-bb141',
  storageBucket: 'whyinvest-bb141.firebasestorage.app',
  messagingSenderId: '266983644297',
  appId: '1:266983644297:web:cef912b98e0fc8d60cba58',
  // 이 호스트에서는 로그인 경로(/__/auth)를 자기 도메인으로 프록시(vercel.json rewrites) → 리다이렉트 로그인 안정화
  sameOriginHosts: ['whyinvest-seven.vercel.app', 'whyinvest.eunupark.com'],
};
