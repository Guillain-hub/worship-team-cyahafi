"use client"

import { useState } from "react"
import { BellRing } from "lucide-react"
import { initializeApp, getApps } from "firebase/app"
import { getMessaging, getToken } from "firebase/messaging"
import { useAuth } from "@/components/auth-provider"

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
}

const isConfigured = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.projectId &&
  firebaseConfig.messagingSenderId &&
  firebaseConfig.appId &&
  process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY,
)

export default function FirebasePushOptIn() {
  const { user } = useAuth()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const [enabled, setEnabled] = useState(false)

  if (!isConfigured || !user || typeof window === "undefined" || !("Notification" in window)) return null

  const enable = async () => {
    setBusy(true)
    setMessage("")
    try {
      if (!window.isSecureContext || !("serviceWorker" in navigator)) {
        throw new Error("Phone notifications require HTTPS and service worker support.")
      }
      const permission = await Notification.requestPermission()
      if (permission !== "granted") throw new Error("Allow notifications in your browser settings to enable phone alerts.")
      const app = getApps()[0] || initializeApp(firebaseConfig)
      const configParams = new URLSearchParams(
        Object.entries(firebaseConfig).filter((entry): entry is [string, string] => Boolean(entry[1])),
      )
      const registration = await navigator.serviceWorker.register(
        `/firebase-messaging-sw.js?${configParams.toString()}`,
      )
      const token = await getToken(getMessaging(app), {
        vapidKey: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY,
        serviceWorkerRegistration: registration,
      })
      if (!token) throw new Error("Firebase did not return a device token.")
      const response = await fetch("/api/member-notifications/fcm-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Could not register this device.")
      setEnabled(true)
      setMessage("Phone notifications enabled on this device.")
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not enable phone notifications.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => void enable()}
        disabled={busy || enabled}
        className="inline-flex min-h-9 items-center gap-2 rounded-full border border-[#C9DCCF] bg-white px-3 text-xs font-bold text-[#0C684B] hover:bg-[#F0F7F2] disabled:opacity-60"
      >
        <BellRing aria-hidden="true" className="size-4" />
        {busy ? "Enabling…" : enabled ? "Phone alerts enabled" : "Enable phone alerts"}
      </button>
      {message && <span role="status" className="text-xs text-[#58736A]">{message}</span>}
    </div>
  )
}
