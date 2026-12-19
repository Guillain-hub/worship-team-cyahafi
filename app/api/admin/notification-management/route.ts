import { NextResponse } from "next/server"
import { getAuthPayload } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { createInboxNotifications, renderNotificationTemplate } from "@/lib/managed-notifications"

async function requireAdmin(req: Request) {
  const auth = getAuthPayload(req)
  if (typeof auth?.sub !== "string") return null
  return prisma.member.findFirst({
    where: { id: auth.sub, isActive: true, role: { name: "Admin" } },
    select: { id: true },
  })
}

type AttendanceComparison = "below" | "above" | "equal"

async function getAttendanceCandidates(threshold: number, comparison: AttendanceComparison) {
  const [members, records] = await Promise.all([
    prisma.member.findMany({
      where: { isActive: true },
      select: { id: true, fullName: true },
      orderBy: { fullName: "asc" },
    }),
    prisma.attendance.findMany({
      select: { memberId: true, status: true },
    }),
  ])
  const counts = new Map<string, { present: number; sessions: number }>()
  for (const record of records) {
    if (record.status.toLowerCase().startsWith("e")) continue
    const count = counts.get(record.memberId) || { present: 0, sessions: 0 }
    count.sessions += 1
    if (record.status.toLowerCase().startsWith("p")) count.present += 1
    counts.set(record.memberId, count)
  }
  return members.flatMap((member) => {
    const count = counts.get(member.id)
    if (!count?.sessions) return []
    const rate = (count.present / count.sessions) * 100
    const percentage = Math.round(rate * 10) / 10
    const matches = comparison === "below"
      ? count.present * 100 < threshold * count.sessions
      : comparison === "above"
        ? count.present * 100 > threshold * count.sessions
        : count.present * 100 === threshold * count.sessions
    return matches
      ? [{ ...member, percentage, attended: count.present, sessions: count.sessions }]
      : []
  }).sort((first, second) =>
    second.percentage - first.percentage || first.fullName.localeCompare(second.fullName),
  )
}

export async function GET(req: Request) {
  if (!(await requireAdmin(req))) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  try {
    const settings = await prisma.notificationAutomationSettings.upsert({
      where: { id: "default" },
      create: {},
      update: {},
    })
    const thresholdParam = new URL(req.url).searchParams.get("threshold")
    const threshold = thresholdParam === null ? null : Number(thresholdParam)
    const comparisonParam = new URL(req.url).searchParams.get("comparison") ?? "below"
    if (threshold !== null && (!Number.isInteger(threshold) || threshold < 0 || threshold > 100)) {
      return NextResponse.json({ error: "Attendance threshold must be from 0 to 100 percent" }, { status: 400 })
    }
    if (comparisonParam !== "below" && comparisonParam !== "above" && comparisonParam !== "equal") {
      return NextResponse.json({ error: "Attendance comparison must be below, above, or equal" }, { status: 400 })
    }
    const comparison: AttendanceComparison = comparisonParam
    const [attendanceCandidates, events, activeMemberRecords, devices] = await Promise.all([
      threshold === null ? Promise.resolve([]) : getAttendanceCandidates(threshold, comparison),
      prisma.contributionEvent.findMany({
        where: { name: { not: "_internal_usage" } },
        select: {
          id: true,
          name: true,
          contributions: { select: { memberId: true, amount: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.member.findMany({
        where: { isActive: true },
        select: { id: true, fullName: true },
        orderBy: { fullName: "asc" },
      }),
      prisma.fcmDeviceToken.count(),
    ])
    return NextResponse.json({
      settings,
      attendanceCandidates,
      activeMembers: activeMemberRecords.length,
      members: activeMemberRecords,
      firebase: {
        browserConfigured: Boolean(
          process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
          process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID &&
          process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID &&
          process.env.NEXT_PUBLIC_FIREBASE_APP_ID &&
          process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY,
        ),
        serverConfigured: Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_JSON),
        registeredDevices: devices,
      },
      contributionEvents: events.map((event) => {
        const paidIds = new Set(
          event.contributions.filter((item) => item.amount > 0).map((item) => item.memberId),
        )
        return {
          id: event.id,
          name: event.name,
          contributedMemberIds: [...paidIds],
        }
      }),
    })
  } catch (error) {
    console.error("GET_NOTIFICATION_MANAGEMENT_ERROR", error)
    return NextResponse.json({ error: "Unable to load notification settings" }, { status: 500 })
  }
}

export async function PUT(req: Request) {
  if (!(await requireAdmin(req))) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  try {
    const body = await req.json()
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid settings" }, { status: 400 })
    }
    if (!Number.isInteger(body.attendanceThreshold) || body.attendanceThreshold < 0 || body.attendanceThreshold > 100) {
      return NextResponse.json({ error: "Attendance threshold must be from 0 to 100 percent" }, { status: 400 })
    }
    const textFields = [
      "attendanceTitle", "attendanceMessage", "activityTitle", "activityMessage",
      "contributionEventTitle", "contributionEventMessage",
      "contributionRecordedTitle", "contributionRecordedMessage",
    ]
    if (textFields.some((field) => typeof body[field] !== "string" || !body[field].trim() || body[field].length > 500)) {
      return NextResponse.json({ error: "Enter a title and message under 500 characters for each template" }, { status: 400 })
    }
    for (const field of ["activityEnabled", "contributionEventEnabled", "contributionRecordedEnabled"]) {
      if (typeof body[field] !== "boolean") return NextResponse.json({ error: "Invalid automation switch value" }, { status: 400 })
    }
    const settings = await prisma.notificationAutomationSettings.upsert({
      where: { id: "default" },
      create: body,
      update: {
        attendanceThreshold: body.attendanceThreshold,
        attendanceTitle: body.attendanceTitle.trim(),
        attendanceMessage: body.attendanceMessage.trim(),
        activityEnabled: body.activityEnabled,
        activityTitle: body.activityTitle.trim(),
        activityMessage: body.activityMessage.trim(),
        contributionEventEnabled: body.contributionEventEnabled,
        contributionEventTitle: body.contributionEventTitle.trim(),
        contributionEventMessage: body.contributionEventMessage.trim(),
        contributionRecordedEnabled: body.contributionRecordedEnabled,
        contributionRecordedTitle: body.contributionRecordedTitle.trim(),
        contributionRecordedMessage: body.contributionRecordedMessage.trim(),
      },
    })
    return NextResponse.json({ settings })
  } catch (error) {
    console.error("SAVE_NOTIFICATION_SETTINGS_ERROR", error)
    return NextResponse.json({ error: "Unable to save notification settings" }, { status: 500 })
  }
}

export async function POST(req: Request) {
  if (!(await requireAdmin(req))) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  try {
    const body = await req.json()
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid notification request" }, { status: 400 })
    }
    const requestBody = body as Record<string, unknown>
    const type = requestBody.type
    const title = typeof requestBody.title === "string" ? requestBody.title.trim() : ""
    const message = typeof requestBody.message === "string" ? requestBody.message.trim() : ""
    const memberIds: string[] = Array.isArray(requestBody.memberIds)
      ? [...new Set((requestBody.memberIds as unknown[]).filter((id): id is string => typeof id === "string"))]
      : []
    if ((type !== "attendance" && type !== "contribution_reminder") || !title || !message || title.length > 120 || message.length > 1000 || memberIds.length === 0 || memberIds.length > 500) {
      return NextResponse.json({ error: "Choose at least one recipient and enter a valid title and message" }, { status: 400 })
    }
    const members = await prisma.member.findMany({
      where: { id: { in: memberIds }, isActive: true },
      select: { id: true, fullName: true },
    })
    if (members.length !== memberIds.length) {
      return NextResponse.json({ error: "One or more selected members are no longer active" }, { status: 400 })
    }
    let attendancePercentageById = new Map<string, number>()
    if (type === "attendance") {
      const savedSettings = await prisma.notificationAutomationSettings.upsert({
        where: { id: "default" }, create: {}, update: {},
      })
      const requestedThreshold = requestBody.threshold
      if (
        requestedThreshold !== undefined &&
        (typeof requestedThreshold !== "number" ||
          !Number.isInteger(requestedThreshold) ||
          requestedThreshold < 0 ||
          requestedThreshold > 100)
      ) {
        return NextResponse.json({ error: "Attendance threshold must be from 0 to 100 percent" }, { status: 400 })
      }
      const threshold = typeof requestedThreshold === "number" &&
        Number.isInteger(requestedThreshold) &&
        requestedThreshold >= 0 &&
        requestedThreshold <= 100
        ? requestedThreshold
        : savedSettings.attendanceThreshold
      const requestedComparison = requestBody.comparison ?? "below"
      if (requestedComparison !== "below" && requestedComparison !== "above" && requestedComparison !== "equal") {
        return NextResponse.json({ error: "Attendance comparison must be below, above, or equal" }, { status: 400 })
      }
      attendancePercentageById = new Map(
        (await getAttendanceCandidates(threshold, requestedComparison)).map((candidate) => [candidate.id, candidate.percentage]),
      )
      const eligible = new Set(attendancePercentageById.keys())
      if (members.some((member) => !eligible.has(member.id))) {
        return NextResponse.json({ error: "Selected members do not match the chosen attendance comparison and percentage" }, { status: 400 })
      }
    }
    let contributionEventName = ""
    if (type === "contribution_reminder") {
      const eventId = typeof requestBody.eventId === "string" ? requestBody.eventId : ""
      if (!eventId) return NextResponse.json({ error: "Select a contribution event" }, { status: 400 })
      const records = await prisma.contribution.findMany({
        where: { eventId, amount: { gt: 0 } },
        select: { memberId: true },
      })
      const paidIds = new Set(records.map((item) => item.memberId))
      if (members.some((member) => paidIds.has(member.id))) {
        return NextResponse.json({ error: "Contribution reminders can only be sent to members who have not contributed" }, { status: 400 })
      }
      const event = await prisma.contributionEvent.findUnique({ where: { id: eventId }, select: { id: true, name: true } })
      if (!event) return NextResponse.json({ error: "Contribution event not found" }, { status: 404 })
      contributionEventName = event.name
    }
    const notificationResult = await createInboxNotifications(members.map((member) => ({
      memberId: member.id,
      title: renderNotificationTemplate(title, {
        name: member.fullName,
        percentage: attendancePercentageById.get(member.id) ?? 0,
        event: contributionEventName,
      }),
      message: renderNotificationTemplate(message, {
        name: member.fullName,
        percentage: attendancePercentageById.get(member.id) ?? 0,
        event: contributionEventName,
      }),
      category: type === "attendance" ? "system" : "contribution",
      trigger: type,
      ...(type === "contribution_reminder" && typeof requestBody.eventId === "string"
        ? { referenceId: requestBody.eventId }
        : {}),
    })))
    return NextResponse.json({ ...notificationResult, pushReady: Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_JSON) })
  } catch (error) {
    console.error("SEND_MANAGED_NOTIFICATION_ERROR", error)
    return NextResponse.json({ error: "Unable to send selected notifications" }, { status: 500 })
  }
}
