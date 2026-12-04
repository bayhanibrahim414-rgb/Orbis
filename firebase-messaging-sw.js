importScripts('https://www.gstatic.com/firebasejs/11.6.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.6.1/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyCE7mAHzoE0N0sYH2J9_eje9cJgpac6sbE",
  authDomain: "orbis-eff0b.firebaseapp.com",
  projectId: "orbis-eff0b",
  storageBucket: "orbis-eff0b.firebasestorage.app",
  messagingSenderId: "654738964154",
  appId: "1:654738964154:web:f7c4a1bd27d305bef3cc83"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title || payload.data?.title || 'Orbis • Yeni Bildirim';
  const body = payload.notification?.body || payload.data?.body || '';
  const tag = payload.data?.alertId || ('orbis-bg-' + Date.now());

  return self.registration.showNotification(title, {
    body,
    tag,
    renotify: true,
    requireInteraction: true,
    vibrate: [240, 100, 240]
  });
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) return client.focus();
      }
      return clients.openWindow('./');
    })
  );
});
