// 용돈냥이 근태관리 서비스 워커 — 저장(캐시)하지 않음. 홈 화면 설치 조건을 맞추고, 화면·코드는 항상 최신인지 확인해서 연다.
self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (event) => { event.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', (event) => {
  // 이 앱의 화면(.html)과 코드(.js)는 브라우저 보관본(GitHub Pages 기본 10분)을 그대로 쓰지 않고 매번 서버에 "바뀌었나요?"를 묻는다.
  // → 새 버전을 올리면 다시 열었을 때 바로 보인다(안 바뀌었으면 내려받지 않아 느려지지 않음). 그 밖의 요청(Firebase·사진·3D 모델 등)은 손대지 않는다.
  const req = event.request;
  if (req.method !== 'GET') return;
  let url; try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  const isPage = req.mode === 'navigate';
  if (!isPage && !/\.(js|html)$/.test(url.pathname)) return;
  event.respondWith(
    fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
      .then((res) => (res.redirected ? fetch(req) : res))   // 주소가 옮겨진 응답은 페이지 이동에 쓸 수 없어 원래 방식으로
      .catch(() => fetch(req))
  );
});
