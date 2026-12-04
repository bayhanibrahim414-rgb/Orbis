let bgPollConfig = null;
let bgSeenIds = {};
let bgInterval = null;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Orbis • Konum Bildirimi',
    body: 'Yeni bir konum veya istek bildirimi var.',
    tag: 'orbis-push-' + Date.now(),
    url: './'
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {
        title: parsed.title || payload.title,
        body: parsed.body || payload.body,
        tag: parsed.tag || payload.tag,
        url: parsed.url || payload.url,
        icon: parsed.icon || payload.icon,
        badge: parsed.badge || payload.badge
      };
    } catch {
      const textBody = event.data.text();
      if (textBody) payload.body = textBody;
    }
  }

  const options = {
    body: payload.body,
    icon: payload.icon || bgPollConfig?.icon || undefined,
    badge: payload.badge || bgPollConfig?.icon || undefined,
    tag: payload.tag,
    renotify: true,
    requireInteraction: true,
    vibrate: [240, 100, 240],
    data: { url: payload.url || './' }
  };

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

async function checkCloudInBackground() {
  if (!bgPollConfig || !bgPollConfig.projectId || !bgPollConfig.apiKey || !bgPollConfig.personalCode) return;
  try {
    const url =
      'https://firestore.googleapis.com/v1/projects/' +
      bgPollConfig.projectId +
      '/databases/(default)/documents/' +
      bgPollConfig.collectionPrefix +
      '_users/' +
      bgPollConfig.personalCode +
      '?key=' +
      bgPollConfig.apiKey;
    const resp = await fetch(url);
    if (resp.ok) {
      const docData = await resp.json();
      const fields = docData.fields || {};

      const alertsArr =
        fields.incomingAlerts && fields.incomingAlerts.arrayValue && fields.incomingAlerts.arrayValue.values
          ? fields.incomingAlerts.arrayValue.values
          : [];

      for (const item of alertsArr) {
        const m = item.mapValue && item.mapValue.fields ? item.mapValue.fields : null;
        if (!m) continue;
        const aId = m.alertId && m.alertId.stringValue ? m.alertId.stringValue : '';
        if (!aId || bgSeenIds[aId]) continue;
        bgSeenIds[aId] = Date.now();

        const title = (m.title && m.title.stringValue) || 'Orbis • Konum Bildirimi';
        const body = (m.body && m.body.stringValue) || 'Yeni bildirim alındı.';
        await self.registration.showNotification(title, {
          body,
          icon: bgPollConfig.icon || undefined,
          badge: bgPollConfig.icon || undefined,
          tag: aId,
          renotify: true,
          requireInteraction: true,
          vibrate: [240, 100, 240],
          data: { url: './' }
        });
      }
    }

    const queryUrl =
      'https://firestore.googleapis.com/v1/projects/' +
      bgPollConfig.projectId +
      '/databases/(default)/documents:runQuery?key=' +
      bgPollConfig.apiKey;
    const qResp = await fetch(queryUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: bgPollConfig.collectionPrefix + '_friend_requests' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'toCode' },
              op: 'EQUAL',
              value: { stringValue: bgPollConfig.personalCode }
            }
          }
        }
      })
    });
    if (qResp.ok) {
      const rows = await qResp.json();
      for (const row of rows) {
        if (!row.document || !row.document.fields) continue;
        const rf = row.document.fields;
        const fromCode = rf.fromCode && rf.fromCode.stringValue ? rf.fromCode.stringValue : '';
        const sentAt = rf.sentAt && rf.sentAt.integerValue ? rf.sentAt.integerValue : '0';
        const rKey = 'req_' + fromCode + '_' + sentAt;
        if (!fromCode || bgSeenIds[rKey]) continue;
        bgSeenIds[rKey] = Date.now();

        const fromName = (rf.fromName && rf.fromName.stringValue) || fromCode;
        const isCircle = rf.isFamilyCircle && rf.isFamilyCircle.booleanValue;
        await self.registration.showNotification(
          isCircle ? 'Orbis • Aile Çemberi Daveti' : 'Orbis • Yeni Arkadaşlık İsteği',
          {
            body:
              fromName +
              ' (' +
              fromCode +
              ') ' +
              (isCircle
                ? 'sizi Ortak Aile Çemberine davet etti.'
                : 'size arkadaşlık ve konum takip isteği gönderdi.'),
            icon: bgPollConfig.icon || undefined,
            badge: bgPollConfig.icon || undefined,
            tag: rKey,
            renotify: true,
            requireInteraction: true,
            vibrate: [200, 90, 200],
            data: { url: './' }
          }
        );
      }
    }
  } catch {}
}

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'ORBIS_SYNC_CONFIG') {
    bgPollConfig = event.data.payload;
    if (!bgInterval) {
      bgInterval = setInterval(checkCloudInBackground, 4000);
    }
    checkCloudInBackground();
  } else if (event.data && event.data.type === 'ORBIS_CLEAR_CONFIG') {
    bgPollConfig = null;
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});
