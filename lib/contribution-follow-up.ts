import { prisma } from "@/lib/prisma"

export type FollowUpRecipient = {
  memberId: string
  memberName: string
  currentMonth: string
  unpaidMonthKeys: string[]
  unpaidMonths: string[]
}

export function getMonthKey(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date)
  const year = parts.find((part) => part.type === "year")?.value
  const month = parts.find((part) => part.type === "month")?.value
  if (!year || !month) throw new Error("Unable to determine the current month for the configured time zone.")
  return `${year}-${month}`
}

export function formatMonthKey(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number)
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  })
}

export async function getContributionFollowUpSnapshot(timeZone: string) {
  const [members, events] = await Promise.all([
    prisma.member.findMany({
      where: { isActive: true },
      select: { id: true, fullName: true, createdAt: true },
      orderBy: { fullName: "asc" },
    }),
    prisma.contributionEvent.findMany({
      where: { type: "MONTHLY" },
      select: {
        id: true,
        name: true,
        date: true,
        contributions: { select: { memberId: true } },
      },
      orderBy: { date: "asc" },
    }),
  ])

  const paidByMonth = new Map<string, Set<string>>()
  const eventDatesByMonth = new Map<string, Date[]>()
  for (const event of events) {
    const monthKey = getMonthKey(event.date, timeZone)
    const dates = eventDatesByMonth.get(monthKey) || []
    dates.push(event.date)
    eventDatesByMonth.set(monthKey, dates)
    const paid = paidByMonth.get(monthKey) || new Set<string>()
    for (const contribution of event.contributions) paid.add(contribution.memberId)
    paidByMonth.set(monthKey, paid)
  }

  const currentMonth = getMonthKey(new Date(), timeZone)
  const knownMonths = [...paidByMonth.keys()].filter((month) => month <= currentMonth).sort()
  const recipients: FollowUpRecipient[] = members.map((member) => {
    const applicableMonths = knownMonths.filter((month) =>
      eventDatesByMonth.get(month)?.some((eventDate) => eventDate >= member.createdAt),
    )
    const unpaidMonthKeys = applicableMonths.filter((month) => !paidByMonth.get(month)?.has(member.id))
    return {
      memberId: member.id,
      memberName: member.fullName,
      currentMonth,
      unpaidMonthKeys,
      unpaidMonths: unpaidMonthKeys.map(formatMonthKey),
    }
  })

  const currentMonthPaid = paidByMonth.get(currentMonth) || new Set<string>()
  const currentMonthEventExists = paidByMonth.has(currentMonth)
  const pendingCurrent = currentMonthEventExists
    ? recipients.filter((recipient) => !currentMonthPaid.has(recipient.memberId))
    : []
  const pendingPrevious = recipients.filter((recipient) =>
    knownMonths.some((month) => month < currentMonth && !paidByMonth.get(month)?.has(recipient.memberId)),
  )
  const currentMonthLabel = formatMonthKey(currentMonth)
  const previousUnpaidMonthCount = recipients.reduce((total, recipient) =>
    total + recipient.unpaidMonthKeys.filter((month) => month < currentMonth).length,
  0)

  return {
    currentMonth,
    currentMonthLabel,
    currentMonthEventExists,
    members: recipients,
    eventsByMonth: Object.fromEntries(
      events.map((event) => [getMonthKey(event.date, timeZone), event.id]),
    ),
    summary: {
      activeMembers: members.length,
      pendingCurrentCount: pendingCurrent.length,
      pendingPreviousCount: pendingPrevious.length,
      previousUnpaidMonthCount,
      currentMonthPaidCount: currentMonthEventExists ? currentMonthPaid.size : 0,
    },
  }
}

export function createFollowUpMessage(
  template: string,
  recipient: FollowUpRecipient,
  selectedMonths: string[],
) {
  const monthNames = selectedMonths.length ? selectedMonths.map(formatMonthKey).join(", ") : formatMonthKey(recipient.currentMonth)
  const replacements: Record<string, string> = {
    member_name: recipient.memberName,
    current_month: formatMonthKey(recipient.currentMonth),
    unpaid_months: monthNames,
  }
  return template.replace(/\{\{(member_name|current_month|unpaid_months)\}\}|\{(member_name|current_month|unpaid_months)\}/g, (_, doubleKey: string, singleKey: string) =>
    replacements[doubleKey || singleKey],
  )
}
