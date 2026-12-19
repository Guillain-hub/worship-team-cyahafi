CREATE TABLE "NotificationAutomationSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "attendanceThreshold" INTEGER NOT NULL DEFAULT 50,
    "attendanceTitle" TEXT NOT NULL DEFAULT 'Attendance reminder',
    "attendanceMessage" TEXT NOT NULL DEFAULT 'Hi {{name}}, your attendance is {{percentage}}%. We missed you at recent activities.',
    "activityEnabled" BOOLEAN NOT NULL DEFAULT true,
    "activityTitle" TEXT NOT NULL DEFAULT 'New activity',
    "activityMessage" TEXT NOT NULL DEFAULT '{{activity}} is scheduled for {{date}}{{time}}.',
    "contributionEventEnabled" BOOLEAN NOT NULL DEFAULT true,
    "contributionEventTitle" TEXT NOT NULL DEFAULT 'New contribution event',
    "contributionEventMessage" TEXT NOT NULL DEFAULT '{{event}} is now open for contributions.',
    "contributionRecordedEnabled" BOOLEAN NOT NULL DEFAULT true,
    "contributionRecordedTitle" TEXT NOT NULL DEFAULT 'Contribution recorded',
    "contributionRecordedMessage" TEXT NOT NULL DEFAULT 'A contribution was recorded for {{event}}.',
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "NotificationAutomationSettings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InboxNotification" (
    "id" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'system',
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "trigger" TEXT,
    "dedupeKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMP(3),
    CONSTRAINT "InboxNotification_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "InboxNotification_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "FcmDeviceToken" (
    "id" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FcmDeviceToken_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "FcmDeviceToken_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "InboxNotification_memberId_dedupeKey_key" ON "InboxNotification"("memberId", "dedupeKey");
CREATE INDEX "InboxNotification_memberId_createdAt_idx" ON "InboxNotification"("memberId", "createdAt");
CREATE INDEX "InboxNotification_memberId_readAt_idx" ON "InboxNotification"("memberId", "readAt");
CREATE UNIQUE INDEX "FcmDeviceToken_token_key" ON "FcmDeviceToken"("token");
CREATE INDEX "FcmDeviceToken_memberId_idx" ON "FcmDeviceToken"("memberId");
