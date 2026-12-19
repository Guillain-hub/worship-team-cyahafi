importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js")
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js")

const params = new URLSearchParams(self.location.search)
const firebaseConfig = {
  apiKey: params.get("apiKey"),
  projectId: params.get("projectId"),
  messagingSenderId: params.get("messagingSenderId"),
  appId: params.get("appId"),
}

if (firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.messagingSenderId && firebaseConfig.appId) {
  firebase.initializeApp(firebaseConfig)
  const messaging = firebase.messaging()
  messaging.onBackgroundMessage((payload) => {
    const title = payload.notification?.title || "Worship Team"
    self.registration.showNotification(title, {
      body: payload.notification?.body || "You have a new notification.",
      icon: "/icons/icon-192.png",
      data: { url: payload.data?.url || "/dashboard/member/notifications" },
    })
  })
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  event.waitUntil(clients.openWindow(event.notification.data?.url || "/dashboard/member/notifications"))
})
