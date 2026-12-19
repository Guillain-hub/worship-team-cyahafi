import { timingSafeEqual } from "node:crypto"
import { NextResponse } from "next/server"
import {
  createContributionReminderAttempts,
  getContributionFollowUpSettings,
  retryFailedContributionReminderAttempts,
  sendContributionReminderAttempts,
  type ReminderStage,
} from "@/lib/contribution-follow-up-service"

function getLocalScheduleParts(date: Date, timeZone: string) {
  const values = new Intl.DateTimeFormat("en", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date)
  return Object.fromEntries(values.map((part) => [part.type, part.value]))
}

function isConfiguredRunTime(now: Date, timeZone: string, day: number, time: string) {
  const local = getLocalScheduleParts(now, timeZone)
  const monthLength = new Date(Date.UTC(Number(local.year), Number(local.month), 0)).getUTCDate()
  const scheduledDay = Math.min(day, monthLength)
  const currentMinutes = Number(local.hour) * 60 + Number(local.minute)
  const [scheduledHour, scheduledMinute] = time.split(":").map(Number)
  const scheduledMinutes = scheduledHour * 60 + scheduledMinute
  const delay = currentMinutes - scheduledMinutes
  return Number(local.day) === scheduledDay && delay >= 0 && delay <= 15
}

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET
  const authorization = req.headers.get("authorization") || ""
  const supplied = authorization.startsWith("Bearer ") ? authorization.slice(7) : ""
  if (!secret) return false
  const suppliedBytes = Buffer.from(supplied)
  const secretBytes = Buffer.from(secret)
  if (suppliedBytes.length !== secretBytes.length) return false
  return timingSafeEqual(suppliedBytes, secretBytes)
}

export async function GET(req: Request) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Contribution reminder scheduler is not configured" }, { status: 503 })
  }
  if (!authorized(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  try {
    const settings = await getContributionFollowUpSettings()
    if (!settings.enabled) return NextResponse.json({ status: "paused" })

    const retries = settings.mode === "AUTOMATIC"
      ? await retryFailedContributionReminderAttempts()
      : []
    const now = new Date()
    const scheduledStages: { stage: ReminderStage; day: number; time: string }[] = [
      { stage: "NEW_MONTH", day: settings.newMonthDay, time: settings.newMonthTime },
      { stage: "FOLLOW_UP", day: settings.followUpDay, time: settings.followUpTime },
      ...(settings.finalReminderEnabled
        ? [{ stage: "FINAL" as const, day: settings.finalReminderDay, time: settings.finalReminderTime }]
        : []),
    ]
    const matching = scheduledStages.filter((item) =>
      isConfiguredRunTime(now, settings.timeZone, item.day, item.time),
    )
    const results = []
    for (const { stage } of matching) {
      const attempts = await createContributionReminderAttempts(settings, stage, "schedule")
      if (settings.mode === "AUTOMATIC") {
        const outcomes = await sendContributionReminderAttempts(
          attempts.filter((attempt) => attempt.status === "PENDING").map((attempt) => attempt.id),
        )
        results.push({ stage, outcomes })
      } else {
        results.push({ stage, pending: attempts.filter((attempt) => attempt.status === "PENDING").length })
      }
    }
    return NextResponse.json({ status: "checked", retries, results })
  } catch (error) {
    console.error("CONTRIBUTION_FOLLOWUP_CRON_ERROR", error)
    return NextResponse.json({ error: "Contribution reminder schedule failed" }, { status: 500 })
  }
}
