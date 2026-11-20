// Firebase web config. These values are public identifiers (not secrets).
// 통합 Firebase 프로젝트 whyhot-60910 ("Project Wae").
export const firebaseConfig = {
  apiKey: 'AIzaSyC45mUKnz-HcurgLFqzkgT7S5j8ma0ede0',
  authDomain: 'whyhot-60910.firebaseapp.com',
  projectId: 'whyhot-60910',
  storageBucket: 'whyhot-60910.firebasestorage.app',
  messagingSenderId: '53320917628',
  appId: '1:53320917628:web:db2d51dab574e2aae75ff9',
};

// WhyDaily 는 Cloud Storage 를 쓰지 않는다. 사진은 브라우저에서 압축해 Firestore 문서에 data URL 로 저장한다.
