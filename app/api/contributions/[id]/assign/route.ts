import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { hasAnyRole } from '@/lib/auth'
import { getContributionActor } from '@/lib/contribution-access'

export async function PUT(req: Request, { params }: { params: Promise<{ id?: string }> }) {
  const { id } = await params
  if (!id) return NextResponse.json({ error: 'Contribution event id required' }, { status: 400 })

  const actor = await getContributionActor(req)
  if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasAnyRole(actor.role, ['Admin'])) {
    return NextResponse.json({ error: 'Forbidden: only Admin can assign leaders' }, { status: 403 })
  }

  try {
    const body = await req.json()
    const { assignedLeaderId } = body
    if (assignedLeaderId !== null && typeof assignedLeaderId !== 'string') {
      return NextResponse.json({ error: 'assignedLeaderId must be a leader id or null' }, { status: 400 })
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

    const event = await prisma.contributionEvent.update({
      where: { id },
      data: { assignedLeaderId },
      select: {
        id: true,
        assignedLeaderId: true,
        assignedLeader: { select: { id: true, fullName: true } },
      },
    })

    return NextResponse.json({ success: true, event })
  } catch (error) {
    console.error('PUT /api/contributions/[id]/assign error:', error)
    return NextResponse.json({
      error: 'Unable to assign contribution leader',
      details: error instanceof Error ? error.message : String(error),
    }, { status: 500 })
  }
}
