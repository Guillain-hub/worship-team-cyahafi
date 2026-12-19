import { NextResponse } from "next/server"
import { getAuthPayload } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

export async function POST(req: Request) {
  const auth = getAuthPayload(req)
  if (typeof auth?.sub !== "string") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const member = await prisma.member.findFirst({
    where: { id: auth.sub, isActive: true },
    select: { id: true },
  })
  if (!member) return NextResponse.json({ error: "Member not found" }, { status: 404 })
  const body = await req.json().catch(() => ({}))
  const token = typeof body?.token === "string" ? body.token.trim() : ""
  if (!token || token.length > 4096) {
    return NextResponse.json({ error: "A valid Firebase device token is required" }, { status: 400 })
  }
  try {
    await prisma.fcmDeviceToken.upsert({
      where: { token },
      create: { memberId: member.id, token },
      update: { memberId: member.id },
    })
    return NextResponse.json({ saved: true })
  } catch (error) {
    console.error("SAVE_FCM_DEVICE_TOKEN_ERROR", error)
    return NextResponse.json({ error: "Unable to register this device" }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  const auth = getAuthPayload(req)
  if (typeof auth?.sub !== "string") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const body = await req.json().catch(() => ({}))
  const token = typeof body?.token === "string" ? body.token : ""
  if (!token) return NextResponse.json({ error: "Device token is required" }, { status: 400 })
  await prisma.fcmDeviceToken.deleteMany({ where: { memberId: auth.sub, token } })
  return NextResponse.json({ removed: true })
}
