export type MemberNotification = {
  id: string
  category: "event" | "contribution" | "system" | "announcement"
  interactionTarget?: { type: "activity" | "contribution"; id: string }
  trigger?: string | null
  referenceId?: string | null
  title: string
  message: string
  date: string
  status?: "present" | "missed" | "excused" | "paid" | "pending"
}

type NotificationActivity = {
  id: string
  name: string
  date: string
  createdAt?: string
  recordedAt?: string | null
  time?: string | null
  location?: string | null
  attendanceStatus?: string
}

type NotificationContribution = {
  id: string
  name: string
  date: string
  eventCreatedAt?: string
  amount: number
  contributedAt?: string | null
}

type NotificationAnnouncement = {
  id: string | number
  author?: string
  content: string
  time?: string
  createdAt?: string
}

export type NotificationComment = {
  id: string
  memberId: string
  memberName: string
  targetType: "activity" | "contribution"
  targetId: string
  parentCommentId?: string | null
  targetName: string
  content: string
  createdAt: string
}

export type NotificationReactionNotice = {
  id: string
  memberId: string
  memberName: string
  recipientMemberId: string
  emoji: string
  targetName: string
  commentContent: string
  createdAt: string
}

function isValidDate(value?: string | null) {
  return Boolean(value && !Number.isNaN(new Date(value).getTime()))
}

function isRecent(value: string) {
  const date = new Date(value)
  const now = new Date()
  const earliest = new Date(now)
  earliest.setDate(earliest.getDate() - 30)
  return date >= earliest && date <= now
}

function isNearFuture(value: string) {
  const date = new Date(value)
  const now = new Date()
  const latest = new Date(now)
  latest.setDate(latest.getDate() + 30)
  return date >= now && date <= latest
}

export function buildMemberNotifications({
  activities,
  contributions,
  announcements,
  comments = [],
  reactionNotices = [],
  currentMemberId,
}: {
  activities: NotificationActivity[]
  contributions: NotificationContribution[]
  announcements: NotificationAnnouncement[]
  comments?: NotificationComment[]
  reactionNotices?: NotificationReactionNotice[]
  currentMemberId?: string
}): MemberNotification[] {
  const notifications: MemberNotification[] = [
    ...activities
      .filter((activity) => {
        const addedAt = activity.createdAt || activity.date
        return (
          isValidDate(addedAt) &&
          (activity.createdAt ? isRecent(addedAt) : isNearFuture(addedAt))
        )
      })
      .map((activity) => ({
        id: `event-${activity.id}`,
        category: "event" as const,
        interactionTarget: { type: "activity" as const, id: activity.id },
        title: "New activity",
        message: `${activity.name} · ${new Date(activity.date).toLocaleDateString()}${activity.time ? ` · ${activity.time}` : ""}${activity.location ? ` · ${activity.location}` : ""}`,
        date: activity.createdAt || activity.date,
      })),
    ...activities
      .filter(
        (activity) =>
          activity.attendanceStatus &&
          activity.attendanceStatus !== "Not recorded" &&
          activity.recordedAt &&
          isValidDate(activity.recordedAt) &&
          isRecent(activity.recordedAt),
      )
      .map((activity) => {
        const status = activity.attendanceStatus?.toLowerCase()
        const attendanceStatus: "present" | "excused" | "missed" =
          status === "present" ? "present" : status === "excused" ? "excused" : "missed"
        return {
          id: `attendance-${activity.id}-${attendanceStatus}-${activity.recordedAt}`,
          category: "system" as const,
          title:
            attendanceStatus === "present"
              ? "Attendance recorded"
              : attendanceStatus === "excused"
                ? "Absence excused"
                : "Attendance missed",
          message: `${activity.name} · ${attendanceStatus === "missed" ? "Missed" : attendanceStatus === "excused" ? "Excused" : "Present"}`,
          date: activity.recordedAt || activity.date,
          status: attendanceStatus,
        }
      }),
    ...contributions
      .filter(
        (contribution) =>
          Boolean(
            contribution.eventCreatedAt &&
              isValidDate(contribution.eventCreatedAt) &&
              isRecent(contribution.eventCreatedAt),
          ),
      )
      .map((contribution) => {
        const isPaid = Number(contribution.amount) > 0
        return {
          id: `contribution-event-${contribution.id}`,
          category: "contribution" as const,
          interactionTarget: { type: "contribution" as const, id: contribution.id },
          title: "New contribution event",
          message: `${contribution.name} · ${isPaid ? "Paid" : "Pending"}`,
          date: contribution.eventCreatedAt || contribution.date,
          status: isPaid ? ("paid" as const) : ("pending" as const),
        }
      }),
    ...contributions
      .filter((contribution) => {
        const isPaid = Number(contribution.amount) > 0
        const relevantDate = isPaid
          ? contribution.contributedAt || contribution.date
          : contribution.date
        return isValidDate(relevantDate) &&
          (isPaid
            ? isRecent(relevantDate)
            : !(
                contribution.eventCreatedAt &&
                isRecent(contribution.eventCreatedAt)
              ) && isNearFuture(relevantDate))
      })
      .map((contribution) => {
        const isPaid = Number(contribution.amount) > 0
        const date = isPaid
          ? contribution.contributedAt || contribution.date
          : contribution.date
        return {
          id: `contribution-${contribution.id}-${isPaid ? `paid-${date}` : "pending"}`,
          category: isPaid ? ("system" as const) : ("contribution" as const),
          title: isPaid ? "Contribution received" : "Contribution pending",
          message: `${contribution.name} · ${isPaid ? "Paid" : "Pending"}`,
          date,
          status: isPaid ? ("paid" as const) : ("pending" as const),
        }
      }),
    ...announcements
      .filter((announcement) => {
        const date = announcement.time || announcement.createdAt
        return Boolean(announcement.content && date && isValidDate(date) && isRecent(date))
      })
      .map((announcement) => ({
        id: `announcement-${announcement.id}`,
        category: "announcement" as const,
        title: "Admin announcement",
        message: `${announcement.author ? `${announcement.author}: ` : ""}${announcement.content}`,
        date: announcement.time || announcement.createdAt || new Date(0).toISOString(),
      })),
    ...comments
      .filter((comment) => comment.memberId !== currentMemberId && isRecent(comment.createdAt))
      .map((comment) => ({
        id: `comment-${comment.id}`,
        category: "system" as const,
        title: "New comment",
        message: `${comment.memberName} commented on ${comment.targetName}: ${comment.content}`,
        date: comment.createdAt,
      })),
    ...reactionNotices
      .filter(
        (reaction) =>
          reaction.recipientMemberId === currentMemberId &&
          reaction.memberId !== currentMemberId &&
          isRecent(reaction.createdAt),
      )
      .map((reaction) => ({
        id: `reaction-${reaction.id}`,
        category: "system" as const,
        title: "New reaction",
        message: `${reaction.memberName} ${reaction.emoji === "❤️" ? "loved" : "liked"} your comment on ${reaction.targetName}: ${reaction.commentContent}`,
        date: reaction.createdAt,
      })),
  ]

  return notifications
    .filter((notification) => isValidDate(notification.date))
    .sort((first, second) => new Date(second.date).getTime() - new Date(first.date).getTime())
    .slice(0, 100)
}

function storageKey(memberId: string) {
  return `member-notification-read:${memberId}`
}

function viewedStorageKey(memberId: string) {
  return `member-notification-viewed:${memberId}`
}

function dispatchViewedChange(memberId: string) {
  window.dispatchEvent(
    new CustomEvent("member-notification-view-change", { detail: { memberId } }),
  )
}

export function readMemberNotificationIds(memberId: string) {
  try {
    const value = window.localStorage.getItem(storageKey(memberId))
    if (!value) return []
    const parsed: unknown = JSON.parse(value)
    if (Array.isArray(parsed) && parsed.every((id) => typeof id === "string")) return parsed
    console.error("Stored member notification state has an invalid format.")
  } catch (error) {
    console.error("Unable to read member notification state.", error)
  }
  return []
}

export function readViewedMemberNotificationIds(memberId: string) {
  try {
    const value = window.localStorage.getItem(viewedStorageKey(memberId))
    if (!value) return []
    const parsed: unknown = JSON.parse(value)
    if (Array.isArray(parsed) && parsed.every((id) => typeof id === "string")) return parsed
    console.error("Stored viewed member notification state has an invalid format.")
  } catch (error) {
    console.error("Unable to read viewed member notification state.", error)
  }
  return []
}

export function markMemberNotificationsViewed(memberId: string, ids: string[]) {
  try {
    const viewedIds = readViewedMemberNotificationIds(memberId)
    window.localStorage.setItem(
      viewedStorageKey(memberId),
      JSON.stringify([...new Set([...viewedIds, ...ids])]),
    )
    dispatchViewedChange(memberId)
  } catch (error) {
    console.error("Unable to save viewed member notification state.", error)
  }
}

export function saveMemberNotificationIds(memberId: string, ids: string[]) {
  try {
    window.localStorage.setItem(storageKey(memberId), JSON.stringify([...new Set(ids)]))
  } catch (error) {
    console.error("Unable to save member notification state.", error)
  }
}
