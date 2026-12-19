import { NextResponse } from "next/server"
import { getAuthPayload } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { getContributionFollowUpSnapshot } from "@/lib/contribution-follow-up"
import {
  createContributionReminderAttempts,
  getContributionFollowUpSettings,
  sendContributionReminderAttempts,
  type ReminderStage,
} from "@/lib/contribution-follow-up-service"

async function requireAdmin(req: Request) {
  const auth = getAuthPayload(req)
  if (typeof auth?.sub !== "string") return null
  return prisma.member.findFirst({
    where: { id: auth.sub, isActive: true, role: { name: "Admin" } },
    select: { id: true },
  })
}

function isTime(value: unknown): value is string {
  return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
}

function isValidTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || !value.trim()) return false
  try {
    new Intl.DateTimeFormat("en", { timeZone: value })
    return true
  } catch {
    return false
  }
}

export async function GET(req: Request) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  try {
    const settings = await getContributionFollowUpSettings()
    const snapshot = await getContributionFollowUpSnapshot(settings.timeZone)
    const [history, pendingDrafts, counts, registeredDevices] = await Promise.all([
      prisma.contributionReminderAttempt.findMany({
        take: 30,
        orderBy: { createdAt: "desc" },
        include: { member: { select: { id: true, fullName: true } } },
      }),
      prisma.contributionReminderAttempt.findMany({
        where: { status: "PENDING" },
        orderBy: { createdAt: "asc" },
        include: { member: { select: { id: true, fullName: true } } },
      }),
      prisma.contributionReminderAttempt.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      prisma.fcmDeviceToken.count(),
    ])
    const notificationCounts = Object.fromEntries(
      counts.map((item) => [item.status.toLowerCase(), item._count._all]),
    )
    return NextResponse.json({
      settings,
      snapshot,
      pendingDrafts: pendingDrafts.map((attempt) => ({
        ...attempt,
        months: JSON.parse(attempt.monthKeys) as string[],
      })),
      history: history.map((attempt) => ({
        ...attempt,
        months: JSON.parse(attempt.monthKeys) as string[],
      })),
      notificationCounts: {
        sent: notificationCounts.sent || 0,
        pending: notificationCounts.pending || 0,
        failed: notificationCounts.failed || 0,
        delivered: 0,
      },
      firebase: {
        configured: Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_JSON),
        registeredDevices,
      },
      scheduledReminders: [
        { stage: "New month", day: settings.newMonthDay, time: settings.newMonthTime, enabled: true },
        { stage: "Follow-up", day: settings.followUpDay, time: settings.followUpTime, enabled: true },
        { stage: "Final reminder", day: settings.finalReminderDay, time: settings.finalReminderTime, enabled: settings.finalReminderEnabled },
      ].filter((item) => item.enabled),
    })
  } catch (error) {
    console.error("GET_CONTRIBUTION_FOLLOWUPS_ERROR", error)
    return NextResponse.json({ error: "Unable to load contribution follow-up data" }, { status: 500 })
  }
}

export async function PUT(req: Request) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  try {
    const body = await req.json()
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid settings" }, { status: 400 })
    }
    const validDay = (value: unknown) => Number.isInteger(value) && Number(value) >= 1 && Number(value) <= 31
    if (
      typeof body.enabled !== "boolean" ||
      !validDay(body.newMonthDay) ||
      !isTime(body.newMonthTime) ||
      !validDay(body.followUpDay) ||
      !isTime(body.followUpTime) ||
      typeof body.finalReminderEnabled !== "boolean" ||
      !validDay(body.finalReminderDay) ||
      !isTime(body.finalReminderTime) ||
      typeof body.includeCurrentMonth !== "boolean" ||
      typeof body.includePreviousUnpaid !== "boolean" ||
      (body.mode !== "REVIEW" && body.mode !== "AUTOMATIC") ||
      typeof body.title !== "string" ||
      !body.title.trim() ||
      body.title.length > 120 ||
      typeof body.message !== "string" ||
      !body.message.trim() ||
      body.message.length > 1000 ||
      !isValidTimeZone(body.timeZone)
    ) {
      return NextResponse.json({ error: "Check the reminder days, times, message, mode, and time zone." }, { status: 400 })
    }
    const settings = await prisma.contributionFollowUpSettings.upsert({
      where: { id: "default" },
      create: { ...body, title: body.title.trim(), message: body.message.trim() },
      update: {
        enabled: body.enabled,
        newMonthDay: body.newMonthDay,
        newMonthTime: body.newMonthTime,
        followUpDay: body.followUpDay,
        followUpTime: body.followUpTime,
        finalReminderEnabled: body.finalReminderEnabled,
        finalReminderDay: body.finalReminderDay,
        finalReminderTime: body.finalReminderTime,
        includeCurrentMonth: body.includeCurrentMonth,
        includePreviousUnpaid: body.includePreviousUnpaid,
        mode: body.mode,
        title: body.title.trim(),
        message: body.message.trim(),
        timeZone: body.timeZone,
      },
    })
    await prisma.contributionReminderAudit.create({
      data: { actorMemberId: admin.id, action: "SETTINGS_UPDATED", details: JSON.stringify(settings) },
    })
    return NextResponse.json({ settings })
  } catch (error) {
    console.error("SAVE_CONTRIBUTION_FOLLOWUP_SETTINGS_ERROR", error)
    return NextResponse.json({ error: "Unable to save contribution follow-up settings" }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  try {
    const body = await req.json()
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid contribution reminder action" }, { status: 400 })
    }
    const action = body.action
    const settings = await getContributionFollowUpSettings()
    if (action === "preview" || action === "run_check") {
      const stage = body.stage
      if (stage !== "NEW_MONTH" && stage !== "FOLLOW_UP" && stage !== "FINAL" && stage !== "MANUAL") {
        return NextResponse.json({ error: "Choose a valid reminder stage" }, { status: 400 })
      }
      if (stage === "FINAL" && !settings.finalReminderEnabled) {
        return NextResponse.json({ error: "Final reminders are disabled in the saved settings" }, { status: 400 })
      }
      const attempts = await createContributionReminderAttempts(settings, stage as ReminderStage, "manual", admin.id)
      if (action === "run_check" && settings.mode === "AUTOMATIC") {
        const outcomes = await sendContributionReminderAttempts(
          attempts.filter((attempt) => attempt.status === "PENDING").map((attempt) => attempt.id),
          {},
          admin.id,
        )
        return NextResponse.json({ attempts: [], outcomes })
      }
      return NextResponse.json({
        attempts: attempts.map((attempt) => ({
          id: attempt.id,
          memberName: attempt.member.fullName,
          title: attempt.title,
          message: attempt.message,
          months: JSON.parse(attempt.monthKeys) as string[],
          status: attempt.status,
        })),
      })
    }
    if (action === "send_selected" || action === "retry_failed") {
      if (!Array.isArray(body.attempts) || body.attempts.length < 1 || body.attempts.length > 500) {
        return NextResponse.json({ error: "Select at least one reminder" }, { status: 400 })
      }
      const attempts: { id: string; message: string }[] = body.attempts
      if (attempts.some((item) =>
        !item || typeof item.id !== "string" || typeof item.message !== "string" || item.message.length > 1000,
      )) {
        return NextResponse.json({ error: "One or more reminder drafts are invalid" }, { status: 400 })
      }
      const messagesById = Object.fromEntries(attempts.map((item) => [item.id, item.message]))
      const outcomes = await sendContributionReminderAttempts(
        attempts.map((item) => item.id),
        messagesById,
        admin.id,
        action === "retry_failed",
      )
      return NextResponse.json({ outcomes })
    }
    return NextResponse.json({ error: "Unknown contribution reminder action" }, { status: 400 })
  } catch (error) {
    console.error("CONTRIBUTION_FOLLOWUP_ACTION_ERROR", error)
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Unable to process contribution reminders",
    }, { status: 500 })
  }
}
