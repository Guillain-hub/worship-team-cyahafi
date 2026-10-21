ALTER TABLE "ContributionEvent" ADD COLUMN "assignedLeaderId" TEXT;

ALTER TABLE "ContributionEvent"
ADD CONSTRAINT "ContributionEvent_assignedLeaderId_fkey"
FOREIGN KEY ("assignedLeaderId") REFERENCES "Member"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "ContributionEvent_assignedLeaderId_idx"
ON "ContributionEvent"("assignedLeaderId");
