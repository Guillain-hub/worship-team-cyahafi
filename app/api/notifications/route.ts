import { NextResponse } from "next/server"
import { getAuthPayload } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

export async function GET(req: Request) {
  const auth = getAuthPayload(req)
  if (typeof auth?.sub !== "string") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  try {
    const member = await prisma.member.findFirst({
      where: { id: auth.sub, isActive: true },
      select: { id: true },
    })
    if (!member) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    const notifications = await prisma.inboxNotification.findMany({
      where: { memberId: member.id },
      orderBy: { createdAt: "desc" },
      take: 100,
    })
    return NextResponse.json({ notifications })
  } catch (error) {
    console.error("GET_INBOX_NOTIFICATIONS_ERROR", error)
    return NextResponse.json({ error: "Unable to load notifications" }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  const auth = getAuthPayload(req)
  if (typeof auth?.sub !== "string") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  try {
    const member = await prisma.member.findFirst({
      where: { id: auth.sub, isActive: true },
      select: { id: true },
    })
    if (!member) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    const body = await req.json()
    if (body?.action === "read_all") {
      const result = await prisma.inboxNotification.updateMany({
        where: { memberId: member.id, readAt: null },
        data: { readAt: new Date() },
      })
      return NextResponse.json({ updated: result.count })
    }
    const id = typeof body?.id === "string" ? body.id : ""
    if (!id) return NextResponse.json({ error: "Notification id is required" }, { status: 400 })
    const result = await prisma.inboxNotification.updateMany({
      where: { id, memberId: member.id, readAt: null },
      data: { readAt: new Date() },
    })
    return NextResponse.json({ updated: result.count })
  } catch (error) {
    console.error("PATCH_INBOX_NOTIFICATION_ERROR", error)
    return NextResponse.json({ error: "Unable to update notification" }, { status: 500 })
  }
}
