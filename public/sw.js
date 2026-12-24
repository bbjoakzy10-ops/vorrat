/* vorrat. service worker – receives visible Web Push notifications. */

self.addEventListener('push', event => {
  let payload = {
    title: 'vorrat.',
    body: 'Du hast eine neue Benachrichtigung.',
    url: '/dashboard',
    tag: 'vorrat-notification',
  }

  if (event.data) {
    try {
      payload = { ...payload, ...event.data.json() }
    } catch {
      payload.body = event.data.text() || payload.body
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icons/vorrat-192.png',
      badge: '/icons/vorrat-192.png',
      tag: payload.tag,
      data: { url: payload.url || '/dashboard' },
      renotify: true,
    })
  )
})

self.addEventListener('notificationclick', event => {
  event.notification.close()

  const destination = new URL(
    event.notification.data?.url || '/dashboard',
    self.location.origin
  ).href

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windows => {
      for (const client of windows) {
        if ('focus' in client) {
          client.navigate(destination)
          return client.focus()
        }
      }

      return self.clients.openWindow(destination)
    })
  )
})
