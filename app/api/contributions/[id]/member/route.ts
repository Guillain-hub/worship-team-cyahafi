import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { canEditContributionEvent } from '@/lib/contribution-access'
import { sendAutomatedNotification } from '@/lib/managed-notifications'

async function resolveParams(context: any) {
  const params = context?.params
  return typeof params?.then === 'function' ? await params : params
}

export async function PUT(req: Request, context: any) {
  try {
    const resolved = await resolveParams(context)
    const id = resolved?.id
    if (!id) return NextResponse.json({ error: 'Missing id parameter' }, { status: 400 })
    const body = await req.json().catch(() => ({}))
    const { memberId, amount, note } = body || {}
    if (!memberId) return NextResponse.json({ error: 'memberId required' }, { status: 400 })
    const ev = await prisma.contributionEvent.findUnique({ where: { id } })
    if (!ev) return NextResponse.json({ error: 'Event not found' }, { status: 404 })
    if (!(await canEditContributionEvent(req, ev))) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    if (ev.locked) return NextResponse.json({ error: 'Event already locked' }, { status: 409 })

    // upsert by memberId+eventId (no unique constraint) -> find then create/update
    const existing = await prisma.contribution.findFirst({ where: { eventId: id, memberId } })
    let result
    const nextAmount = Number(amount) || existing?.amount || 0
    if (existing) {
      const amountChanged = Number(existing.amount) !== nextAmount
      const noteChanged = note !== undefined && note !== existing.note
      if (!amountChanged && !noteChanged) {
        result = existing
      } else {
        result = await prisma.contribution.update({
          where: { id: existing.id },
          data: {
            amount: nextAmount,
            note: note ?? existing.note,
            ...(amountChanged ? { createdAt: new Date() } : {}),
          },
        })
      }
    } else {
      result = await prisma.contribution.create({
        data: { memberId, eventId: id, amount: nextAmount, note: note ?? null },
      })
    }

    let notification: Awaited<ReturnType<typeof sendAutomatedNotification>> | null = null
    let notificationWarning: string | undefined
    if (!existing) {
      try {
        notification = await sendAutomatedNotification(
          "contribution_recorded",
          { event: ev.name },
          `contribution-recorded:${result.id}`,
          id,
          [memberId],
        )
      } catch (notificationError) {
        console.error("CONTRIBUTION_RECORDED_NOTIFICATION_ERROR", notificationError)
        notificationWarning = "The contribution was saved, but its notification could not be sent."
      }
    }
    return NextResponse.json({ contribution: result, notification, notificationWarning })
  } catch (err: any) {
    console.error('PUT /api/contributions/[id]/member error:', err)
    return NextResponse.json({ error: String(err?.message || err) }, { status: 500 })
  }
}

export async function DELETE(req: Request, context: any) {
  try {
    const resolved = await resolveParams(context)
    const id = resolved?.id
    if (!id) return NextResponse.json({ error: 'Missing id parameter' }, { status: 400 })
    const body = await req.json().catch(() => ({}))
    const { memberId } = body || {}
    if (!memberId) return NextResponse.json({ error: 'memberId required' }, { status: 400 })
    const ev = await prisma.contributionEvent.findUnique({ where: { id } })
    if (!ev) return NextResponse.json({ error: 'Event not found' }, { status: 404 })
    if (!(await canEditContributionEvent(req, ev))) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    if (ev.locked) return NextResponse.json({ error: 'Event already locked' }, { status: 409 })

    const existing = await prisma.contribution.findFirst({ where: { eventId: id, memberId } })
    if (!existing) return NextResponse.json({ ok: true })
    await prisma.contribution.delete({ where: { id: existing.id } })
    return NextResponse.json({ ok: true })
  } catch (err: any) {
    console.error('DELETE /api/contributions/[id]/member error:', err)
    return NextResponse.json({ error: String(err?.message || err) }, { status: 500 })
  }
}
