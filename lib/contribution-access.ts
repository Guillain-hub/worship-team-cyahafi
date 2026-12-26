import { prisma } from '@/lib/prisma'
import { getAuthPayload, hasAnyRole } from '@/lib/auth'

type ContributionEventAssignment = {
  assignedLeaderId: string | null
}

export async function getContributionActor(req: Request) {
  const payload = getAuthPayload(req)
  if (typeof payload?.sub !== 'string') return null

  const member = await prisma.member.findUnique({
    where: { id: payload.sub },
    include: { role: true },
  })
  return member?.isActive ? member : null
}

export async function canEditContributionEvent(
  req: Request,
  event: ContributionEventAssignment,
) {
  const actor = await getContributionActor(req)
  if (!actor) return false
  if (hasAnyRole(actor.role, ['Admin'])) return true
  return hasAnyRole(actor.role, ['Leader']) && event.assignedLeaderId === actor.id
}
