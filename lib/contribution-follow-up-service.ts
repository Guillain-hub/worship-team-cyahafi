import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { createInboxNotifications } from "@/lib/managed-notifications"
import {
  createFollowUpMessage,
  FollowUpRecipient,
  getContributionFollowUpSnapshot,
} from "@/lib/contribution-follow-up"

type Settings = Prisma.ContributionFollowUpSettingsGetPayload<Record<string, never>>
type ReminderStage = "NEW_MONTH" | "FOLLOW_UP" | "FINAL" | "MANUAL"

function getReminderMonths(
  recipient: FollowUpRecipient,
  settings: Settings,
  stage: ReminderStage,
) {
  if (stage === "NEW_MONTH") {
    return settings.includeCurrentMonth && recipient.unpaidMonthKeys.includes(recipient.currentMonth)
      ? [recipient.currentMonth]
      : []
  }
  return recipient.unpaidMonthKeys.filter((month) =>
    (month === recipient.currentMonth && settings.includeCurrentMonth) ||
    (month < recipient.currentMonth && settings.includePreviousUnpaid),
  )
}

export async function createContributionReminderAttempts(
  settings: Settings,
  stage: ReminderStage,
  source: "manual" | "schedule",
  actorMemberId?: string,
) {
  const snapshot = await getContributionFollowUpSnapshot(settings.timeZone)
  const candidates = snapshot.members.flatMap((recipient) => {
    const months = getReminderMonths(recipient, settings, stage)
    if (!months.length) return []
    const scheduleKey = `contribution:${stage}:${snapshot.currentMonth}:${recipient.memberId}`
    const eventId = snapshot.eventsByMonth[months[0]]
    return [{
      memberId: recipient.memberId,
      eventId: eventId || null,
      scheduleKey,
      monthKeys: JSON.stringify(months),
      stage,
      title: settings.title,
      message: createFollowUpMessage(settings.message, recipient, months),
      status: "PENDING",
      channel: "IN_APP",
    }]
  })

  if (!candidates.length) return []
  const created = await prisma.contributionReminderAttempt.createMany({
    data: candidates,
    skipDuplicates: true,
  })
  const attempts = await prisma.contributionReminderAttempt.findMany({
    where: { scheduleKey: { in: candidates.map((candidate) => candidate.scheduleKey) } },
    include: { member: { select: { id: true, fullName: true } } },
    orderBy: { member: { fullName: "asc" } },
  })

  if (created.count) {
    await prisma.contributionReminderAudit.create({
      data: {
        actorMemberId: actorMemberId || null,
        action: source === "schedule" ? "SCHEDULE_CHECK" : "MANUAL_PREVIEW",
        details: JSON.stringify({ stage, candidates: created.count }),
      },
    })
  }
  return attempts
}

export async function sendContributionReminderAttempts(
  attemptIds: string[],
  messagesById: Record<string, string> = {},
  actorMemberId?: string,
  retryFailed = false,
) {
  const attempts = await prisma.contributionReminderAttempt.findMany({
    where: {
      id: { in: attemptIds },
      status: retryFailed ? "FAILED" : "PENDING",
      ...(retryFailed ? { retryCount: { lt: 3 } } : {}),
    },
    include: { member: { select: { id: true, fullName: true, isActive: true } } },
  })
  if (attempts.length !== new Set(attemptIds).size) {
    throw new Error(retryFailed
      ? "One or more selected reminders are not failed or no longer exist."
      : "One or more selected reminders are not pending or no longer exist.")
  }

  const settings = await prisma.contributionFollowUpSettings.upsert({
    where: { id: "default" },
    create: {},
    update: {},
  })
  const snapshot = await getContributionFollowUpSnapshot(settings.timeZone)
  const currentById = new Map(snapshot.members.map((member) => [member.memberId, member]))
  const outcomes: { id: string; status: string; push: string }[] = []

  for (const attempt of attempts) {
    const recipient = currentById.get(attempt.memberId)
    if (!attempt.member.isActive || !recipient) {
      await prisma.contributionReminderAttempt.update({
        where: { id: attempt.id },
        data: { status: "SKIPPED", error: "Member is no longer active." },
      })
      outcomes.push({ id: attempt.id, status: "SKIPPED", push: "not_needed" })
      continue
    }
    const originalMonths = JSON.parse(attempt.monthKeys) as string[]
    const stillUnpaid = originalMonths.filter((month) => recipient.unpaidMonthKeys.includes(month))
    if (!stillUnpaid.length) {
      await prisma.contributionReminderAttempt.update({
        where: { id: attempt.id },
        data: { status: "SKIPPED", error: "All referenced months are now recorded as paid." },
      })
      outcomes.push({ id: attempt.id, status: "SKIPPED", push: "not_needed" })
      continue
    }
    const message = messagesById[attempt.id] ?? createFollowUpMessage(attempt.message, recipient, stillUnpaid)
    if (!message.trim() || message.length > 1000) {
      throw new Error(`Reminder for ${attempt.member.fullName} must be between 1 and 1000 characters.`)
    }
    if (/\{\{[^{}]+\}\}|\{[^{}]+\}/.test(message)) {
      throw new Error(`Reminder for ${attempt.member.fullName} contains an unresolved placeholder.`)
    }
    const dedupeKey = `contribution-followup:${attempt.scheduleKey}`
    try {
      const result = await createInboxNotifications([{
        memberId: attempt.memberId,
        title: attempt.title,
        message,
        category: "contribution",
        trigger: "contribution_followup",
        referenceId: attempt.eventId || undefined,
        dedupeKey,
      }])
      const alreadyCreated = result.created === 0
        ? await prisma.inboxNotification.findFirst({
            where: { memberId: attempt.memberId, dedupeKey },
            select: { id: true },
          })
        : null
      if (!result.created && !alreadyCreated) {
        throw new Error("The in-app notification was not created.")
      }
      await prisma.contributionReminderAttempt.update({
        where: { id: attempt.id },
        data: {
          message,
          monthKeys: JSON.stringify(stillUnpaid),
          status: "SENT",
          channel: result.push === "sent" ? "IN_APP+FIREBASE_PUSH" : `IN_APP (${result.push})`,
          error: null,
          sentAt: new Date(),
        },
      })
      outcomes.push({ id: attempt.id, status: "SENT", push: result.push })
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Notification delivery failed."
      await prisma.contributionReminderAttempt.update({
        where: { id: attempt.id },
        data: {
          status: "FAILED",
          error: errorMessage,
          retryCount: retryFailed ? { increment: 1 } : undefined,
        },
      })
      outcomes.push({ id: attempt.id, status: "FAILED", push: "failed" })
    }
  }

  await prisma.contributionReminderAudit.create({
    data: {
      actorMemberId: actorMemberId || null,
      action: retryFailed ? "RETRY_SEND" : "MANUAL_SEND",
      details: JSON.stringify({ outcomes }),
    },
  })
  return outcomes
}

export async function retryFailedContributionReminderAttempts() {
  const retryable = await prisma.contributionReminderAttempt.findMany({
    where: {
      status: "FAILED",
      retryCount: { lt: 3 },
      createdAt: { gte: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000) },
      updatedAt: { lte: new Date(Date.now() - 5 * 60 * 1000) },
    },
    select: { id: true },
    orderBy: { updatedAt: "asc" },
    take: 500,
  })
  if (!retryable.length) return []
  return sendContributionReminderAttempts(
    retryable.map((attempt) => attempt.id),
    {},
    undefined,
    true,
  )
}

export async function getContributionFollowUpSettings() {
  return prisma.contributionFollowUpSettings.upsert({
    where: { id: "default" },
    create: { enabled: true, mode: "AUTOMATIC" },
    update: { enabled: true, mode: "AUTOMATIC" },
  })
}

export type { ReminderStage }
