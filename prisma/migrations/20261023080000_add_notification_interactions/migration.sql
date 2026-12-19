CREATE TABLE "NotificationComment" (
    "id" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NotificationComment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "NotificationComment_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "NotificationReaction" (
    "id" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "emoji" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NotificationReaction_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "NotificationReaction_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "NotificationComment_targetType_targetId_createdAt_idx" ON "NotificationComment"("targetType", "targetId", "createdAt");
CREATE UNIQUE INDEX "NotificationReaction_targetType_targetId_memberId_emoji_key" ON "NotificationReaction"("targetType", "targetId", "memberId", "emoji");
CREATE INDEX "NotificationReaction_targetType_targetId_idx" ON "NotificationReaction"("targetType", "targetId");
