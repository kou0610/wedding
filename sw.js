// Service Worker - キャッシュなし・常にネットワーク
const VERSION = 'v20261129k';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', e => {
  // 全キャッシュを削除
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// fetchイベントを傍受しない → 全リクエストがネットワークに直接行く
