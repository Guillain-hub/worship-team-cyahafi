"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import {
  ArrowLeft,
  Bell,
  CalendarCheck,
  CalendarDays,
  Check,
  CheckCheck,
  HandCoins,
  Megaphone,
} from "lucide-react"
import { useAuth } from "@/components/auth-provider"
import {
  buildMemberNotifications,
  markMemberNotificationsViewed,
  type MemberNotification,
  readMemberNotificationIds,
  saveMemberNotificationIds,
} from "@/lib/member-notifications"

type Activity = {
  id: string
  name: string
  date: string
  createdAt?: string
  recordedAt?: string | null
  time?: string | null
  location?: string | null
  attendanceStatus?: string
}

type Contribution = {
  id: string
  name: string
  date: string
  eventCreatedAt?: string
  amount: number
  contributedAt?: string | null
}

type Announcement = {
  id: string | number
  author?: string
  content: string
  time?: string
  createdAt?: string
}

type NotificationFilter = "all" | "events" | "contributions" | "system"

function formatNotificationDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "Date unavailable"
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date)
}

function isToday(value: string) {
  const date = new Date(value)
  const today = new Date()
  return (
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate()
  )
}

function NotificationIcon({ notification }: { notification: MemberNotification }) {
  const className = "size-5"
  if (notification.category === "event") return <CalendarDays aria-hidden="true" className={className} />
  if (notification.category === "attendance") return <CalendarCheck aria-hidden="true" className={className} />
  if (notification.category === "contribution") return <HandCoins aria-hidden="true" className={className} />
  return <Megaphone aria-hidden="true" className={className} />
}

export default function MemberNotificationsPage() {
  const { user } = useAuth()
  const [notifications, setNotifications] = useState<MemberNotification[]>([])
  const [readIds, setReadIds] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [activeFilter, setActiveFilter] = useState<NotificationFilter>("all")

  const loadNotifications = useCallback(async (showLoading = true) => {
    if (!user) return
    if (showLoading) {
      setLoading(true)
      setLoadError("")
    }
    try {
      const [memberResponse, activitiesResponse, announcementsResponse, contributionsResponse] =
        await Promise.all([
          fetch(`/api/members/${user.id}`, { cache: "no-store" }),
          fetch("/api/activities", { cache: "no-store" }),
          fetch("/api/announcements", { cache: "no-store" }),
          fetch(`/api/members/${user.id}/contributions`, { cache: "no-store" }),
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

      if (!memberResponse.ok) {
        throw new Error(memberData.error || "Unable to load your attendance notifications.")
      }
      if (!activitiesResponse.ok) {
        throw new Error(activitiesData.error || "Unable to load event notifications.")
      }
      if (!contributionsResponse.ok) {
        throw new Error(contributionsData.error || "Unable to load contribution notifications.")
      }

      const attendanceByActivity = new Map<string, { status: string; recordedAt?: string | null }>(
        (memberData.attendance || []).map((record: {
          id: string
          status: string
          recordedAt?: string | null
        }) => [
          record.id,
          { status: record.status, recordedAt: record.recordedAt },
        ]),
      )
      const activities: Activity[] = (activitiesData.activities || []).map(
        (activity: Activity) => ({
          ...activity,
          attendanceStatus: attendanceByActivity.get(activity.id)?.status || "Not recorded",
          recordedAt: attendanceByActivity.get(activity.id)?.recordedAt,
        }),
      )
      const nextNotifications = buildMemberNotifications({
        activities,
        contributions: (contributionsData.contributions || []) as Contribution[],
        announcements: (announcementsData.announcements || []) as Announcement[],
      })

      setNotifications(nextNotifications)
      setReadIds(readMemberNotificationIds(user.id))
      markMemberNotificationsViewed(
        user.id,
        nextNotifications.map((notification) => notification.id),
      )
    } catch (error) {
      console.error("Unable to load member notifications.", error)
      if (showLoading) {
        setLoadError(error instanceof Error ? error.message : "Please try again.")
      }
    } finally {
      if (showLoading) setLoading(false)
    }
  }, [user])

  useEffect(() => {
    if (user) void loadNotifications()
  }, [loadNotifications, user])

  useEffect(() => {
    if (!user) return
    const refresh = () => {
      if (document.visibilityState === "visible") void loadNotifications(false)
    }
    const interval = window.setInterval(refresh, 20_000)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [loadNotifications, user])

  useEffect(() => {
    if (!user) return
    const syncReadNotifications = (event: StorageEvent) => {
      if (event.key === `member-notification-read:${user.id}`) {
        setReadIds(readMemberNotificationIds(user.id))
      }
    }
    window.addEventListener("storage", syncReadNotifications)
    return () => window.removeEventListener("storage", syncReadNotifications)
  }, [user])

  const markAsRead = (id: string) => {
    if (!user || readIds.includes(id)) return
    const nextReadIds = [...readIds, id]
    setReadIds(nextReadIds)
    saveMemberNotificationIds(user.id, nextReadIds)
    window.dispatchEvent(
      new CustomEvent("member-notification-read-change", { detail: { memberId: user.id } }),
    )
  }

  const markAllAsRead = () => {
    if (!user) return
    const allReadIds = notifications.map((notification) => notification.id)
    setReadIds(allReadIds)
    saveMemberNotificationIds(user.id, allReadIds)
    window.dispatchEvent(
      new CustomEvent("member-notification-read-change", { detail: { memberId: user.id } }),
    )
  }

  if (!user) return null
  if (loading) {
    return (
      <div
        role="status"
        aria-label="Loading notifications"
        className="mx-auto max-w-[480px] space-y-4 px-3 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-3 sm:px-4"
      >
        <div className="flex min-h-[76px] items-center gap-3 rounded-b-2xl bg-[#064B35] px-4 py-3">
          <span className="dashboard-skeleton-block size-9 rounded-full bg-white/20" />
          <span className="dashboard-skeleton-block size-9 rounded-xl bg-white/20" />
          <span className="dashboard-skeleton-block h-4 w-32 rounded bg-white/20" />
        </div>
        <span className="dashboard-skeleton-block h-10 w-full rounded-xl" />
        <div className="space-y-2">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="flex items-start gap-3 rounded-xl border border-[#E1EBE3] bg-white p-3"
            >
              <span className="dashboard-skeleton-block size-9 shrink-0 rounded-xl" />
              <div className="flex-1 space-y-2 pt-1">
                <span className="dashboard-skeleton-block block h-3.5 w-2/3 rounded" />
                <span className="dashboard-skeleton-block block h-3 w-full rounded" />
                <span className="dashboard-skeleton-block block h-2.5 w-1/3 rounded" />
              </div>
            </div>
          ))}
        </div>
        <span className="sr-only">Loading your notifications</span>
      </div>
    )
  }

  const unreadCount = notifications.filter((notification) => !readIds.includes(notification.id)).length
  const filterOptions: { id: NotificationFilter; label: string }[] = [
    { id: "all", label: "All" },
    { id: "events", label: "Events" },
    { id: "contributions", label: "Contributions" },
    { id: "system", label: "System" },
  ]
  const matchesFilter = (notification: MemberNotification) => {
    if (activeFilter === "all") return true
    if (activeFilter === "events") {
      return notification.category === "event" || notification.category === "attendance"
    }
    if (activeFilter === "contributions") return notification.category === "contribution"
    return notification.category === "announcement"
  }
  const filteredNotifications = notifications.filter(matchesFilter)
  const todayNotifications = filteredNotifications.filter((notification) => isToday(notification.date))
  const earlierNotifications = filteredNotifications.filter((notification) => !isToday(notification.date))

  return (
    <div className="mx-auto min-h-[calc(100vh-7rem)] max-w-[480px] px-3 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-3 text-[#0A3D30] sm:px-4">
      <header className="relative isolate -mx-3 -mt-3 mb-4 flex items-center gap-2.5 overflow-hidden rounded-b-[24px] bg-[#064B35] px-3.5 pb-4 pt-[calc(.75rem+env(safe-area-inset-top))] text-white shadow-[0_6px_18px_rgba(5,84,59,.14)] sm:-mx-4 sm:px-4">
        <img
          src="/uploads/pinter.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 -z-20 size-full object-cover object-[center_42%]"
        />
        <span
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[#042B20]/80"
        />
        <Link
          href="/dashboard/member"
          aria-label="Back to home"
          className="relative grid size-10 shrink-0 place-items-center rounded-full border border-white/20 bg-white/10 text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <ArrowLeft aria-hidden="true" className="size-[18px]" />
        </Link>
        <span className="relative grid size-10 shrink-0 place-items-center rounded-xl bg-white/10 text-white">
          <Bell aria-hidden="true" className="size-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-extrabold leading-tight text-white">Notifications</h1>
          <p className="mt-0.5 text-[11px] text-white/75">
            {unreadCount > 0 ? `${unreadCount} unread` : "You’re all caught up"}
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={markAllAsRead}
            className="relative inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 text-[11px] font-bold text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <CheckCheck aria-hidden="true" className="size-3.5" />
            <span className="hidden sm:inline">Mark all read</span>
            <span className="sm:hidden">Read all</span>
          </button>
        )}
      </header>

      {loadError ? (
        <section
          role="alert"
          className="flex flex-col items-center rounded-2xl border border-[#D7E6DC] bg-white px-5 py-8 text-center shadow-sm"
        >
          <h2 className="text-base font-bold">Couldn’t load notifications</h2>
          <p className="mt-2 text-sm text-[#58736A]">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadNotifications()}
            className="mt-4 min-h-11 rounded-full bg-[#0C684B] px-5 text-sm font-bold text-white transition hover:bg-[#09563E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0C684B]"
          >
            Try again
          </button>
        </section>
      ) : notifications.length === 0 ? (
        <section className="flex flex-col items-center rounded-2xl border border-[#D7E6DC] bg-white px-5 py-10 text-center shadow-sm">
          <span className="grid size-12 place-items-center rounded-full bg-[#DDF3EA] text-[#0F7A57]">
            <Bell aria-hidden="true" className="size-5" />
          </span>
          <h2 className="mt-3 text-base font-bold">You’re all caught up</h2>
          <p className="mt-1 max-w-sm text-sm text-[#58736A]">
            Event updates, attendance, contribution status, and announcements will appear here.
          </p>
        </section>
      ) : (
        <>
          <nav aria-label="Filter notifications" className="mb-4 flex gap-1 overflow-x-auto rounded-xl border border-[#DDE9E0] bg-white p-1 shadow-[0_2px_8px_rgba(16,61,51,.035)]">
            {filterOptions.map((option) => {
              const count = notifications.filter((notification) => {
                if (option.id === "all") return true
                if (option.id === "events") {
                  return notification.category === "event" || notification.category === "attendance"
                }
                if (option.id === "contributions") return notification.category === "contribution"
                return notification.category === "announcement"
              }).length
              const active = activeFilter === option.id
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setActiveFilter(option.id)}
                  className={`flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0C684B] ${
                    active
                      ? "bg-[#08784F] text-white shadow-sm"
                      : "text-[#58736A] hover:bg-[#F0F7F2] hover:text-[#0A3D30]"
                  }`}
                >
                  {option.label}
                  <span className={`text-[10px] ${active ? "text-white/75" : "text-[#87978E]"}`}>{count}</span>
                </button>
              )
            })}
          </nav>

          {filteredNotifications.length === 0 ? (
            <section className="rounded-2xl border border-[#D7E6DC] bg-white px-5 py-8 text-center shadow-sm">
              <p className="text-sm font-semibold text-[#355A4A]">No {activeFilter} notifications</p>
              <p className="mt-1 text-xs text-[#718077]">Choose another filter to see more updates.</p>
            </section>
          ) : (
            <div aria-label="Your notifications" className="space-y-5">
              {todayNotifications.length > 0 && (
                <NotificationGroup
                  title="Today"
                  notifications={todayNotifications}
                  readIds={readIds}
                  onMarkAsRead={markAsRead}
                />
              )}
              {earlierNotifications.length > 0 && (
                <NotificationGroup
                  title={todayNotifications.length > 0 ? "Earlier" : "Recent"}
                  notifications={earlierNotifications}
                  readIds={readIds}
                  onMarkAsRead={markAsRead}
                />
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function NotificationGroup({
  title,
  notifications,
  readIds,
  onMarkAsRead,
}: {
  title: string
  notifications: MemberNotification[]
  readIds: string[]
  onMarkAsRead: (id: string) => void
}) {
  return (
    <section aria-label={`${title} notifications`}>
      <h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-[.08em] text-[#718077]">
        {title}
      </h2>
      <div className="space-y-2">
        {notifications.map((notification) => {
          const isRead = readIds.includes(notification.id)
          const statusClasses =
            notification.status === "present" || notification.status === "paid"
              ? "bg-[#DDF3EA] text-[#0F7A57]"
              : notification.status === "missed"
                ? "bg-[#FCE9E7] text-[#A63F36]"
                : notification.status === "excused"
                  ? "bg-[#E8F1FA] text-[#35648A]"
                  : notification.status === "pending"
                    ? "bg-[#FFF3DA] text-[#9A6714]"
                    : "bg-[#DDF3EA] text-[#0F7A57]"
          return (
            <article
              key={notification.id}
              className={`relative flex items-start gap-2.5 overflow-hidden rounded-xl border px-3 py-3 shadow-[0_2px_8px_rgba(12,78,61,.035)] ${
                isRead
                  ? "border-[#E1EBE3] bg-white"
                  : "border-[#B7DCC4] bg-[#F0F8F2] shadow-[0_3px_10px_rgba(12,104,75,.07)]"
              }`}
            >
              {!isRead && (
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-[3px] bg-[#08784F]"
                />
              )}
              <span className={`relative grid size-9 shrink-0 place-items-center rounded-xl ${statusClasses}`}>
                <span className="[&>svg]:size-[17px]">
                  <NotificationIcon notification={notification} />
                </span>
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <h3 className={`min-w-0 break-words text-[13px] leading-[1.35] text-[#0A3D30] ${isRead ? "font-semibold" : "font-extrabold"}`}>
                    {notification.title}
                  </h3>
                  {!isRead && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#DDF3E5] px-1.5 py-1 text-[9px] font-extrabold uppercase tracking-wide text-[#08784F]">
                      <span aria-hidden="true" className="size-1.5 rounded-full bg-[#08784F]" />
                      New
                    </span>
                  )}
                </div>
                <p className={`mt-1 break-words text-[12px] leading-[1.45] ${isRead ? "text-[#58736A]" : "text-[#355A4A]"}`}>
                  {notification.message}
                </p>
                <p className={`mt-1.5 text-[10px] ${isRead ? "text-[#87958D]" : "text-[#688078]"}`}>
                  {formatNotificationDate(notification.date)}
                </p>
              </div>
              {!isRead && (
                <button
                  type="button"
                  onClick={() => onMarkAsRead(notification.id)}
                  aria-label={`Mark ${notification.title.toLowerCase()} as read`}
                  title="Mark as read"
                  className="grid size-8 shrink-0 place-items-center self-center rounded-full text-[#0F7A57] transition hover:bg-[#DDF3EA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0C684B]"
                >
                  <Check aria-hidden="true" className="size-4" />
                </button>
              )}
            </article>
          )
        })}
      </div>
    </section>
  )
}
