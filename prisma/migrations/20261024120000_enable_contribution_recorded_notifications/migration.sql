ALTER TABLE "NotificationAutomationSettings"
ALTER COLUMN "contributionRecordedEnabled" SET DEFAULT true;

UPDATE "NotificationAutomationSettings"
SET "contributionRecordedEnabled" = true
WHERE "id" = 'default'
  AND "contributionRecordedEnabled" = false;

UPDATE "NotificationAutomationSettings"
SET "contributionRecordedMessage" = 'Your contribution for {{event}} has been recorded. Thank you.'
WHERE "id" = 'default'
  AND "contributionRecordedMessage" = 'A contribution was recorded for {{event}}.';
