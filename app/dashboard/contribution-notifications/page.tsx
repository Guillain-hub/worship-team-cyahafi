"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  BellRing,
  CalendarClock,
  Check,
  CircleAlert,
  Clock3,
  LoaderCircle,
  RefreshCw,
  Save,
  Send,
  Smartphone,
  Users,
} from "lucide-react"
import { useAuth } from "@/components/auth-provider"

type Settings = {
  enabled: boolean
  newMonthDay: number
  newMonthTime: string
  followUpDay: number
  followUpTime: string
  finalReminderEnabled: boolean
  finalReminderDay: number
  finalReminderTime: string
  includeCurrentMonth: boolean
  includePreviousUnpaid: boolean
  mode: "REVIEW" | "AUTOMATIC"
  title: string
  message: string
  timeZone: string
}
type SnapshotMember = {
  memberId: string
  memberName: string
  unpaidMonthKeys: string[]
  unpaidMonths: string[]
}
type Snapshot = {
  currentMonth: string
  currentMonthLabel: string
  currentMonthEventExists: boolean
  members: SnapshotMember[]
  summary: {
    activeMembers: number
    pendingCurrentCount: number
    pendingPreviousCount: number
    previousUnpaidMonthCount: number
    currentMonthPaidCount: number
  }
}
type Attempt = {
  id: string
  memberName: string
  title: string
  message: string
  months: string[]
  status: string
  retryCount?: number
  channel?: string
  error?: string | null
  createdAt?: string
  sentAt?: string | null
}
type PageData = {
  settings: Settings
  snapshot: Snapshot
  pendingDrafts: Attempt[]
  history: Attempt[]
  notificationCounts: { sent: number; pending: number; failed: number; delivered: number }
  firebase: { configured: boolean; registeredDevices: number }
  scheduledReminders: { stage: string; day: number; time: string; enabled: boolean }[]
}
type Draft = Attempt & { selected: boolean }

const fieldClass = "min-h-11 w-full rounded-lg border border-[#D7E4D9] bg-white px-3 text-sm text-[#163D2E] outline-none transition focus-visible:border-[#08784F] focus-visible:ring-2 focus-visible:ring-[#08784F]/20"
const primaryButton = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#08784F] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#066340] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#08784F] disabled:cursor-not-allowed disabled:opacity-50"
const secondaryButton = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[#08784F] bg-white px-4 py-2 text-sm font-semibold text-[#08784F] transition hover:bg-[#F0F8F2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#08784F] disabled:cursor-not-allowed disabled:opacity-50"

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again."
}

function moneyNotConfiguredMessage() {
  return "This project records contribution status per existing monthly event; it has no reliable monthly amount due to calculate."
}

function statusClass(status: string) {
  if (status === "SENT") return "bg-[#E8F4EC] text-[#176341]"
  if (status === "FAILED") return "bg-red-50 text-red-800"
  if (status === "SKIPPED") return "bg-slate-100 text-slate-700"
  return "bg-amber-50 text-amber-800"
}

export default function ContributionNotificationsPage() {
  const { user } = useAuth()
  const [data, setData] = useState<PageData | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [stage, setStage] = useState("MANUAL")
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [status, setStatus] = useState("")

  const load = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const response = await fetch("/api/admin/contribution-followups", { cache: "no-store" })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Unable to load contribution reminders.")
      setData(result)
      setSettings(result.settings)
      setDrafts((current) => current.length
        ? current
        : result.pendingDrafts.map((draft: Attempt) => ({ ...draft, selected: true })))
    } catch (loadError) {
      setError(errorMessage(loadError))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (user) void load()
  }, [load, user])

  const outstandingMembers = useMemo(
    () => data?.snapshot.members.filter((member) => member.unpaidMonthKeys.length > 0) || [],
    [data],
  )
  const selectedDrafts = drafts.filter((draft) => draft.selected && draft.status === "PENDING")

  const updateSettings = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setSettings((current) => current ? { ...current, [key]: value } : current)
  }

  const callAction = async (action: string, body: Record<string, unknown> = {}) => {
    const response = await fetch("/api/admin/contribution-followups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...body }),
    })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || "Unable to process contribution reminders.")
    return result
  }

  const saveSettings = async () => {
    if (!settings) return
    setBusy(true)
    setError("")
    setStatus("")
    try {
      const response = await fetch("/api/admin/contribution-followups", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Unable to save settings.")
      setSettings(result.settings)
      setStatus("Contribution reminder settings saved.")
      await load()
    } catch (saveError) {
      setError(errorMessage(saveError))
    } finally {
      setBusy(false)
    }
  }

  const createDrafts = async (action: "preview" | "run_check") => {
    if (!settings) return
    if (action === "run_check" && settings.mode === "AUTOMATIC" &&
      !window.confirm("Run the check and send reminders to eligible members now? Balances will be rechecked before sending.")) {
      return
    }
    setBusy(true)
    setError("")
    setStatus("")
    try {
      const result = await callAction(action, { stage })
      if (result.attempts?.length) {
        setDrafts(result.attempts
          .filter((attempt: Attempt) => attempt.status === "PENDING")
          .map((attempt: Attempt) => ({ ...attempt, selected: true })))
        setStatus(`${result.attempts.length} pending reminder draft${result.attempts.length === 1 ? "" : "s"} ready for review.`)
      } else if (result.outcomes?.length) {
        const sent = result.outcomes.filter((outcome: { status: string }) => outcome.status === "SENT").length
        const failed = result.outcomes.filter((outcome: { status: string }) => outcome.status === "FAILED").length
        setStatus(`Check complete: ${sent} sent, ${failed} failed.`)
        setDrafts([])
      } else {
        setDrafts([])
        setStatus("Check complete. No new eligible reminders were found.")
      }
      await load()
    } catch (actionError) {
      setError(errorMessage(actionError))
    } finally {
      setBusy(false)
    }
  }

  const sendSelected = async () => {
    if (!selectedDrafts.length || !window.confirm(`Send reminders to ${selectedDrafts.length} selected members? Their unpaid status will be checked again before sending.`)) return
    setBusy(true)
    setError("")
    setStatus("")
    try {
      const result = await callAction("send_selected", {
        attempts: selectedDrafts.map(({ id, message }) => ({ id, message })),
      })
      const sent = result.outcomes.filter((outcome: { status: string }) => outcome.status === "SENT").length
      const failed = result.outcomes.filter((outcome: { status: string }) => outcome.status === "FAILED").length
      setStatus(`Sending complete: ${sent} sent, ${failed} failed.`)
      setDrafts([])
      await load()
    } catch (sendError) {
      setError(errorMessage(sendError))
    } finally {
      setBusy(false)
    }
  }

  const retry = async (attempt: Attempt) => {
    if (!window.confirm(`Retry the failed reminder for ${attempt.memberName}?`)) return
    setBusy(true)
    setError("")
    setStatus("")
    try {
      const result = await callAction("retry_failed", { attempts: [{ id: attempt.id, message: attempt.message }] })
      const outcome = result.outcomes[0]
      setStatus(outcome?.status === "SENT" ? "Reminder retry sent." : `Retry result: ${outcome?.status || "unknown"}.`)
      await load()
    } catch (retryError) {
      setError(errorMessage(retryError))
    } finally {
      setBusy(false)
    }
  }

  const updateDraft = (id: string, update: Partial<Draft>) => {
    setDrafts((current) => current.map((draft) => draft.id === id ? { ...draft, ...update } : draft))
  }

  if (!user) return null
  if (loading && !data) {
    return <div className="flex min-h-48 items-center justify-center text-sm text-[#52685B]"><LoaderCircle className="mr-2 h-5 w-5 animate-spin" />Loading contribution notifications…</div>
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 px-3 pb-8 pt-3 text-[#173B2E] sm:space-y-5 sm:px-5 sm:pt-5">
      <header className="rounded-xl border border-[#DCEAE0] bg-white px-4 py-3 shadow-sm sm:rounded-2xl sm:px-5 sm:py-4">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F4EC] text-[#08784F]">
            <BellRing aria-hidden="true" className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-bold tracking-tight sm:text-xl">Contribution notifications</h1>
            <p className="mt-1 text-sm leading-5 text-[#61766A]">Review unpaid monthly contributions and send private reminders to the right members.</p>
          </div>
          <button type="button" onClick={() => void load()} disabled={loading || busy} aria-label="Refresh contribution notification data" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#49705B] hover:bg-[#F3F8F4] focus-visible:outline-2 focus-visible:outline-[#08784F] disabled:opacity-50">
            <RefreshCw aria-hidden="true" className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </header>

      <nav aria-label="Follow-up type" className="grid grid-cols-2 gap-2 rounded-xl border border-[#DCEAE0] bg-white p-1.5 shadow-sm">
        <Link href="/dashboard/notification-management" className="inline-flex min-h-11 items-center justify-center rounded-lg px-3 text-center text-sm font-semibold text-[#61766A] hover:bg-[#F3F8F4] hover:text-[#176341] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#08784F]">Attendance follow-up</Link>
        <Link href="/dashboard/contribution-notifications" aria-current="page" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#E8F4EC] px-3 text-center text-sm font-semibold text-[#176341] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#08784F]">Contribution follow-up</Link>
      </nav>

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {status && <p role="status" className="rounded-lg border border-[#B9D9C2] bg-[#F0F8F2] p-3 text-sm text-[#176341]">{status}</p>}

      {data && settings && (
        <>
          <section aria-label="Contribution summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { title: "Members with unpaid months", value: outstandingMembers.length, note: "Active members" },
              { title: "Current month pending", value: data.snapshot.summary.pendingCurrentCount, note: data.snapshot.currentMonthLabel },
              { title: "Previous unpaid members", value: data.snapshot.summary.pendingPreviousCount, note: `${data.snapshot.summary.previousUnpaidMonthCount} unpaid month records` },
              { title: "Reminder status", value: `${data.notificationCounts.sent} sent`, note: `${data.notificationCounts.pending} pending · ${data.notificationCounts.failed} failed` },
            ].map((card) => (
              <article key={card.title} className="min-w-0 rounded-xl border border-[#DCEAE0] bg-white p-3 shadow-sm sm:p-4">
                <p className="text-xs font-medium leading-4 text-[#61766A]">{card.title}</p>
                <p className="mt-2 break-words text-xl font-bold text-[#163D2E] sm:text-2xl">{card.value}</p>
                <p className="mt-1 text-xs text-[#728277]">{card.note}</p>
              </article>
            ))}
          </section>

          <section className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(18rem,0.85fr)]">
            <article className="min-w-0 rounded-xl border border-[#DCEAE0] bg-white p-4 shadow-sm sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-[#163D2E]">Members with unpaid contributions</h2>
                  <p className="mt-1 text-sm text-[#61766A]">{data.snapshot.currentMonthEventExists ? `Paid status is based on a contribution record for an existing monthly event. Current month: ${data.snapshot.currentMonthLabel}.` : `No monthly event exists for ${data.snapshot.currentMonthLabel}; that month is not counted as unpaid.`}</p>
                </div>
                <Users aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-[#08784F]" />
              </div>
              {outstandingMembers.length ? (
                <ul className="mt-4 divide-y divide-[#EDF2EE]">
                  {outstandingMembers.slice(0, 8).map((member) => (
                    <li key={member.memberId} className="flex min-w-0 items-start justify-between gap-3 py-3 first:pt-0">
                      <span className="truncate text-sm font-medium text-[#254B37]">{member.memberName}</span>
                      <span className="max-w-[58%] text-right text-xs leading-5 text-[#61766A]">{member.unpaidMonths.join(", ")}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 rounded-lg bg-[#F4F8F5] p-3 text-sm text-[#61766A]">No active members currently have unpaid months in the existing monthly event records.</p>
              )}
              {outstandingMembers.length > 8 && <p className="mt-2 text-xs text-[#61766A]">Showing 8 of {outstandingMembers.length} members.</p>}
            </article>

            <article className="min-w-0 rounded-xl border border-[#DCEAE0] bg-white p-4 shadow-sm sm:p-5">
              <div className="flex items-start gap-2">
                <CalendarClock aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-[#08784F]" />
                <div>
                  <h2 className="font-semibold text-[#163D2E]">Upcoming reminder schedule</h2>
                  <p className="mt-1 text-sm text-[#61766A]">Times shown in {settings.timeZone}.</p>
                </div>
              </div>
              <ul className="mt-4 space-y-2">
                {data.scheduledReminders.map((reminder) => (
                  <li key={reminder.stage} className="flex items-center justify-between gap-3 rounded-lg bg-[#F4F8F5] px-3 py-2.5 text-sm">
                    <span className="font-medium text-[#254B37]">{reminder.stage}</span>
                    <span className="text-right text-[#61766A]">Day {reminder.day} · {reminder.time}</span>
                  </li>
                ))}
              </ul>
              {!settings.enabled && <p className="mt-3 text-xs font-medium text-amber-800">Automatic reminders are paused.</p>}
              <p className="mt-3 text-xs leading-5 text-[#728277]">{moneyNotConfiguredMessage()}</p>
            </article>
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <article className="min-w-0 rounded-xl border border-[#DCEAE0] bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-4">
                <h2 className="font-semibold text-[#163D2E]">Notification settings</h2>
                <p className="mt-1 text-sm text-[#61766A]">Configure the schedule, recipient rules, and review workflow.</p>
              </div>
              <div className="space-y-4">
                <label className="flex min-h-11 items-center justify-between gap-3 rounded-lg bg-[#F4F8F5] px-3 py-2 text-sm font-medium text-[#254B37]">
                  <span>Enable scheduled reminders</span>
                  <input type="checkbox" checked={settings.enabled} onChange={(event) => updateSettings("enabled", event.target.checked)} className="h-5 w-5 accent-[#08784F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#08784F]" />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-sm font-medium text-[#254B37]">New-month day<input type="number" min={1} max={31} value={settings.newMonthDay} onChange={(event) => updateSettings("newMonthDay", Number(event.target.value))} className={`${fieldClass} mt-1`} /></label>
                  <label className="text-sm font-medium text-[#254B37]">Time<input type="time" value={settings.newMonthTime} onChange={(event) => updateSettings("newMonthTime", event.target.value)} className={`${fieldClass} mt-1`} /></label>
                  <label className="text-sm font-medium text-[#254B37]">Follow-up day<input type="number" min={1} max={31} value={settings.followUpDay} onChange={(event) => updateSettings("followUpDay", Number(event.target.value))} className={`${fieldClass} mt-1`} /></label>
                  <label className="text-sm font-medium text-[#254B37]">Time<input type="time" value={settings.followUpTime} onChange={(event) => updateSettings("followUpTime", event.target.value)} className={`${fieldClass} mt-1`} /></label>
                </div>
                <label className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-[#E6EEE8] px-3 py-2 text-sm font-medium text-[#254B37]">
                  <span>Enable final reminder</span>
                  <input type="checkbox" checked={settings.finalReminderEnabled} onChange={(event) => updateSettings("finalReminderEnabled", event.target.checked)} className="h-5 w-5 accent-[#08784F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#08784F]" />
                </label>
                {settings.finalReminderEnabled && (
                  <div className="grid grid-cols-2 gap-3">
                    <label className="text-sm font-medium text-[#254B37]">Final reminder day<input type="number" min={1} max={31} value={settings.finalReminderDay} onChange={(event) => updateSettings("finalReminderDay", Number(event.target.value))} className={`${fieldClass} mt-1`} /></label>
                    <label className="text-sm font-medium text-[#254B37]">Time<input type="time" value={settings.finalReminderTime} onChange={(event) => updateSettings("finalReminderTime", event.target.value)} className={`${fieldClass} mt-1`} /></label>
                  </div>
                )}
                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold text-[#254B37]">Recipients to include</legend>
                  <label className="flex min-h-10 items-center gap-2 text-sm text-[#52685B]"><input type="checkbox" checked={settings.includeCurrentMonth} onChange={(event) => updateSettings("includeCurrentMonth", event.target.checked)} className="h-4 w-4 accent-[#08784F]" /> Current month, when a monthly event exists</label>
                  <label className="flex min-h-10 items-center gap-2 text-sm text-[#52685B]"><input type="checkbox" checked={settings.includePreviousUnpaid} onChange={(event) => updateSettings("includePreviousUnpaid", event.target.checked)} className="h-4 w-4 accent-[#08784F]" /> Previous unpaid months</label>
                </fieldset>
                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold text-[#254B37]">Sending mode</legend>
                  <label className="flex min-h-10 items-center gap-2 text-sm text-[#52685B]"><input type="radio" name="mode" checked={settings.mode === "REVIEW"} onChange={() => updateSettings("mode", "REVIEW")} className="h-4 w-4 accent-[#08784F]" /> Review before sending</label>
                  <label className="flex min-h-10 items-center gap-2 text-sm text-[#52685B]"><input type="radio" name="mode" checked={settings.mode === "AUTOMATIC"} onChange={() => updateSettings("mode", "AUTOMATIC")} className="h-4 w-4 accent-[#08784F]" /> Fully automatic sending</label>
                </fieldset>
                <label className="block text-sm font-medium text-[#254B37]">Time zone<input value={settings.timeZone} onChange={(event) => updateSettings("timeZone", event.target.value)} className={`${fieldClass} mt-1`} placeholder="Africa/Kigali" /></label>
              </div>
            </article>

            <article className="min-w-0 rounded-xl border border-[#DCEAE0] bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-4">
                <h2 className="font-semibold text-[#163D2E]">Message template</h2>
                <p className="mt-1 text-sm text-[#61766A]">Private in-app message sent to each selected member.</p>
              </div>
              <div className="space-y-4">
                <label className="block text-sm font-medium text-[#254B37]">Message title<input value={settings.title} maxLength={120} onChange={(event) => updateSettings("title", event.target.value)} className={`${fieldClass} mt-1`} /></label>
                <label className="block text-sm font-medium text-[#254B37]">Message<textarea value={settings.message} maxLength={1000} rows={6} onChange={(event) => updateSettings("message", event.target.value)} className={`${fieldClass} mt-1 min-h-36 resize-y py-3 leading-6`} /></label>
                <p className="text-xs leading-5 text-[#61766A]">Supported placeholders: {"{{member_name}}"}, {"{{current_month}}"}, and {"{{unpaid_months}}"}.</p>
                <p className="text-right text-xs text-[#728277]">{settings.message.length}/1000 characters</p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <button type="button" onClick={() => void saveSettings()} disabled={busy} className={secondaryButton}><Save aria-hidden="true" className="h-4 w-4" />Save settings</button>
                  <span className="flex min-h-11 items-center gap-2 text-xs text-[#61766A]"><Smartphone aria-hidden="true" className="h-4 w-4 shrink-0" /> In-app inbox {data.firebase.configured ? `· Firebase push ready for ${data.firebase.registeredDevices} device(s)` : "· Firebase push not configured"}</span>
                </div>
              </div>
            </article>
          </section>

          <section className="rounded-xl border border-[#DCEAE0] bg-white p-4 shadow-sm sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="font-semibold text-[#163D2E]">Review and send reminders</h2>
                <p className="mt-1 text-sm text-[#61766A]">A contribution record for the monthly event means paid. Members are rechecked before sending.</p>
              </div>
              <label className="w-full text-sm font-medium text-[#254B37] sm:max-w-56">Reminder group
                <select value={stage} onChange={(event) => setStage(event.target.value)} className={`${fieldClass} mt-1`}>
                  <option value="MANUAL">All configured unpaid months</option>
                  <option value="NEW_MONTH">Current month</option>
                  <option value="FOLLOW_UP">Current and previous unpaid</option>
                  {settings.finalReminderEnabled && <option value="FINAL">Final reminder</option>}
                </select>
              </label>
            </div>
            {!data.snapshot.currentMonthEventExists && <p className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900"><CircleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />No monthly event exists for {data.snapshot.currentMonthLabel}. Create that event first to include current-month status.</p>}
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <button type="button" onClick={() => void createDrafts("preview")} disabled={busy} className={secondaryButton}><Users aria-hidden="true" className="h-4 w-4" />Preview reminders</button>
              <button type="button" onClick={() => void createDrafts("run_check")} disabled={busy} className={primaryButton}><Check aria-hidden="true" className="h-4 w-4" />Run contribution check</button>
              <button type="button" onClick={() => void sendSelected()} disabled={busy || selectedDrafts.length === 0} className={primaryButton}><Send aria-hidden="true" className="h-4 w-4" />Send {selectedDrafts.length} selected</button>
            </div>
            {busy && <p role="status" className="mt-3 flex items-center gap-2 text-sm text-[#61766A]"><LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />Processing contribution reminders…</p>}
            {drafts.length > 0 && (
              <div className="mt-5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-[#254B37]">{drafts.length} pending recipient draft{drafts.length === 1 ? "" : "s"}</h3>
                  <button type="button" onClick={() => {
                    const shouldSelect = drafts.some((draft) => draft.status === "PENDING" && !draft.selected)
                    setDrafts((current) => current.map((draft) => ({ ...draft, selected: draft.status === "PENDING" && shouldSelect })))
                  }} className="min-h-10 rounded-lg px-3 text-sm font-medium text-[#08784F] hover:bg-[#F0F8F2] focus-visible:outline-2 focus-visible:outline-[#08784F]">Select all / none</button>
                </div>
                {drafts.map((draft) => (
                  <article key={draft.id} className="rounded-xl border border-[#E0EAE2] p-3 sm:p-4">
                    <div className="flex items-start gap-3">
                      <input type="checkbox" aria-label={`Select ${draft.memberName}`} checked={draft.selected} onChange={(event) => updateDraft(draft.id, { selected: event.target.checked })} className="mt-1 h-5 w-5 shrink-0 accent-[#08784F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#08784F]" />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-[#254B37]">{draft.memberName}</p>
                        <p className="mt-1 text-xs text-[#61766A]">Unpaid months: {draft.months.join(", ")}</p>
                        <label className="mt-3 block text-xs font-semibold text-[#52685B]">Personalized message
                          <textarea value={draft.message} maxLength={1000} rows={3} onChange={(event) => updateDraft(draft.id, { message: event.target.value })} className={`${fieldClass} mt-1 resize-y py-2 leading-5`} />
                        </label>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-[#DCEAE0] bg-white p-4 shadow-sm sm:p-5">
            <div className="mb-4 flex items-center gap-2">
              <Clock3 aria-hidden="true" className="h-5 w-5 text-[#08784F]" />
              <div>
                <h2 className="font-semibold text-[#163D2E]">Recent notification history</h2>
                <p className="mt-1 text-sm text-[#61766A]">Recent status, delivery channel, unpaid months, and failures.</p>
              </div>
            </div>
            {data.history.length ? (
              <div className="space-y-2">
                {data.history.map((attempt) => (
                  <article key={attempt.id} className="flex flex-col gap-3 rounded-lg border border-[#EDF2EE] p-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[#254B37]">{attempt.memberName}</span>
                        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${statusClass(attempt.status)}`}>{attempt.status.toLowerCase()}</span>
                      </div>
                      <p className="mt-1 text-xs leading-5 text-[#61766A]">{attempt.months.join(", ")} · {attempt.channel || "In-app"}</p>
                      <p className="mt-1 break-words text-sm text-[#52685B]">{attempt.message}</p>
                      {attempt.error && <p className="mt-1 text-xs text-red-800">Error: {attempt.error}</p>}
                      <p className="mt-1 text-xs text-[#728277]">{attempt.sentAt ? `Sent ${new Date(attempt.sentAt).toLocaleString()}` : `Created ${attempt.createdAt ? new Date(attempt.createdAt).toLocaleString() : "recently"}`}</p>
                    </div>
                    {attempt.status === "FAILED" && (attempt.retryCount || 0) < 3 && <button type="button" onClick={() => void retry(attempt)} disabled={busy} className={`${secondaryButton} min-h-10 shrink-0 px-3`}><RefreshCw aria-hidden="true" className="h-4 w-4" />Retry</button>}
                    {attempt.status === "FAILED" && (attempt.retryCount || 0) >= 3 && <span className="shrink-0 text-xs font-medium text-red-800">Retry limit reached</span>}
                  </article>
                ))}
              </div>
            ) : (
              <p className="rounded-lg bg-[#F4F8F5] p-3 text-sm text-[#61766A]">No reminders have been recorded yet.</p>
            )}
          </section>
        </>
      )}
    </div>
  )
}
