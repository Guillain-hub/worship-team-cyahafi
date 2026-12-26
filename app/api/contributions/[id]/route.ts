import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { hasAnyRole } from '@/lib/auth'
import { canEditContributionEvent, getContributionActor } from '@/lib/contribution-access'
import { sendAutomatedNotification } from '@/lib/managed-notifications'

export async function GET(req: Request, context: any) {
  try {
    const actor = await getContributionActor(req)
    if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!hasAnyRole(actor.role, ['Admin', 'Leader'])) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const params = await context.params
    const id = params?.id

    if (!id) return NextResponse.json({ error: 'Missing id parameter' }, { status: 400 })

    // Fetch event and include contributions to calculate actual total
    const ev = await prisma.contributionEvent.findUnique({ 
      where: { id }, 
      include: { 
        contributions: { 
          include: {
            member: {
              select: { id: true, fullName: true, phone: true, memberType: true },
            },
          },
        },
        assignedLeader: { select: { id: true, fullName: true } },
      } 
    })

    if (!ev) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    // Calculate actual total by summing all contribution amounts
    const actualTotal = ev.contributions.reduce((sum, c) => sum + (Number(c.amount) || 0), 0)
    const totalContributors = ev.contributions.length

    return NextResponse.json({ 
      event: {
        ...ev,
        actualTotal,
        totalContributors
      } 
    })
  } catch (err: any) {
    console.error('GET /api/contributions/[id] error:', err)
    return NextResponse.json({
      error: 'Failed to fetch event details',
      details: String(err?.message || err),
    }, { status: 500 })
  }
}

export async function POST(req: Request, context: any) {
  try {
    const params = await context.params
    const id = params?.id

    if (!id) return NextResponse.json({ error: 'Missing id parameter' }, { status: 400 })

    const body = await req.json().catch(() => ({}))
    const { contributions } = body

    if (!Array.isArray(contributions) || contributions.length === 0) {
      return NextResponse.json({ error: 'No contributions provided' }, { status: 400 })
    }

    const ev = await prisma.contributionEvent.findUnique({ where: { id } })
    if (!ev) return NextResponse.json({ error: 'Event not found' }, { status: 404 })
    if (!(await canEditContributionEvent(req, ev))) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    if (ev.locked) return NextResponse.json({ error: 'Event is locked' }, { status: 409 })

    // Use a transaction to create contributions and lock the event simultaneously
    const result = await prisma.$transaction(async (tx) => {
      const createdContribs = await Promise.all(
        contributions.map((c: any) => 
          tx.contribution.create({ 
            data: { 
              memberId: c.memberId, 
              amount: Number(c.amount), 
              note: c.note || null, 
              eventId: id 
            } 
          })
        )
      )

      // Calculate the new actual total
      const newActualTotal = createdContribs.reduce((sum, c) => sum + Number(c.amount), 0)

      // Update the main event with the new total and lock it
      await tx.contributionEvent.update({ 
        where: { id }, 
        data: { 
          locked: true,
          actualTotal: newActualTotal 
        } 
      })

      return createdContribs
    })

    let notification: Awaited<ReturnType<typeof sendAutomatedNotification>> | null = null
    let notificationWarning: string | undefined
    if (result.length) {
      try {
        notification = await sendAutomatedNotification(
          "contribution_recorded",
          { event: ev.name },
          `contributions-recorded:${id}:${result.map((item) => item.id).join(",")}`,
          id,
          result.map((item) => item.memberId),
        )
      } catch (notificationError) {
        console.error("CONTRIBUTIONS_RECORDED_NOTIFICATION_ERROR", notificationError)
        notificationWarning = "Contributions were saved, but their notification could not be sent."
      }
    }
    return NextResponse.json({ contributions: result, notification, notificationWarning })
  } catch (err: any) {
    console.error('POST /api/contributions/[id] error:', err)
    return NextResponse.json({ error: 'Failed to save contributions' }, { status: 500 })
  }
}

export async function PATCH(req: Request, context: any) {
  try {
    const actor = await getContributionActor(req)
    if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!hasAnyRole(actor.role, ['Admin'])) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const params = await context.params
    const id = params?.id

    if (!id) return NextResponse.json({ error: 'Missing id parameter' }, { status: 400 })

    const body = await req.json().catch(() => ({}))
    const { name, date, type, expectedTotal, assignedLeaderId } = body

    const ev = await prisma.contributionEvent.findUnique({ where: { id } })
    if (!ev) return NextResponse.json({ error: 'Event not found' }, { status: 404 })

    if (assignedLeaderId) {
      const leader = await prisma.member.findUnique({
        where: { id: assignedLeaderId },
        include: { role: true },
      })
      if (!leader?.isActive || !hasAnyRole(leader.role, ['Leader'])) {
        return NextResponse.json({ error: 'Select an active leader' }, { status: 400 })
      }
    }
    
    // Allow editing even if locked, but only for certain fields like 'expectedTotal' or 'name'
    // If you want a strict lock, keep the line below:
    // if (ev.locked) return NextResponse.json({ error: 'Cannot edit locked event' }, { status: 409 })

    const data: any = {}
    if (name) data.name = name
    if (date) data.date = new Date(date)
    if (type) data.type = type
    if (expectedTotal !== undefined) data.expectedTotal = Number(expectedTotal)
    if (assignedLeaderId !== undefined) data.assignedLeaderId = assignedLeaderId || null

    const updated = await prisma.contributionEvent.update({ 
      where: { id }, 
      data 
    })

    return NextResponse.json({ event: updated })
  } catch (err: any) {
    console.error('PATCH /api/contributions/[id] error:', err)
    return NextResponse.json({ error: 'Failed to update event' }, { status: 500 })
  }
}

export async function DELETE(req: Request, context: any) {
  try {
    const actor = await getContributionActor(req)
    if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!hasAnyRole(actor.role, ['Admin'])) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const params = await context.params
    const id = params?.id
    if (!id) return NextResponse.json({ error: 'Missing id parameter' }, { status: 400 })

    // delete related contributions and expenses then the event
    await prisma.$transaction([
      prisma.contribution.deleteMany({ where: { eventId: id } }),
      prisma.expense.deleteMany({ where: { eventId: id } }),
      prisma.contributionEvent.delete({ where: { id } })
    ])

    return NextResponse.json({ ok: true })
  } catch (err: any) {
    console.error('DELETE /api/contributions/[id] error:', err)
    return NextResponse.json({ error: 'Failed to delete event' }, { status: 500 })
  }
}