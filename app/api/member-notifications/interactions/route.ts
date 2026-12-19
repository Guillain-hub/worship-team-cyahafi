import { NextResponse } from "next/server"
import { getAuthPayload } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

const allowedEmojis: readonly string[] = ["👍", "❤️"]
type TargetType = "activity" | "contribution"
type ReactionTargetType = TargetType | "comment"

async function getActiveMember(req: Request) {
  const auth = getAuthPayload(req)
  if (typeof auth?.sub !== "string") return null
  return prisma.member.findFirst({
    where: { id: auth.sub, isActive: true },
    select: { id: true, fullName: true },
  })
}

function parseTargets(searchParams: URLSearchParams) {
  const targets: { type: TargetType; id: string }[] = [
    ...searchParams.getAll("activity").map((id) => ({ type: "activity" as const, id })),
    ...searchParams.getAll("contribution").map((id) => ({ type: "contribution" as const, id })),
  ]
  return targets.filter((target) => target.id.length > 0).slice(0, 200)
}

export async function GET(req: Request) {
  try {
    const member = await getActiveMember(req)
    if (!member) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

    const targets = parseTargets(new URL(req.url).searchParams)
    const activityIds = targets.filter((target) => target.type === "activity").map((target) => target.id)
    const contributionIds = targets.filter((target) => target.type === "contribution").map((target) => target.id)
    const [activityComments, contributionComments, activityReactions, contributionReactions] =
      await Promise.all([
        activityIds.length
          ? prisma.notificationComment.findMany({
              where: { targetType: "activity", targetId: { in: activityIds } },
              include: { member: { select: { id: true, fullName: true } } },
              orderBy: { createdAt: "asc" },
            })
          : [],
        contributionIds.length
          ? prisma.notificationComment.findMany({
              where: { targetType: "contribution", targetId: { in: contributionIds } },
              include: { member: { select: { id: true, fullName: true } } },
              orderBy: { createdAt: "asc" },
            })
          : [],
        activityIds.length
          ? prisma.notificationReaction.findMany({
              where: { targetType: "activity", targetId: { in: activityIds } },
              select: { targetType: true, targetId: true, memberId: true, emoji: true },
            })
          : [],
        contributionIds.length
          ? prisma.notificationReaction.findMany({
              where: { targetType: "contribution", targetId: { in: contributionIds } },
              select: { targetType: true, targetId: true, memberId: true, emoji: true },
            })
          : [],
      ])
    const comments = [...activityComments, ...contributionComments]
    const commentsById = new Map(comments.map((comment) => [comment.id, comment]))
    const commentReactions = comments.length
      ? await prisma.notificationReaction.findMany({
          where: {
            targetType: "comment",
            targetId: { in: comments.map((comment) => comment.id) },
          },
          include: { member: { select: { id: true, fullName: true } } },
        })
      : []

    const targetNames = new Map<string, string>()
    const [activities, contributionEvents] = await Promise.all([
      activityIds.length
        ? prisma.activity.findMany({
            where: { id: { in: activityIds } },
            select: { id: true, name: true },
          })
        : [],
      contributionIds.length
        ? prisma.contributionEvent.findMany({
            where: { id: { in: contributionIds } },
            select: { id: true, name: true },
          })
        : [],
    ])
    for (const activity of activities) targetNames.set(`activity:${activity.id}`, activity.name)
    for (const event of contributionEvents) targetNames.set(`contribution:${event.id}`, event.name)

    return NextResponse.json({
      comments: comments.map((comment) => ({
        id: comment.id,
        targetType: comment.targetType,
        targetId: comment.targetId,
        memberId: comment.member.id,
        memberName: comment.member.fullName,
        parentCommentId: comment.parentCommentId,
        targetName: targetNames.get(`${comment.targetType}:${comment.targetId}`) || "an event",
        content: comment.content,
        createdAt: comment.createdAt,
      })),
      reactions: [...activityReactions, ...contributionReactions, ...commentReactions],
      reactionNotices: commentReactions.map((reaction) => {
        const comment = commentsById.get(reaction.targetId)
        return {
          id: reaction.id,
          memberId: reaction.member.id,
          memberName: reaction.member.fullName,
          recipientMemberId: comment?.memberId ?? "",
          emoji: reaction.emoji,
          targetName: targetNames.get(`${comment?.targetType}:${comment?.targetId}`) || "an event",
          commentContent: comment?.content || "",
          createdAt: reaction.createdAt,
        }
      }),
    })
  } catch (error) {
    console.error("GET_MEMBER_NOTIFICATION_INTERACTIONS_ERROR", error)
    return NextResponse.json({ error: "Failed to load notification interactions" }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const member = await getActiveMember(req)
    if (!member) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

    let parsedBody: unknown
    try {
      parsedBody = await req.json()
    } catch {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 })
    }
    if (!parsedBody || typeof parsedBody !== "object" || Array.isArray(parsedBody)) {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 })
    }
    const body = parsedBody as Record<string, unknown>
    const targetType: ReactionTargetType | null =
      body.targetType === "activity" ||
      body.targetType === "contribution" ||
      body.targetType === "comment"
        ? body.targetType
        : null
    const targetId = typeof body.targetId === "string" ? body.targetId.trim() : ""
    if (!targetType || !targetId) {
      return NextResponse.json({ error: "A valid event target is required" }, { status: 400 })
    }

    if (body.action === "comment") {
      if (targetType === "comment") {
        return NextResponse.json({ error: "Replies must target an activity or contribution" }, { status: 400 })
      }
      const target = targetType === "activity"
        ? await prisma.activity.findUnique({ where: { id: targetId }, select: { id: true } })
        : await prisma.contributionEvent.findUnique({ where: { id: targetId }, select: { id: true } })
      if (!target) return NextResponse.json({ error: "Event not found" }, { status: 404 })
      const content = typeof body.content === "string" ? body.content.trim() : ""
      if (!content || content.length > 500) {
        return NextResponse.json({ error: "Comments must be between 1 and 500 characters" }, { status: 400 })
      }
      const parentCommentId =
        typeof body.parentCommentId === "string" ? body.parentCommentId : null
      if (parentCommentId) {
        const parentComment = await prisma.notificationComment.findUnique({
          where: { id: parentCommentId },
          select: { id: true, targetType: true, targetId: true, parentCommentId: true },
        })
        if (
          !parentComment ||
          parentComment.targetType !== targetType ||
          parentComment.targetId !== targetId ||
          parentComment.parentCommentId
        ) {
          return NextResponse.json({ error: "The comment cannot be replied to" }, { status: 400 })
        }
      }
      const comment = await prisma.notificationComment.create({
        data: { targetType, targetId, memberId: member.id, content, parentCommentId },
      })
      return NextResponse.json({
        comment: { ...comment, memberName: member.fullName },
      }, { status: 201 })
    }

    if (body.action === "reaction") {
      const targetExists = targetType === "comment"
        ? await prisma.notificationComment.findUnique({ where: { id: targetId }, select: { id: true } })
        : targetType === "activity"
          ? await prisma.activity.findUnique({ where: { id: targetId }, select: { id: true } })
          : await prisma.contributionEvent.findUnique({ where: { id: targetId }, select: { id: true } })
      if (!targetExists) return NextResponse.json({ error: "Reaction target not found" }, { status: 404 })
      const emoji = typeof body.emoji === "string" ? body.emoji : ""
      if (!allowedEmojis.includes(emoji)) {
        return NextResponse.json({ error: "Unsupported reaction" }, { status: 400 })
      }
      const existing = await prisma.notificationReaction.findFirst({
        where: { targetType, targetId, memberId: member.id, emoji },
        select: { id: true },
      })
      if (existing) {
        await prisma.notificationReaction.delete({ where: { id: existing.id } })
        return NextResponse.json({ reacted: false })
      }
      await prisma.notificationReaction.create({
        data: { targetType, targetId, memberId: member.id, emoji },
      })
      return NextResponse.json({ reacted: true })
    }

    return NextResponse.json({ error: "Unsupported interaction" }, { status: 400 })
  } catch (error) {
    console.error("POST_MEMBER_NOTIFICATION_INTERACTION_ERROR", error)
    return NextResponse.json({ error: "Failed to save notification interaction" }, { status: 500 })
  }
}
