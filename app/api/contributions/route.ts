import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { hasAnyRole } from '@/lib/auth'
import { getContributionActor } from '@/lib/contribution-access'
import { sendAutomatedNotification } from '@/lib/managed-notifications'

export async function GET(req: Request) {
  try {
    const actor = await getContributionActor(req)
    if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!hasAnyRole(actor.role, ['Admin', 'Leader'])) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const events = await prisma.contributionEvent.findMany({
      orderBy: { date: 'desc' },
      include: { 
        contributions: true,
        assignedLeader: { select: { id: true, fullName: true } },
      },
    })

    const rows = events.map((e) => {
      // Calculate how many UNIQUE members have paid
      const uniquePayers = new Set(e.contributions.map((c) => c.memberId)).size;
      
      // Calculate the sum of money collected
      const totalCollected = e.contributions.reduce((s, c) => s + (Number(c.amount) || 0), 0);

      return {
        id: e.id,
        name: e.name,
        date: e.date,
        type: e.type,
        locked: e.locked,
        expectedTotal: 0, 
        actualTotal: totalCollected,
        totalContributors: uniquePayers,
        assignedLeaderId: e.assignedLeaderId,
        assignedLeader: e.assignedLeader,
      }
    })

    return NextResponse.json({ events: rows })
  } catch (err: any) {
    console.error('GET /api/contributions error:', err)
    return NextResponse.json({
      error: 'Failed to fetch contribution events',
      details: String(err?.message || err),
    }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const actor = await getContributionActor(req)
    if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!hasAnyRole(actor.role, ['Admin'])) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const body = await req.json()
    const { name, date, type, assignedLeaderId } = body

    if (!name) {
      return NextResponse.json({ error: 'Name is required' }, { status: 400 })
    }

    if (assignedLeaderId) {
      const leader = await prisma.member.findUnique({
        where: { id: assignedLeaderId },
        include: { role: true },
      })
      if (!leader?.isActive || !hasAnyRole(leader.role, ['Leader'])) {
        return NextResponse.json({ error: 'Select an active leader' }, { status: 400 })
      }
    }

    const parsedDate = date ? new Date(date) : new Date()

    // 🔹 FIXED: Removed expectedTotal and actualTotal
    const ev = await prisma.contributionEvent.create({
      data: {
        name,
        date: parsedDate,
        type: type || 'MONTHLY',
        assignedLeaderId: assignedLeaderId || null,
        locked: false,
        // contributions is a relation, so we don't include it here
      }
    })

    let notification: Awaited<ReturnType<typeof sendAutomatedNotification>> | null = null
    let notificationWarning: string | undefined
    try {
      notification = await sendAutomatedNotification(
        "contribution_event_created",
        { event: ev.name },
        `contribution-event-created:${ev.id}`,
        ev.id,
      )
    } catch (notificationError) {
      console.error("CONTRIBUTION_EVENT_CREATED_NOTIFICATION_ERROR", notificationError)
      notificationWarning = "The event was created, but its notification could not be saved."
    }
    return NextResponse.json({ event: ev, notification, notificationWarning })
  } catch (error: any) {
    console.error('POST /api/contributions error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}