ALTER TABLE "ContributionEvent"
ADD COLUMN IF NOT EXISTS "monthlyAmount" DOUBLE PRECISION NOT NULL DEFAULT 0;

CREATE TABLE "ContributionFollowUpSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "newMonthDay" INTEGER NOT NULL DEFAULT 1,
    "newMonthTime" TEXT NOT NULL DEFAULT '09:00',
    "followUpDay" INTEGER NOT NULL DEFAULT 10,
    "followUpTime" TEXT NOT NULL DEFAULT '09:00',
    "finalReminderEnabled" BOOLEAN NOT NULL DEFAULT false,
    "finalReminderDay" INTEGER NOT NULL DEFAULT 20,
    "finalReminderTime" TEXT NOT NULL DEFAULT '09:00',
    "includeCurrentMonth" BOOLEAN NOT NULL DEFAULT true,
    "includePreviousUnpaid" BOOLEAN NOT NULL DEFAULT true,
    "mode" TEXT NOT NULL DEFAULT 'REVIEW',
    "title" TEXT NOT NULL DEFAULT 'Contribution reminder',
    "message" TEXT NOT NULL DEFAULT 'Hello {{member_name}}, this is a friendly reminder about your choir contribution for {{unpaid_months}}.',
    "timeZone" TEXT NOT NULL DEFAULT 'Africa/Kigali',
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ContributionFollowUpSettings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ContributionReminderAttempt" (
    "id" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "eventId" TEXT,
    "scheduleKey" TEXT NOT NULL,
    "monthKeys" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "channel" TEXT NOT NULL DEFAULT 'IN_APP',
    "error" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ContributionReminderAttempt_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ContributionReminderAttempt_memberId_fkey"
      FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ContributionReminderAttempt_eventId_fkey"
      FOREIGN KEY ("eventId") REFERENCES "ContributionEvent"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "ContributionReminderAudit" (
    "id" TEXT NOT NULL,
    "actorMemberId" TEXT,
    "action" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ContributionReminderAudit_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ContributionReminderAttempt_scheduleKey_key"
  ON "ContributionReminderAttempt"("scheduleKey");
CREATE INDEX "ContributionReminderAttempt_createdAt_idx"
  ON "ContributionReminderAttempt"("createdAt");
CREATE INDEX "ContributionReminderAttempt_memberId_createdAt_idx"
  ON "ContributionReminderAttempt"("memberId", "createdAt");
CREATE INDEX "ContributionReminderAttempt_status_createdAt_idx"
  ON "ContributionReminderAttempt"("status", "createdAt");
CREATE INDEX "ContributionReminderAudit_createdAt_idx"
  ON "ContributionReminderAudit"("createdAt");
