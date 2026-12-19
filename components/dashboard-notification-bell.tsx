"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { Bell, BellRing } from "lucide-react"
import {
  buildMemberNotifications,
  readViewedMemberNotificationIds,
  type NotificationComment,
  type NotificationReactionNotice,
} from "@/lib/member-notifications"

type DashboardNotificationBellProps = {
  memberId: string
}

export default function DashboardNotificationBell({
  memberId,
}: DashboardNotificationBellProps) {
  const [unreadCount, setUnreadCount] = useState(0)

  const loadUnreadCount = useCallback(async () => {
    try {
      const [memberResponse, activitiesResponse, announcementsResponse, contributionsResponse] =
        await Promise.all([
          fetch(`/api/members/${memberId}`, { cache: "no-store" }),
          fetch("/api/activities", { cache: "no-store" }),
          fetch("/api/announcements", { cache: "no-store" }),
          fetch(`/api/members/${memberId}/contributions`, { cache: "no-store" }),
        ])
      const [memberData, activitiesData, announcementsData, contributionsData] =
        await Promise.all([
          memberResponse.json(),
          activitiesResponse.json(),
          announcementsResponse.ok
            ? announcementsResponse.json()
            : Promise.resolve({ announcements: [] }),
          contributionsResponse.json(),
        ])

      if (!memberResponse.ok || !activitiesResponse.ok || !contributionsResponse.ok) {
        throw new Error(
          memberData.error ||
            activitiesData.error ||
            contributionsData.error ||
            "Unable to load notification count.",
        )
      }

      const attendanceByActivity = new Map(
        (memberData.attendance || []).map((record: {
          id: string
          status: string
          recordedAt?: string | null
        }) => [record.id, record]),
      )
      const activities = (activitiesData.activities || []).map((activity: {
        id: string
        name: string
        date: string
        createdAt?: string
        time?: string | null
        location?: string | null
      }) => {
        const attendance = attendanceByActivity.get(activity.id) as
          | { status: string; recordedAt?: string | null }
          | undefined
        return {
          ...activity,
          attendanceStatus: attendance?.status || "Not recorded",
          recordedAt: attendance?.recordedAt,
        }
      })
      const contributions = contributionsData.contributions || []
      const announcements = announcementsData.announcements || []
      const initialNotifications = buildMemberNotifications({
        activities,
        contributions,
        announcements,
      })
      const query = new URLSearchParams()
      for (const notification of initialNotifications) {
        if (notification.interactionTarget) {
          query.append(notification.interactionTarget.type, notification.interactionTarget.id)
        }
      }
      const interactionsResponse = query.size
        ? await fetch(`/api/member-notifications/interactions?${query}`, { cache: "no-store" })
        : null
      const interactionsData = interactionsResponse
        ? await interactionsResponse.json()
        : { comments: [] }
      if (interactionsResponse && !interactionsResponse.ok) {
        throw new Error(interactionsData.error || "Unable to load notification comments.")
      }

      const notifications = buildMemberNotifications({
        activities,
        contributions,
        announcements,
        comments: (interactionsData.comments || []) as NotificationComment[],
        reactionNotices: (interactionsData.reactionNotices || []) as NotificationReactionNotice[],
        currentMemberId: memberId,
      })
      const inboxResponse = await fetch("/api/notifications", { cache: "no-store" })
      const inboxData = await inboxResponse.json()
      if (!inboxResponse.ok) {
        throw new Error(inboxData.error || "Unable to load saved notification count.")
      }
      const viewedIds = readViewedMemberNotificationIds(memberId)
      setUnreadCount(
        notifications.filter((notification) => !viewedIds.includes(notification.id)).length +
        (inboxData.notifications || []).filter((notification: { readAt?: string | null }) => !notification.readAt).length,
      )
    } catch (error) {
      console.error("Unable to load dashboard notification count.", error)
    }
  }, [memberId])

  useEffect(() => {
    void loadUnreadCount()
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadUnreadCount()
    }, 20_000)
    const syncViewedNotifications = (event: Event) => {
      if (event instanceof CustomEvent && event.detail?.memberId === memberId) {
        void loadUnreadCount()
      }
    }
    const syncStoredNotifications = (event: StorageEvent) => {
      if (event.key === `member-notification-viewed:${memberId}`) {
        void loadUnreadCount()
      }
    }
    window.addEventListener("member-notification-view-change", syncViewedNotifications)
    window.addEventListener("storage", syncStoredNotifications)
    return () => {
      window.clearInterval(interval)
      window.removeEventListener("member-notification-view-change", syncViewedNotifications)
      window.removeEventListener("storage", syncStoredNotifications)
    }
  }, [loadUnreadCount, memberId])

  return (
    <Link
      href="/dashboard/member/notifications"
      aria-label={`Notifications, ${unreadCount} unread`}
      className="relative grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white text-[#16241C] shadow-sm transition hover:bg-[#E4F1E8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F7D4F]"
    >
      {unreadCount > 0 ? (
        <BellRing aria-hidden="true" className="notification-bell-ring h-5 w-5" />
      ) : (
        <Bell aria-hidden="true" className="h-5 w-5" />
      )}
      <span
        aria-hidden="true"
        className="absolute -right-1 -top-1 grid min-h-5 min-w-5 place-items-center rounded-full border-2 border-white bg-[#D33D43] px-1 text-[10px] font-extrabold leading-none text-white"
      >
        {unreadCount > 99 ? "99+" : unreadCount}
      </span>
    </Link>
  )
}
