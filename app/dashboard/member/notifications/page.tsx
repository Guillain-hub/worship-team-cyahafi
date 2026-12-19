"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import {
  ArrowLeft,
  Bell,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Heart,
  HandCoins,
  Megaphone,
  MessageCircle,
  ThumbsUp,
} from "lucide-react"
import { useAuth } from "@/components/auth-provider"
import FirebasePushOptIn from "@/components/firebase-push-opt-in"
import {
  buildMemberNotifications,
  markMemberNotificationsViewed,
  type NotificationComment,
  type MemberNotification,
  readMemberNotificationIds,
  saveMemberNotificationIds,
  type NotificationReactionNotice,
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
type Reaction = {
  targetType: "activity" | "contribution" | "comment"
  targetId: string
  memberId: string
  emoji: string
}
type NotificationInteractions = {
  comments: NotificationComment[]
  reactions: Reaction[]
  reactionNotices: NotificationReactionNotice[]
}
const reactionOptions = [
  { emoji: "👍", label: "Like", Icon: ThumbsUp },
  { emoji: "❤️", label: "Love", Icon: Heart },
]
type InteractionTargetType = "activity" | "contribution" | "comment"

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
  if (notification.category === "contribution") return <HandCoins aria-hidden="true" className={className} />
  if (notification.category === "system") return <Bell aria-hidden="true" className={className} />
  return <Megaphone aria-hidden="true" className={className} />
}

function matchesNotificationFilter(
  notification: MemberNotification,
  filter: NotificationFilter,
) {
  if (filter === "all") return true
  if (filter === "events") return notification.category === "event"
  if (filter === "contributions") return notification.category === "contribution"
  return notification.category === "system" || notification.category === "announcement"
}

export default function MemberNotificationsPage() {
  const { user } = useAuth()
  const [notifications, setNotifications] = useState<MemberNotification[]>([])
  const [interactions, setInteractions] = useState<NotificationInteractions>({
    comments: [],
    reactions: [],
    reactionNotices: [],
  })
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
      const baseNotifications = buildMemberNotifications({
        activities,
        contributions: (contributionsData.contributions || []) as Contribution[],
        announcements: (announcementsData.announcements || []) as Announcement[],
      })
      const targets = baseNotifications.flatMap((notification) =>
        notification.interactionTarget ? [notification.interactionTarget] : [],
      )
      const query = new URLSearchParams()
      for (const target of targets) query.append(target.type, target.id)
      const interactionResponse = targets.length
        ? await fetch(`/api/member-notifications/interactions?${query}`, { cache: "no-store" })
        : null
      const interactionData = interactionResponse
        ? await interactionResponse.json()
        : { comments: [], reactions: [], reactionNotices: [] }
      if (interactionResponse && !interactionResponse.ok) {
        throw new Error(interactionData.error || "Unable to load comments and reactions.")
      }
      const nextInteractions: NotificationInteractions = {
        comments: interactionData.comments || [],
        reactions: interactionData.reactions || [],
        reactionNotices: interactionData.reactionNotices || [],
      }
      const nextNotifications = buildMemberNotifications({
        activities,
        contributions: (contributionsData.contributions || []) as Contribution[],
        announcements: (announcementsData.announcements || []) as Announcement[],
        comments: nextInteractions.comments,
        reactionNotices: nextInteractions.reactionNotices,
        currentMemberId: user.id,
      })
      const inboxResponse = await fetch("/api/notifications", { cache: "no-store" })
      const inboxData = await inboxResponse.json()
      if (!inboxResponse.ok) {
        throw new Error(inboxData.error || "Unable to load saved notifications.")
      }
      const inboxNotifications: MemberNotification[] = (inboxData.notifications || []).map(
        (notification: {
          id: string
          category: string
          title: string
          message: string
          createdAt: string
          trigger?: string | null
          referenceId?: string | null
          readAt?: string | null
        }) => ({
          id: `inbox-${notification.id}`,
          category: notification.category === "event" || notification.category === "contribution"
            ? notification.category
            : "system",
          title: notification.title,
          message: notification.message,
          date: notification.createdAt,
          trigger: notification.trigger,
          referenceId: notification.referenceId,
        }),
      )
      const activityAutomationIds = new Set(
        inboxData.notifications
          .filter((notification: { trigger?: string | null; referenceId?: string | null }) =>
            notification.trigger === "activity_created" && notification.referenceId,
          )
          .map((notification: { referenceId: string }) => notification.referenceId),
      )
      const contributionAutomationIds = new Set(
        inboxData.notifications
          .filter((notification: { trigger?: string | null; referenceId?: string | null }) =>
            (notification.trigger === "contribution_event_created" ||
              notification.trigger === "contribution_recorded") && notification.referenceId,
          )
          .map((notification: { referenceId: string }) => notification.referenceId),
      )
      const displayNotifications = nextNotifications.filter((notification) => {
        if (notification.interactionTarget?.type === "activity") {
          return !activityAutomationIds.has(notification.interactionTarget.id)
        }
        if (notification.interactionTarget?.type === "contribution") {
          return !contributionAutomationIds.has(notification.interactionTarget.id)
        }
        return ![...contributionAutomationIds].some((eventId) =>
          notification.id.startsWith(`contribution-${eventId}-`),
        )
      })

      setInteractions(nextInteractions)
      setNotifications([...inboxNotifications, ...displayNotifications].sort(
        (first, second) => new Date(second.date).getTime() - new Date(first.date).getTime(),
      ))
      setReadIds([
        ...new Set([
          ...readMemberNotificationIds(user.id),
          ...(inboxData.notifications || [])
            .filter((notification: { readAt?: string | null }) => notification.readAt)
            .map((notification: { id: string }) => `inbox-${notification.id}`),
        ]),
      ])
      markMemberNotificationsViewed(
        user.id,
        [...inboxNotifications, ...displayNotifications].map((notification) => notification.id),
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

  const submitInteraction = async (
    targetType: InteractionTargetType,
    targetId: string,
    action: "comment" | "reaction",
    value: string,
    parentCommentId?: string,
    reactionCommentId?: string,
  ) => {
    const interactionTargetType = reactionCommentId ? "comment" : targetType
    const interactionTargetId = reactionCommentId || targetId
    const response = await fetch("/api/member-notifications/interactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetType: interactionTargetType,
        targetId: interactionTargetId,
        action,
        ...(action === "comment" ? { content: value } : { emoji: value }),
        ...(parentCommentId ? { parentCommentId } : {}),
      }),
    })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || "Unable to save your update.")
    await loadNotifications(false)
  }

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
    if (id.startsWith("inbox-")) {
      void fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: id.slice("inbox-".length) }),
      }).then(async (response) => {
        if (!response.ok) throw new Error((await response.json()).error || "Unable to mark notification as read.")
      }).catch((error) => console.error("Unable to persist notification read state.", error))
    }
    window.dispatchEvent(
      new CustomEvent("member-notification-read-change", { detail: { memberId: user.id } }),
    )
  }

  const markAllAsRead = () => {
    if (!user) return
    const allReadIds = notifications.map((notification) => notification.id)
    setReadIds(allReadIds)
    saveMemberNotificationIds(user.id, allReadIds)
    void fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "read_all" }),
    }).then(async (response) => {
      if (!response.ok) throw new Error((await response.json()).error || "Unable to mark notifications as read.")
    }).catch((error) => console.error("Unable to persist read-all notification state.", error))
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
  const filteredNotifications = notifications.filter((notification) =>
    matchesNotificationFilter(notification, activeFilter),
  )
  const categoryGroups: { category: NotificationFilter; title: string }[] = [
    { category: "events", title: "Events" },
    { category: "contributions", title: "Contributions" },
    { category: "system", title: "System" },
  ]
  const todayNotifications = filteredNotifications.filter((notification) => isToday(notification.date))
  const earlierNotifications = filteredNotifications.filter((notification) => !isToday(notification.date))

  return (
    <div className="mx-auto min-h-[calc(100vh-7rem)] max-w-[480px] bg-[#F0F7F2] px-3 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-3 text-[#0A3D30] sm:px-4">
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

      <div className="mb-3">
        <FirebasePushOptIn />
      </div>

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
              const count = notifications.filter((notification) =>
                matchesNotificationFilter(notification, option.id),
              ).length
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
          ) : activeFilter === "all" ? (
            <div aria-label="Your notifications grouped by category" className="space-y-5">
              {categoryGroups.map((group) => {
                const groupNotifications = filteredNotifications.filter((notification) =>
                  matchesNotificationFilter(notification, group.category),
                )
                if (!groupNotifications.length) return null
                const groupToday = groupNotifications.filter((notification) => isToday(notification.date))
                const groupEarlier = groupNotifications.filter((notification) => !isToday(notification.date))
                return (
                  <section key={group.category} aria-label={`${group.title} notifications`} className="space-y-3">
                    <h2 className="px-1 text-sm font-extrabold text-[#0A3D30]">{group.title}</h2>
                    {groupToday.length > 0 && (
                      <NotificationGroup
                        title="Today"
                        notifications={groupToday}
                        readIds={readIds}
                        memberId={user.id}
                        interactions={interactions}
                        onSubmitInteraction={submitInteraction}
                        onMarkAsRead={markAsRead}
                      />
                    )}
                    {groupEarlier.length > 0 && (
                      <NotificationGroup
                        title="Earlier"
                        notifications={groupEarlier}
                        readIds={readIds}
                        memberId={user.id}
                        interactions={interactions}
                        onSubmitInteraction={submitInteraction}
                        onMarkAsRead={markAsRead}
                      />
                    )}
                  </section>
                )
              })}
            </div>
          ) : (
            <div aria-label="Your notifications" className="space-y-5">
              {todayNotifications.length > 0 && (
                <NotificationGroup
                  title="Today"
                  notifications={todayNotifications}
                  readIds={readIds}
                  memberId={user.id}
                  interactions={interactions}
                  onSubmitInteraction={submitInteraction}
                  onMarkAsRead={markAsRead}
                />
              )}
              {earlierNotifications.length > 0 && (
                <NotificationGroup
                  title={todayNotifications.length > 0 ? "Earlier" : "Recent"}
                  notifications={earlierNotifications}
                  readIds={readIds}
                  memberId={user.id}
                  interactions={interactions}
                  onSubmitInteraction={submitInteraction}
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
  memberId,
  interactions,
  onSubmitInteraction,
  onMarkAsRead,
}: {
  title: string
  notifications: MemberNotification[]
  readIds: string[]
  memberId: string
  interactions: NotificationInteractions
  onSubmitInteraction: (
    targetType: InteractionTargetType,
    targetId: string,
    action: "comment" | "reaction",
    value: string,
    parentCommentId?: string,
    reactionCommentId?: string,
  ) => Promise<void>
  onMarkAsRead: (id: string) => void
}) {
  return (
    <section aria-label={`${title} notifications`}>
      <h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-[.08em] text-[#718077]">
        {title}
      </h2>
      <div className="space-y-2.5">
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
              className={`relative flex items-start gap-2 overflow-hidden rounded-2xl border px-3 py-2 shadow-[0_2px_8px_rgba(12,78,61,.035)] transition-colors motion-reduce:transition-none ${
                isRead
                  ? "border-[#DCE9DF] bg-white"
                  : "border-[#B7DCC4] bg-[#F8FCF9] shadow-[0_3px_10px_rgba(12,104,75,.07)]"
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
                  <div className="flex shrink-0 items-center gap-1.5">
                    {(notification.category === "system" || notification.category === "announcement") && (
                      <span className="rounded-full bg-[#EAF0F4] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#536978]">
                        System
                      </span>
                    )}
                    {!isRead && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#DDF3E5] px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-[#08784F]">
                        <span aria-hidden="true" className="size-1.5 rounded-full bg-[#08784F]" />
                        New
                      </span>
                    )}
                  </div>
                </div>
                <p className={`break-words text-[12px] leading-[1.4] ${isRead ? "text-[#58736A]" : "text-[#355A4A]"}`}>
                  {notification.message}
                </p>
                <p className={`mt-0.5 text-[10px] ${isRead ? "text-[#87958D]" : "text-[#688078]"}`}>
                  {formatNotificationDate(notification.date)}
                </p>
                {notification.interactionTarget && (
                  <NotificationEngagement
                    target={notification.interactionTarget}
                    memberId={memberId}
                    interactions={interactions}
                    onSubmitInteraction={onSubmitInteraction}
                  />
                )}
              </div>
              {!isRead && (
                <button
                  type="button"
                  onClick={() => onMarkAsRead(notification.id)}
                  aria-label={`Mark ${notification.title.toLowerCase()} as read`}
                  title="Mark as read"
                  className="grid size-9 shrink-0 place-items-center self-center rounded-full text-[#0F7A57] transition hover:bg-[#DDF3EA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0C684B] motion-reduce:transition-none"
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

function NotificationEngagement({
  target,
  memberId,
  interactions,
  onSubmitInteraction,
}: {
  target: { type: "activity" | "contribution"; id: string }
  memberId: string
  interactions: NotificationInteractions
  onSubmitInteraction: (
    targetType: InteractionTargetType,
    targetId: string,
    action: "comment" | "reaction",
    value: string,
    parentCommentId?: string,
    reactionCommentId?: string,
  ) => Promise<void>
}) {
  const [content, setContent] = useState("")
  const [replyContent, setReplyContent] = useState("")
  const [replyToId, setReplyToId] = useState<string | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [showAllComments, setShowAllComments] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const comments = interactions.comments.filter(
    (comment) => comment.targetType === target.type && comment.targetId === target.id,
  )
  const reactions = interactions.reactions.filter(
    (reaction) => reaction.targetType === target.type && reaction.targetId === target.id,
  )
  const topLevelComments = comments.filter((comment) => !comment.parentCommentId)
  const visibleComments = showAllComments ? topLevelComments : topLevelComments.slice(0, 3)

  const submit = async (
    action: "comment" | "reaction",
    value: string,
    parentCommentId?: string,
    reactionCommentId?: string,
  ) => {
    setBusy(true)
    setError("")
    try {
      await onSubmitInteraction(
        target.type,
        target.id,
        action,
        value,
        action === "comment" ? parentCommentId : undefined,
        reactionCommentId,
      )
      if (action === "comment" && parentCommentId) {
        setReplyContent("")
        setReplyToId(null)
      } else if (action === "comment") {
        setContent("")
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unable to save your update.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-1">
      <div className="flex min-h-9 items-center gap-1.5">
        {reactionOptions.map(({ emoji, label, Icon }) => {
          const matchingReactions = reactions.filter((reaction) => reaction.emoji === emoji)
          const reacted = matchingReactions.some((reaction) => reaction.memberId === memberId)
          return (
            <button
              key={label}
              type="button"
              disabled={busy}
              onClick={() => void submit("reaction", emoji)}
              aria-label={`${reacted ? "Remove" : "Add"} ${label.toLowerCase()} reaction${matchingReactions.length ? `, ${matchingReactions.length} total` : ""}`}
              aria-pressed={reacted}
              title={label}
              className={`inline-flex min-h-9 min-w-9 items-center justify-center gap-1 rounded-full px-2 text-xs transition disabled:opacity-50 motion-reduce:transition-none ${
                reacted
                  ? emoji === "❤️" ? "bg-[#FFF0F2] text-[#D43F5E]" : "bg-[#EDF5FC] text-[#1769AA]"
                  : "text-[#58736A] hover:bg-[#F0F7F2] hover:text-[#0A3D30]"
              }`}
            >
              <Icon aria-hidden="true" className="size-[17px]" strokeWidth={1.8} fill={reacted ? "currentColor" : "none"} />
              {matchingReactions.length > 0 && <span>{matchingReactions.length}</span>}
            </button>
          )
        })}
        {comments.length > 0 && (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((open) => !open)}
            className="inline-flex min-h-9 items-center gap-1 rounded-full px-2 text-xs font-semibold text-[#48665A] hover:bg-[#F0F7F2] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0C684B]"
          >
            <MessageCircle aria-hidden="true" className="size-4" />
            <span>{comments.length} {comments.length === 1 ? "comment" : "comments"}</span>
            <span className="hidden min-[380px]:inline">{expanded ? "· Hide" : "· View"}</span>
          </button>
        )}
        <button
          type="button"
          aria-label={expanded ? "Collapse comments" : "Expand comments"}
          aria-expanded={expanded}
          onClick={() => setExpanded((open) => !open)}
          className="ml-auto grid size-9 shrink-0 place-items-center rounded-full text-[#58736A] hover:bg-[#F0F7F2] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0C684B]"
        >
          {expanded ? <ChevronDown aria-hidden="true" className="size-4" /> : <ChevronRight aria-hidden="true" className="size-4" />}
        </button>
      </div>
      {expanded && (
        <div className="mt-2 border-t border-[#E5EEE7] pt-2.5">
          {visibleComments.length > 0 ? (
            <div className="divide-y divide-[#E8EFE9]">
              {visibleComments.map((comment) => {
                const replies = comments.filter((reply) => reply.parentCommentId === comment.id)
                const commentLikes = interactions.reactions.filter(
                  (reaction) => reaction.targetType === "comment" && reaction.targetId === comment.id && reaction.emoji === "👍",
                )
                const commentLoves = interactions.reactions.filter(
                  (reaction) => reaction.targetType === "comment" && reaction.targetId === comment.id && reaction.emoji === "❤️",
                )
                const liked = commentLikes.some((reaction) => reaction.memberId === memberId)
                const loved = commentLoves.some((reaction) => reaction.memberId === memberId)
                return (
                  <div key={comment.id} className="py-2 first:pt-0">
                    <div className="flex items-start gap-2">
                      <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-[#DDF3EA] text-[10px] font-bold text-[#0C684B]">
                        {comment.memberName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className="text-xs font-bold text-[#0A3D30]">{comment.memberName}</span>
                          <time className="text-[10px] text-[#87958D]" dateTime={comment.createdAt}>
                            {formatNotificationDate(comment.createdAt)}
                          </time>
                        </div>
                        <p className="mt-0.5 whitespace-pre-wrap break-words text-xs leading-relaxed text-[#355A4A]">{comment.content}</p>
                        <div className="mt-1 flex items-center gap-3">
                          <button
                            type="button"
                            disabled={busy}
                            aria-pressed={liked}
                            onClick={() => void submit("reaction", "👍", undefined, comment.id)}
                            className={`inline-flex min-h-8 items-center gap-1 text-[11px] font-semibold ${liked ? "text-[#1769AA]" : "text-[#718077] hover:text-[#1769AA]"}`}
                          >
                            <ThumbsUp aria-hidden="true" className="size-3.5" fill={liked ? "currentColor" : "none"} />
                            Like{commentLikes.length > 0 ? ` ${commentLikes.length}` : ""}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            aria-label={`${loved ? "Remove" : "Add"} love reaction${commentLoves.length ? `, ${commentLoves.length} total` : ""}`}
                            aria-pressed={loved}
                            onClick={() => void submit("reaction", "❤️", undefined, comment.id)}
                            className={`inline-flex min-h-8 items-center gap-1 text-[11px] font-semibold ${loved ? "text-[#D43F5E]" : "text-[#718077] hover:text-[#D43F5E]"}`}
                          >
                            <Heart aria-hidden="true" className="size-3.5" fill={loved ? "currentColor" : "none"} />
                            Love{commentLoves.length > 0 ? ` ${commentLoves.length}` : ""}
                          </button>
                          <button
                            type="button"
                            onClick={() => setReplyToId(replyToId === comment.id ? null : comment.id)}
                            className="min-h-8 text-[11px] font-semibold text-[#17694A] hover:underline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0C684B]"
                          >
                            {replyToId === comment.id ? "Cancel" : "Reply"}
                          </button>
                        </div>
                        {replies.length > 0 && (
                          <div className="mt-1 space-y-2 border-l-2 border-[#E1EBE3] pl-2.5">
                            {replies.map((reply) => {
                              const replyLikes = interactions.reactions.filter(
                                (reaction) => reaction.targetType === "comment" && reaction.targetId === reply.id && reaction.emoji === "👍",
                              )
                              const replyLoves = interactions.reactions.filter(
                                (reaction) => reaction.targetType === "comment" && reaction.targetId === reply.id && reaction.emoji === "❤️",
                              )
                              const replyLiked = replyLikes.some((reaction) => reaction.memberId === memberId)
                              const replyLoved = replyLoves.some((reaction) => reaction.memberId === memberId)
                              return (
                                <div key={reply.id} className="flex items-start gap-2">
                                  <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-[#EAF0F4] text-[9px] font-bold text-[#536978]">
                                    {reply.memberName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-baseline gap-x-2">
                                      <span className="text-[11px] font-bold text-[#0A3D30]">{reply.memberName}</span>
                                      <time className="text-[10px] text-[#87958D]" dateTime={reply.createdAt}>{formatNotificationDate(reply.createdAt)}</time>
                                    </div>
                                    <p className="mt-0.5 whitespace-pre-wrap break-words text-xs text-[#355A4A]">{reply.content}</p>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      aria-pressed={replyLiked}
                                      onClick={() => void submit("reaction", "👍", undefined, reply.id)}
                                      className={`mt-0.5 inline-flex min-h-8 items-center gap-1 text-[11px] font-semibold ${replyLiked ? "text-[#1769AA]" : "text-[#718077] hover:text-[#1769AA]"}`}
                                    >
                                      <ThumbsUp aria-hidden="true" className="size-3.5" fill={replyLiked ? "currentColor" : "none"} />
                                      Like{replyLikes.length > 0 ? ` ${replyLikes.length}` : ""}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      aria-label={`${replyLoved ? "Remove" : "Add"} love reaction${replyLoves.length ? `, ${replyLoves.length} total` : ""}`}
                                      aria-pressed={replyLoved}
                                      onClick={() => void submit("reaction", "❤️", undefined, reply.id)}
                                      className={`inline-flex min-h-8 items-center gap-1 text-[11px] font-semibold ${replyLoved ? "text-[#D43F5E]" : "text-[#718077] hover:text-[#D43F5E]"}`}
                                    >
                                      <Heart aria-hidden="true" className="size-3.5" fill={replyLoved ? "currentColor" : "none"} />
                                      Love{replyLoves.length > 0 ? ` ${replyLoves.length}` : ""}
                                    </button>
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        )}
                        {replyToId === comment.id && (
                          <form
                            className="mt-1 flex items-center gap-2"
                            onSubmit={(event) => {
                              event.preventDefault()
                              if (replyContent.trim()) void submit("comment", replyContent.trim(), comment.id)
                            }}
                          >
                            <label className="sr-only" htmlFor={`reply-${comment.id}`}>Reply to {comment.memberName}</label>
                            <input
                              id={`reply-${comment.id}`}
                              value={replyContent}
                              maxLength={500}
                              disabled={busy}
                              onChange={(event) => setReplyContent(event.target.value)}
                              placeholder={`Reply to ${comment.memberName}...`}
                              className="min-h-9 min-w-0 flex-1 rounded-lg border border-[#DDE9E0] bg-white px-2.5 text-xs text-[#0A3D30] outline-none focus:border-[#08784F] focus:ring-2 focus:ring-[#08784F]/15"
                            />
                            <button type="submit" disabled={busy || !replyContent.trim()} className="min-h-9 rounded-lg bg-[#08784F] px-3 text-xs font-bold text-white hover:bg-[#075F3E] disabled:opacity-50">
                              {busy ? "Sending…" : "Reply"}
                            </button>
                          </form>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="py-2 text-xs text-[#718077]">No comments yet. Start the conversation.</p>
          )}
          {topLevelComments.length > 3 && (
            <button
              type="button"
              onClick={() => setShowAllComments((show) => !show)}
              className="mt-1 min-h-9 text-xs font-bold text-[#17694A] hover:underline"
            >
              {showAllComments ? "Show fewer comments" : `View ${topLevelComments.length - 3} more comments`}
            </button>
          )}
          <form
            className="mt-2 flex items-center gap-2 border-t border-[#E8EFE9] pt-2"
            onSubmit={(event) => {
              event.preventDefault()
              if (content.trim()) void submit("comment", content.trim())
            }}
          >
            <label className="sr-only" htmlFor={`comment-${target.type}-${target.id}`}>Add a comment</label>
            <input
              id={`comment-${target.type}-${target.id}`}
              value={content}
              maxLength={500}
              disabled={busy}
              onChange={(event) => setContent(event.target.value)}
              placeholder="Write a comment..."
              className="min-h-10 min-w-0 flex-1 rounded-lg border border-[#DDE9E0] bg-white px-2.5 text-xs text-[#0A3D30] outline-none focus:border-[#08784F] focus:ring-2 focus:ring-[#08784F]/15"
            />
            <button type="submit" disabled={busy || !content.trim()} className="min-h-10 rounded-lg bg-[#08784F] px-3 text-xs font-bold text-white hover:bg-[#075F3E] disabled:opacity-50">
              {busy ? "Sending…" : "Comment"}
            </button>
          </form>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-xs text-[#A63F36]">{error}</p>}
    </div>
  )
}
