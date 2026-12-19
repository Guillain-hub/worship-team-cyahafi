ALTER TABLE "NotificationComment"
ADD COLUMN "parentCommentId" TEXT;

ALTER TABLE "NotificationComment"
ADD CONSTRAINT "NotificationComment_parentCommentId_fkey"
FOREIGN KEY ("parentCommentId") REFERENCES "NotificationComment"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "NotificationComment_parentCommentId_createdAt_idx"
ON "NotificationComment"("parentCommentId", "createdAt");
