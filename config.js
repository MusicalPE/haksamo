/* 파이어베이스 설정. 비어 있으면 로그인 없이 둘러보기로 열립니다.
   화면을 여는 누구나 볼 수 있는 값이고, 자료는 firebase-rules.txt 의 규칙이 지킵니다. */
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyCRaQruW0hWV4qjN_VSpMpZ8XInlWNcCWo",
  authDomain: "haksam5.firebaseapp.com",
  projectId: "haksam5",
  storageBucket: "haksam5.firebasestorage.app",
  messagingSenderId: "777569501067",
  appId: "1:777569501067:web:574e4876dce29d9d25f98e"
};

/* 학교 찾기 (나이스 학교기본정보를 대신 물어봐 주는 웹앱). 학교 이름과 주소처럼 공개된 정보만 다룹니다. */
window.SCHOOL_SEARCH_URL = "https://script.google.com/macros/s/AKfycbyiKhTxLUlJqyXQ9r1sgYII-9vrUCIt1AMYiZvT-E7nsDaUkomuLxh8P03pabcnqRdS9g/exec";
