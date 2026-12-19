import { GoogleAuth } from "google-auth-library"
import { prisma } from "@/lib/prisma"

type NotificationDraft = {
  memberId: string
  title: string
  message: string
  category?: string
  trigger?: string
  referenceId?: string
  dedupeKey?: string
}

export function renderNotificationTemplate(
  template: string,
  values: Record<string, string | number>,
) {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  )
}

function getFirebaseAuth() {
  const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_JSON
  if (!serviceAccount) return null
  try {
    return new GoogleAuth({
      credentials: JSON.parse(serviceAccount),
      scopes: ["https://www.googleapis.com/auth/firebase.messaging"],
    })
  } catch (error) {
    console.error("FIREBASE_ADMIN_INITIALIZATION_ERROR", error)
    return null
  }
}

export async function createInboxNotifications(drafts: NotificationDraft[]) {
  if (!drafts.length) return { created: 0, push: "not_needed" }
  const dedupeDrafts = drafts.filter((draft) => draft.dedupeKey)
  const existing = dedupeDrafts.length
    ? await prisma.inboxNotification.findMany({
        where: {
          OR: dedupeDrafts.map((draft) => ({
            memberId: draft.memberId,
            dedupeKey: draft.dedupeKey,
          })),
        },
        select: { memberId: true, dedupeKey: true },
      })
    : []
  const existingKeys = new Set(existing.map((item) => `${item.memberId}:${item.dedupeKey}`))
  const newDrafts = drafts.filter(
    (draft) => !draft.dedupeKey || !existingKeys.has(`${draft.memberId}:${draft.dedupeKey}`),
  )
  const result = await prisma.inboxNotification.createMany({
    data: drafts.map((draft) => ({
      ...draft,
      category: draft.category || "system",
    })),
    skipDuplicates: true,
  })
  if (!result.count) return { created: 0, push: "not_needed" }
  const auth = getFirebaseAuth()
  if (!auth) return { created: result.count, push: process.env.FIREBASE_SERVICE_ACCOUNT_JSON ? "failed" : "not_configured" }

  try {
    const memberIds = [...new Set(newDrafts.map((draft) => draft.memberId))]
    const devices = await prisma.fcmDeviceToken.findMany({
      where: { memberId: { in: memberIds } },
      select: { id: true, memberId: true, token: true },
    })
    const draftsByMember = new Map(newDrafts.map((draft) => [draft.memberId, draft]))
    const credential = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "{}")
    const client = await auth.getClient()
    const accessTokenResponse = await client.getAccessToken()
    const accessToken = accessTokenResponse.token
    if (!accessToken || !credential.project_id) throw new Error("Firebase service-account credentials are missing project_id or access token.")
    const failedTokens: string[] = []
    const failures = await Promise.all(devices.map(async (device) => {
      const draft = draftsByMember.get(device.memberId) || drafts[0]
      const response = await fetch(
        `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(credential.project_id)}/messages:send`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message: {
              token: device.token,
              notification: { title: draft.title, body: draft.message },
              data: { url: "/dashboard/member/notifications" },
              webpush: { notification: { icon: "/icons/icon-192.png" } },
            },
          }),
        },
      )
      if (response.ok) return false
      const detail = await response.text()
      if (response.status === 404 || detail.includes("UNREGISTERED")) {
        failedTokens.push(device.id)
      }
      console.error("FCM_NOTIFICATION_DELIVERY_FAILURE", { status: response.status, detail })
      return true
    }))
    if (failedTokens.length) {
      await prisma.fcmDeviceToken.deleteMany({ where: { id: { in: failedTokens } } })
    }
    return {
      created: result.count,
      push: devices.length
        ? failures.some(Boolean) ? "partially_failed" : "sent"
        : "no_subscribed_devices",
    }
  } catch (error) {
    console.error("FCM_NOTIFICATION_DELIVERY_ERROR", error)
    return { created: result.count, push: "failed" }
  }
}

export async function sendAutomatedNotification(
  trigger: "activity_created" | "contribution_event_created" | "contribution_recorded",
  values: Record<string, string | number>,
  dedupeKey: string,
  referenceId: string,
  recipientIds?: string[],
) {
  const settings = await prisma.notificationAutomationSettings.upsert({
    where: { id: "default" },
    create: {},
    update: {
      activityEnabled: true,
      contributionEventEnabled: true,
      contributionRecordedEnabled: true,
    },
  })
  const config = {
    activity_created: {
      enabled: settings.activityEnabled,
      title: settings.activityTitle,
      message: settings.activityMessage,
      category: "event",
    },
    contribution_event_created: {
      enabled: settings.contributionEventEnabled,
      title: settings.contributionEventTitle,
      message: settings.contributionEventMessage,
      category: "contribution",
    },
    contribution_recorded: {
      enabled: settings.contributionRecordedEnabled,
      title: settings.contributionRecordedTitle,
      message: settings.contributionRecordedMessage,
      category: "contribution",
    },
  }[trigger]
  if (!config.enabled) return { created: 0, push: "disabled" }
  const members = await prisma.member.findMany({
    where: {
      isActive: true,
      ...(recipientIds ? { id: { in: [...new Set(recipientIds)] } } : {}),
    },
    select: { id: true },
  })
  return createInboxNotifications(members.map(({ id }) => ({
    memberId: id,
    title: renderNotificationTemplate(config.title, values),
    message: renderNotificationTemplate(config.message, values),
    category: config.category,
    trigger,
    referenceId,
    dedupeKey: `${dedupeKey}:${id}`,
  })))
}
