import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getAuthPayload } from '@/lib/auth'
import { sendAutomatedNotification } from '@/lib/managed-notifications'

export async function GET(req: Request) {
  try {
    console.log('GET /api/activities - fetching activities from DB')
    const [activities, attendanceGroups] = await Promise.all([
      prisma.activity.findMany({
        select: {
          id: true,
          name: true,
          date: true,
          time: true,
          location: true,
          attendanceBy: true,
          createdAt: true,
        },
        orderBy: { date: 'desc' },
      }),
      prisma.attendance.groupBy({
        by: ['activityId', 'status'],
        _count: { _all: true },
      }),
    ])
    const attendanceSummary = new Map<string, {
      attendanceCount: number
      excusedCount: number
      attendanceSaved: boolean
    }>()

    for (const group of attendanceGroups) {
      const summary = attendanceSummary.get(group.activityId) || {
        attendanceCount: 0,
        excusedCount: 0,
        attendanceSaved: true,
      }
      const status = group.status.toLowerCase()
      if (status.startsWith('p')) summary.attendanceCount += group._count._all
      if (status.startsWith('e')) summary.excusedCount += group._count._all
      attendanceSummary.set(group.activityId, summary)
    }

    const activitiesWithAttendance = activities.map((activity) => ({
      ...activity,
      ...(attendanceSummary.get(activity.id) || {
        attendanceCount: 0,
        excusedCount: 0,
        attendanceSaved: false,
      }),
    }))
    console.log('GET /api/activities - found', activitiesWithAttendance.length, 'activities')
    return NextResponse.json(
      { activities: activitiesWithAttendance },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } },
    )
  } catch (error) {
    console.error('GET /api/activities error:', error)
    const errorMsg = error instanceof Error ? error.message : String(error)
    return NextResponse.json({ error: 'Failed to fetch activities', details: errorMsg }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const auth = getAuthPayload(req)
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!['Admin', 'Leader'].includes(auth.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await req.json()
  const { name, date, time, location } = body
  if (!name || !date) return NextResponse.json({ error: 'name and date required' }, { status: 400 })

  // Helper: parse incoming date strings as LOCAL calendar dates when they
  // are in YYYY-MM-DD form. This avoids the toISOString/UTC shift bug.
  const parseLocalDate = (dateStr: string) => {
    if (!dateStr || typeof dateStr !== 'string') return new Date(dateStr)
    // YYYY-MM-DD
    const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/)
    if (m) {
      const y = Number(m[1])
      const mo = Number(m[2]) - 1
      const d = Number(m[3])
      return new Date(y, mo, d)
    }
    return new Date(dateStr)
  }

  // Prevent creating duplicate activity of same name within the same week
  try {
    const provided = parseLocalDate(date)
    const weekStart = new Date(provided)
    weekStart.setDate(provided.getDate() - provided.getDay())
    weekStart.setHours(0, 0, 0, 0)
    const weekEnd = new Date(weekStart)
    weekEnd.setDate(weekStart.getDate() + 6)
    weekEnd.setHours(23, 59, 59, 999)

    const existing = await prisma.activity.findFirst({
      where: {
        name,
        date: {
          gte: weekStart,
          lte: weekEnd,
        },
      },
      select: { id: true },
    })

    if (existing) {
      return NextResponse.json({ error: 'Activity of this type already scheduled this week' }, { status: 409 })
    }
  } catch (e) {
    // if date parsing fails, fall back to create attempt
  }

  const created = await prisma.activity.create({
    data: { name, date: parseLocalDate(date), time, location },
    select: {
      id: true,
      name: true,
      date: true,
      time: true,
      location: true,
      attendanceBy: true,
      createdAt: true,
    },
  })
  let notification: Awaited<ReturnType<typeof sendAutomatedNotification>> | null = null
  let notificationWarning: string | undefined
  try {
    notification = await sendAutomatedNotification(
      "activity_created",
      {
        activity: created.name,
        date: created.date.toLocaleDateString(),
        time: created.time ? ` at ${created.time}` : "",
      },
      `activity-created:${created.id}`,
      created.id,
    )
  } catch (error) {
    console.error("ACTIVITY_CREATED_NOTIFICATION_ERROR", error)
    notificationWarning = "The activity was created, but its notification could not be saved."
  }
  return NextResponse.json({ activity: created, notification, notificationWarning }, { status: 201 })
}
