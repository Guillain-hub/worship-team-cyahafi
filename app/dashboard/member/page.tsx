"use client"

import Link from "next/link"
import { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowRight,
  Bell,
  BellRing,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  Clock3,
  CircleAlert,
  HandCoins,
  MapPin,
  UserRound,
  Wallet,
} from "lucide-react"
import { useAuth } from "@/components/auth-provider"
import { DashboardSkeleton } from "@/components/ui/dashboard-skeleton"
import {
  buildMemberNotifications,
  readViewedMemberNotificationIds,
  type NotificationComment,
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

type ContributionRecord = {
  id: string
  name: string
  type?: string | null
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

function localDate(value?: string | null) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function formatDate(value: Date | string) {
  const date = value instanceof Date ? value : new Date(value)
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

function isRecentDate(value?: string | null) {
  if (!value) return false
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return false
  const earliest = new Date()
  earliest.setDate(earliest.getDate() - 30)
  return date >= earliest && date <= new Date()
}

function isWithinLast24Hours(value?: string | null) {
  if (!value) return false
  const timestamp = new Date(value).getTime()
  const now = Date.now()
  return !Number.isNaN(timestamp) && timestamp <= now && timestamp >= now - 24 * 60 * 60 * 1000
}

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase()
}

export default function MemberPage() {
  const router = useRouter()
  const { user } = useAuth()
  const [activities, setActivities] = useState<Activity[]>([])
  const [contributions, setContributions] = useState<ContributionRecord[]>([])
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [notificationComments, setNotificationComments] = useState<NotificationComment[]>([])
  const [notificationReactionNotices, setNotificationReactionNotices] = useState<NotificationReactionNotice[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [viewedNotificationIds, setViewedNotificationIds] = useState<string[]>([])
  const [notificationStateReady, setNotificationStateReady] = useState(false)
  const [inboxUnreadCount, setInboxUnreadCount] = useState(0)
  const [showAllContributions, setShowAllContributions] = useState(false)
  const [showAllRecentActivities, setShowAllRecentActivities] = useState(false)

  const loadData = useCallback(async (showLoading = true) => {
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
        throw new Error(memberData.error || "Unable to load your member profile.")
      }
      if (!activitiesResponse.ok) {
        throw new Error(activitiesData.error || "Unable to load upcoming activities.")
      }
      if (!contributionsResponse.ok) {
        throw new Error(contributionsData.error || "Unable to load your contribution history.")
      }

      const memberAttendance = new Map<string, { status: string; recordedAt?: string | null }>(
        (memberData.attendance || []).map((record: {
          id: string
          status: string
          recordedAt?: string | null
        }) => [
          record.id,
          { status: record.status, recordedAt: record.recordedAt },
        ]),
      )
      const normalizedActivities: Activity[] = (activitiesData.activities || []).map(
        (activity: Activity) => ({
          ...activity,
          attendanceStatus: memberAttendance.get(activity.id)?.status || "Not recorded",
          recordedAt: memberAttendance.get(activity.id)?.recordedAt,
        }),
      )
      const baseNotifications = buildMemberNotifications({
        activities: normalizedActivities,
        contributions: contributionsData.contributions || [],
        announcements: announcementsData.announcements || [],
      })
      const query = new URLSearchParams()
      for (const notification of baseNotifications) {
        const target = notification.interactionTarget
        if (target) query.append(target.type, target.id)
      }
      const interactionsResponse = query.size
        ? await fetch(`/api/member-notifications/interactions?${query}`, { cache: "no-store" })
        : null
      const interactionsData = interactionsResponse
        ? await interactionsResponse.json()
        : { comments: [] }
      if (interactionsResponse && !interactionsResponse.ok) {
        throw new Error(interactionsData.error || "Unable to load comment notifications.")
      }
      setActivities(normalizedActivities)
      setAnnouncements(announcementsData.announcements || [])
      setContributions(contributionsData.contributions || [])
      setNotificationComments(interactionsData.comments || [])
      setNotificationReactionNotices(interactionsData.reactionNotices || [])
    } catch (error) {
      console.error("Unable to load member dashboard data.", error)
      if (showLoading) {
        setLoadError(error instanceof Error ? error.message : "Please try again.")
      }
    } finally {
      if (showLoading) setLoading(false)
    }
  }, [user])

  useEffect(() => {
    if (user) void loadData()
  }, [loadData, user])

  useEffect(() => {
    if (!user) return
    const refresh = () => {
      if (document.visibilityState === "visible") void loadData(false)
    }
    const interval = window.setInterval(refresh, 20_000)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [loadData, user])

  useEffect(() => {
    if (!user || loading || loadError) return
    setNotificationStateReady(false)
    setViewedNotificationIds(readViewedMemberNotificationIds(user.id))
    setNotificationStateReady(true)

    const syncViewedNotifications = (event: StorageEvent) => {
      if (event.key === `member-notification-viewed:${user.id}`) {
        setViewedNotificationIds(readViewedMemberNotificationIds(user.id))
      }
    }
    const syncSameTabViewedNotifications = (event: Event) => {
      if (
        event instanceof CustomEvent &&
        event.detail?.memberId === user.id
      ) {
        setViewedNotificationIds(readViewedMemberNotificationIds(user.id))
      }
    }
    window.addEventListener("storage", syncViewedNotifications)
    window.addEventListener("member-notification-view-change", syncSameTabViewedNotifications)
    return () => {
      window.removeEventListener("storage", syncViewedNotifications)
      window.removeEventListener("member-notification-view-change", syncSameTabViewedNotifications)
    }
  }, [user, loading, loadError])

  useEffect(() => {
    if (!user) return
    const loadInboxCount = async () => {
      try {
        const response = await fetch("/api/notifications", { cache: "no-store" })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || "Unable to load notification count.")
        setInboxUnreadCount(
          (result.notifications || []).filter((notification: { readAt?: string | null }) => !notification.readAt).length,
        )
      } catch (error) {
        console.error("Unable to load saved notification count.", error)
      }
    }
    void loadInboxCount()
    const sync = (event: Event) => {
      if (event instanceof CustomEvent && event.detail?.memberId === user.id) void loadInboxCount()
    }
    window.addEventListener("member-notification-read-change", sync)
    return () => window.removeEventListener("member-notification-read-change", sync)
  }, [user])

  const notifications = useMemo(
    () => buildMemberNotifications({
      activities,
      contributions,
      announcements,
      comments: notificationComments,
      reactionNotices: notificationReactionNotices,
      currentMemberId: user?.id,
    }),
    [activities, contributions, announcements, notificationComments, notificationReactionNotices, user?.id],
  )
  const unreadCount = notificationStateReady
    ? notifications.filter((notification) => !viewedNotificationIds.includes(notification.id)).length + inboxUnreadCount
    : 0

  const rwf = (amount: number) =>
    `RWF ${new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(amount)}`

  if (!user) return null

  if (loading) {
    return (
      <div className="py-4">
        <DashboardSkeleton message="Loading your member dashboard" cards={3} rows={3} />
      </div>
    )
  }

  if (loadError) {
    return (
      <section
        role="alert"
        className="mx-auto my-8 flex max-w-xl flex-col items-center rounded-3xl border border-[#D7E6DC] bg-white px-6 py-10 text-center shadow-sm"
      >
        <span className="grid size-12 place-items-center rounded-full bg-[#DDF3EA] text-[#0C684B]">
          <CalendarDays aria-hidden="true" className="size-6" />
        </span>
        <h1 className="mt-4 text-lg font-bold text-[#0A3D30]">Unable to load your home</h1>
        <p className="mt-2 max-w-sm text-sm text-[#58736A]">{loadError}</p>
        <button
          type="button"
          onClick={() => void loadData()}
          className="mt-5 min-h-11 rounded-full bg-[#0C684B] px-6 text-sm font-bold text-white hover:bg-[#09563E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0C684B]"
        >
          Try again
        </button>
      </section>
    )
  }

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const upcoming = activities
    .filter((activity) => {
      const date = localDate(activity.date)
      return date && date >= today
    })
    .sort((first, second) => new Date(first.date).getTime() - new Date(second.date).getTime())
    .slice(0, 3)

  const paidContributions = contributions.filter((contribution) => Number(contribution.amount) > 0)
  const pendingContributions = contributions.filter((contribution) => Number(contribution.amount) <= 0)
  const attendanceRecords = activities.filter((activity) => {
    const status = activity.attendanceStatus?.toLowerCase()
    return status === "present" || status === "absent" || status === "missed"
  })
  const presentCount = attendanceRecords.filter(
    (activity) => activity.attendanceStatus?.toLowerCase() === "present",
  ).length
  const attendancePercentage = attendanceRecords.length
    ? Math.round((presentCount / attendanceRecords.length) * 100)
    : 0
  const recentActivities = activities
    .filter((activity) => {
      const hasAttendance = activity.attendanceStatus !== "Not recorded"
      const recentAttendance = hasAttendance && isRecentDate(activity.recordedAt || activity.date)
      const recentActivity = isRecentDate(activity.createdAt)
      return recentAttendance || recentActivity
    })
    .sort((first, second) => {
      const firstDate = first.recordedAt || first.createdAt || first.date
      const secondDate = second.recordedAt || second.createdAt || second.date
      return new Date(secondDate).getTime() - new Date(firstDate).getTime()
    })
  const displayedRecentActivities = showAllRecentActivities
    ? recentActivities
    : recentActivities.slice(0, 3)
  const displayedContributions = showAllContributions ? contributions : contributions.slice(0, 3)

  const firstName = user.fullName.trim().split(/\s+/)[0] || user.fullName

  return (
    <div className="mx-auto min-h-[calc(100vh-5rem)] max-w-[480px] overflow-hidden rounded-[28px] bg-gradient-to-b from-[#EAF5F0] via-[#E7F4EF] to-[#EAF6F1] px-4 pb-8 pt-5 text-[#0A3D30] sm:px-5">
      <header className="relative isolate -mx-4 -mt-5 mb-5 flex items-center gap-3 overflow-hidden rounded-b-[30px] bg-gradient-to-br from-[#064B35] via-[#08734B] to-[#0A4E38] px-5 pb-6 pt-[calc(1.25rem+env(safe-area-inset-top))] text-white shadow-[0_12px_28px_rgba(5,84,59,.18)]">
        <img
          src="/uploads/pinter.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 -z-20 size-full object-cover object-center"
        />
        <span
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-gradient-to-r from-[#042B20]/90 via-[#064B35]/80 to-[#064B35]/55"
        />
        <div className="relative grid size-14 shrink-0 place-items-center rounded-full border-2 border-white/25 bg-white/10 text-base font-bold text-white shadow-sm backdrop-blur-sm">
          {initials(user.fullName) || <UserRound aria-hidden="true" className="size-6" />}
        </div>
        <div className="relative min-w-0 flex-1">
          <p className="text-xs font-semibold text-white/75">Worship Team Cyahafi</p>
          <h1 className="truncate text-xl font-bold leading-tight text-white">Hi, {firstName}</h1>
          <p className="mt-1 text-xs leading-5 text-white/80">
            Glad to have you here. Stay connected with your community.
          </p>
        </div>
        <div className="relative flex shrink-0 items-center gap-1.5">
          <Link
            href="/dashboard/member/notifications"
            aria-label={`Notifications, ${unreadCount} unread`}
            className="relative grid size-10 place-items-center rounded-full border border-white/20 bg-white/10 text-white shadow-sm backdrop-blur-sm hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {unreadCount > 0 ? (
              <BellRing aria-hidden="true" className="notification-bell-ring size-[19px]" />
            ) : (
              <Bell aria-hidden="true" className="size-[18px]" />
            )}
            <span
              aria-hidden="true"
              className="absolute -right-1 -top-1 grid min-h-5 min-w-5 place-items-center rounded-full border-2 border-[#0C4E3D] bg-[#D33D43] px-1 text-[10px] font-extrabold leading-none text-white"
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          </Link>
          <button
            type="button"
            aria-label="Open settings"
            onClick={() => router.push("/dashboard/settings")}
            className="grid size-10 place-items-center rounded-full border border-white/20 bg-white/10 text-white shadow-sm backdrop-blur-sm hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <UserRound aria-hidden="true" className="size-[18px]" />
          </button>
        </div>
      </header>

      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#0A3D30]">Upcoming Events</h2>
          <CalendarDays aria-hidden="true" className="size-5 text-[#0F7A57]" />
        </div>
        <div className="space-y-3">
          {upcoming.length === 0 ? (
            <div className="rounded-2xl bg-white px-4 py-5 text-sm text-[#58736A] shadow-[0_8px_24px_rgba(12,78,61,.06)]">
              No upcoming events right now.
            </div>
          ) : (
            upcoming.map((activity) => {
              const date = localDate(activity.date)
              return (
                <article
                  key={activity.id}
                  className="relative isolate flex min-h-[92px] items-center gap-3 overflow-hidden rounded-2xl px-3.5 py-3.5 text-white shadow-[0_8px_24px_rgba(12,78,61,.15)]"
                >
                  <img
                    src="/uploads/people%20praise.jpg"
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 -z-20 size-full object-cover object-center"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 -z-10 bg-gradient-to-r from-[#042B20]/90 via-[#064B35]/75 to-[#064B35]/45"
                  />
                  <div className="flex h-[58px] w-[50px] shrink-0 flex-col items-center justify-center rounded-xl border border-white/20 bg-white/15 text-white shadow-sm backdrop-blur-sm">
                    <span className="text-[10px] font-semibold uppercase tracking-wide">
                      {date?.toLocaleDateString("en-US", { month: "short" })}
                    </span>
                    <span className="text-xl font-bold leading-6">{date?.getDate()}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-bold text-white">{activity.name}</h3>
                    {activity.location && (
                      <p className="mt-1 flex items-center gap-1 truncate text-xs text-white/85">
                        <MapPin aria-hidden="true" className="size-3.5 shrink-0" />
                        {activity.location}
                      </p>
                    )}
                    <p className="mt-1 flex items-center gap-1 text-xs text-white/85">
                      <Clock3 aria-hidden="true" className="size-3.5" />
                      {activity.time || "Time to be announced"}
                    </p>
                  </div>
                  <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-white" />
                </article>
              )
            })
          )}
        </div>
      </section>

      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#0A3D30]">Recent Activities</h2>
            <p className="mt-0.5 text-xs text-[#58736A]">Recent events and your latest attendance</p>
          </div>
          <CalendarDays aria-hidden="true" className="size-5 text-[#0F7A57]" />
        </div>
        <div className="relative isolate mb-3 overflow-hidden rounded-2xl border border-[#BFD8C8] bg-[#064B35] px-4 py-3.5 text-white shadow-[0_6px_18px_rgba(12,78,61,.1)]">
          <img
            src="/uploads/pinter.jpg"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 -z-20 size-full object-cover object-center"
          />
          <span
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-[#042B20]/80"
          />
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-white/75">Attendance rate</p>
              <p className="mt-1 text-sm font-bold text-white">
                {attendanceRecords.length > 0
                  ? `${presentCount} of ${attendanceRecords.length} recorded`
                  : "No attendance recorded yet"}
              </p>
            </div>
            <span className="text-2xl font-extrabold leading-none text-white">
              {attendanceRecords.length > 0 ? `${attendancePercentage}%` : "—"}
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Attendance rate"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={attendancePercentage}
            className="mt-3 h-2 overflow-hidden rounded-full bg-white/25"
          >
            <div
              className="h-full rounded-full bg-[#73D7A6] transition-[width]"
              style={{ width: `${attendancePercentage}%` }}
            />
          </div>
          <p className="mt-2 text-[11px] text-white/75">
            Based on recorded attendance; excused and unrecorded activities are excluded.
          </p>
        </div>
        <div className="divide-y divide-[#E3EFEA] rounded-2xl bg-white px-4 shadow-[0_8px_24px_rgba(12,78,61,.07)]">
          {recentActivities.length === 0 ? (
            <p className="py-5 text-sm text-[#58736A]">No recent activities or attendance updates.</p>
          ) : (
            displayedRecentActivities.map((activity) => {
              const status = activity.attendanceStatus?.toLowerCase()
              const isPresent = status === "present"
              const isExcused = status === "excused"
              const hasAttendance = activity.attendanceStatus !== "Not recorded"
              const isNewActivity = !hasAttendance && isWithinLast24Hours(activity.createdAt)
              return (
                <article key={activity.id} className="flex items-center gap-3 py-3.5">
                  <span
                    className={`grid size-10 shrink-0 place-items-center rounded-full ${
                      !hasAttendance
                        ? "bg-[#E4F4E9] text-[#0F7A57]"
                        : isPresent
                          ? "bg-[#DDF3EA] text-[#0F7A57]"
                          : isExcused
                            ? "bg-[#E8F1FA] text-[#35648A]"
                            : "bg-[#FCE9E7] text-[#A63F36]"
                    }`}
                  >
                    <CalendarDays aria-hidden="true" className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-bold text-[#0A3D30]">{activity.name}</h3>
                    <p className="mt-1 text-xs text-[#467078]">
                      {hasAttendance
                        ? formatDate(activity.recordedAt || activity.date)
                        : formatDate(activity.date)}
                    </p>
                  </div>
                  {(hasAttendance || isNewActivity) && (
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${
                        !hasAttendance
                          ? "bg-[#E4F4E9] text-[#0F7A57]"
                          : isPresent
                            ? "bg-[#DDF3EA] text-[#0F7A57]"
                            : isExcused
                              ? "bg-[#E8F1FA] text-[#35648A]"
                              : "bg-[#FCE9E7] text-[#A63F36]"
                      }`}
                    >
                      {!hasAttendance ? (
                        "New"
                      ) : isPresent ? (
                        <>
                          <CircleCheck
                            aria-hidden="true"
                            className="mr-1 inline size-4 fill-[#08764F] text-white"
                          />
                          Present
                        </>
                      ) : isExcused ? (
                        "Excused"
                      ) : (
                        "Missed"
                      )}
                    </span>
                  )}
                </article>
              )
            })
          )}
        </div>
        {recentActivities.length > 3 && (
          <button
            type="button"
            onClick={() => setShowAllRecentActivities((showAll) => !showAll)}
            aria-expanded={showAllRecentActivities}
            className="mt-2 inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl text-sm font-bold text-[#0C684B] transition hover:bg-white/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0C684B]"
          >
            {showAllRecentActivities ? "Show less" : `Show more (${recentActivities.length - 3})`}
            {showAllRecentActivities ? (
              <ChevronUp aria-hidden="true" className="size-4" />
            ) : (
              <ChevronDown aria-hidden="true" className="size-4" />
            )}
          </button>
        )}
      </section>

      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#0A3D30]">Contribution Overview</h2>
            <p className="mt-0.5 text-xs text-[#58736A]">Your payment progress by event</p>
          </div>
          <Wallet aria-hidden="true" className="size-5 text-[#0F7A57]" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-[#CDE8D6] bg-white p-4 shadow-[0_4px_14px_rgba(12,78,61,.045)]">
            <p className="text-xs font-semibold text-[#58736A]">Paid</p>
            <p className="mt-1 text-2xl font-extrabold text-[#0F7A57]">{paidContributions.length}</p>
            <p className="text-xs text-[#58736A]">events</p>
          </div>
          <div className="rounded-2xl border border-[#F0DFBE] bg-white p-4 shadow-[0_4px_14px_rgba(12,78,61,.045)]">
            <p className="text-xs font-semibold text-[#58736A]">Pending</p>
            <p className="mt-1 text-2xl font-extrabold text-[#9A6714]">{pendingContributions.length}</p>
            <p className="text-xs text-[#58736A]">events</p>
          </div>
        </div>
      </section>

      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#0A3D30]">Contribution Tracker</h2>
            <p className="mt-0.5 text-xs text-[#58736A]">Current contribution for each event</p>
          </div>
          <HandCoins aria-hidden="true" className="size-5 text-[#0F7A57]" />
        </div>
        <div className="divide-y divide-[#E3EFEA] rounded-2xl bg-white px-4 shadow-[0_8px_24px_rgba(12,78,61,.07)]">
          {contributions.length === 0 ? (
            <p className="py-5 text-sm text-[#58736A]">No contribution events yet.</p>
          ) : (
            displayedContributions.map((contribution) => {
              const isPaid = Number(contribution.amount) > 0
              return (
                <article
                  key={contribution.id}
                  className={`flex items-start gap-3 py-3.5 ${
                    !isPaid ? "rounded-xl bg-[#FFF9EB] px-3" : ""
                  }`}
                >
                  <span
                    className={`grid size-10 shrink-0 place-items-center rounded-full ${
                      isPaid ? "bg-[#DDF3EA] text-[#0F7A57]" : "bg-[#FFF3DA] text-[#9A6714]"
                    }`}
                  >
                    <HandCoins aria-hidden="true" className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-bold text-[#0A3D30]">{contribution.name}</h3>
                    <p className="mt-1 text-xs text-[#467078]">{formatDate(contribution.date)}</p>
                    <p className="mt-1 text-xs font-semibold text-[#254536]">
                      Current contribution: {rwf(Number(contribution.amount) || 0)}
                    </p>
                    {!isPaid && (
                      <p className="mt-2 flex items-center gap-1.5 rounded-lg border border-[#F0D69E] bg-[#FFF3DA] px-2.5 py-2 text-xs font-extrabold text-[#80520B]">
                        <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
                        You haven’t paid yet
                      </p>
                    )}
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                      isPaid ? "bg-[#DDF3EA] text-[#0F7A57]" : "bg-[#FFF3DA] text-[#9A6714]"
                    }`}
                  >
                    {isPaid ? (
                      <CircleCheck
                        aria-hidden="true"
                        className="size-4 shrink-0 fill-[#08764F] text-white"
                      />
                    ) : (
                      <Clock3 aria-hidden="true" className="size-3.5" />
                    )}
                    {isPaid ? "Paid" : "Pending"}
                  </span>
                </article>
              )
            })
          )}
          {contributions.length > 3 && (
            <button
              type="button"
              onClick={() => setShowAllContributions((showAll) => !showAll)}
              aria-expanded={showAllContributions}
              className="flex min-h-11 w-full items-center justify-center gap-1.5 text-sm font-bold text-[#0F7A57] transition hover:text-[#09563E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0C684B]"
            >
              {showAllContributions ? "Show less" : `Show more (${contributions.length - 3})`}
              {showAllContributions ? (
                <ChevronUp aria-hidden="true" className="size-4" />
              ) : (
                <ChevronDown aria-hidden="true" className="size-4" />
              )}
            </button>
          )}
        </div>
      </section>
    </div>
  )
}
