# Notification management setup

The Admin dashboard includes **Notification Manager**. Messages are saved to each
recipient's in-app notification page. Phone push is optional and uses Firebase
Cloud Messaging (FCM) for devices that enable browser notifications.

## Database

Apply the additive SQL files
`prisma/migrations/20261023120000_add_managed_notifications/migration.sql` and
`prisma/migrations/20261023140000_add_notification_reference_id/migration.sql`
in chronological order before deploying the application. This repository's
existing migration history is not currently compatible with `prisma migrate`
because its migration lock identifies a different database provider. For a
Supabase-hosted database, run the SQL in the Supabase SQL Editor.

## Firebase phone push

In Firebase Console:

1. Create or select the web app for this project.
2. Enable Firebase Cloud Messaging and create a Web Push certificate (VAPID key).
3. Create a service account with permission to send Firebase Cloud Messaging
   messages.
4. Set the following environment variables in the deployment environment:

```text
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
NEXT_PUBLIC_FIREBASE_VAPID_KEY=
FIREBASE_SERVICE_ACCOUNT_JSON=
```

The `NEXT_PUBLIC_` values are Firebase's web-app configuration and VAPID public
key. `FIREBASE_SERVICE_ACCOUNT_JSON` is the full service-account JSON and must
remain private; never use a `NEXT_PUBLIC_` prefix for it. The app uses the
service account's `project_id` and access token to send FCM HTTP v1 messages.

After deployment over HTTPS, members can open Notifications and choose **Enable
phone alerts** on each device. Browser permission is required. The app inbox
continues working when Firebase is not configured; the Manager page reports
which Firebase configuration steps remain.

## Admin behavior

- Attendance rate is calculated over all recorded attendance rows for each
  active member. Excused rows do not count in the rate. The admin enters a
  percentage, chooses whether to match rates below, above, or equal to it, and
  clicks **Load members**. They can optionally uncheck recipients and send a
  custom title and message to the selected members.
- Activity creation, contribution-event creation, and contribution recording
  have separate enable switches and editable title/message templates. Activity
  and contribution-event templates send to active members. A contribution
  recorded notice is sent privately to the affected member and appears in the
  Contributions notification filter. The contribution-recorded notification is
  enabled by default.
- Admins can select a contribution event, choose members with no positive
  contribution recorded for it, and send a custom reminder.
- Templates support `{{name}}`, `{{percentage}}`, `{{activity}}`, `{{date}}`,
  `{{time}}`, and `{{event}}`, as applicable to the selected notification.

## Contribution follow-up

The Admin dashboard's **Contribution Notifications** page uses existing active
members, `MONTHLY` contribution events, and their linked contribution records.
A record for a member and monthly event means that month is paid; no record
means pending. Months without an existing monthly event are not created or
counted. The application currently does not have a reliable monthly obligation
amount, so this feature intentionally does not calculate or display balances
or amounts.

Apply `prisma/migrations/20261024110000_add_contribution_followups/migration.sql`
after the managed-notification SQL above. This migration creates persistent
settings, reminder-attempt/idempotency records, and audit records. As with the
other SQL migrations in this project, apply it through the Supabase SQL Editor
when Prisma's existing migration history is not compatible with the database.

Configure `CRON_SECRET` in the deployment environment. Vercel's scheduled
request calls `/api/cron/contribution-followups` once per minute and authorizes
it with `Authorization: Bearer $CRON_SECRET`. The route checks the saved day,
time, and timezone, then creates deduplicated attempts from existing monthly
events. Review mode queues drafts; automatic mode sends eligible reminders.
Automatic reminders are disabled until an admin enables them in the control
panel. A deployment platform other than Vercel must schedule the same
authorized GET request at least once per minute. The app inbox is the source
of truth; Firebase push is optional and requires the configuration above.

The Admin page supports previewing, editing, excluding, and explicitly sending
drafts, rerunning a contribution check, retrying failed attempts, and reviewing
notification history. Every send rechecks current eligibility; notification
deduplication prevents a successful reminder from being sent twice for the
same recipient, reminder stage, and month.
In automatic mode, the scheduler retries failed attempts after five minutes,
up to three times within three days. Admins can also retry failed attempts from
history, subject to the same retry limit.
