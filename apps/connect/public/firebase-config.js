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

// Cloud Storage(사진·영상·프로필 사진 업로드)는 Blaze 요금제가 필요하다.
// Blaze 로 전환하고 storage.rules 를 게시한 뒤 true 로 바꾼다. false 인 동안은 글(Post)만 쓸 수 있다.
export const storageEnabled = false;
