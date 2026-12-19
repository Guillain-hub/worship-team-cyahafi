"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { Save, Send, Smartphone, Users } from "lucide-react"
import { useAuth } from "@/components/auth-provider"

type Settings = {
  attendanceThreshold: number
  attendanceTitle: string
  attendanceMessage: string
  activityEnabled: boolean
  activityTitle: string
  activityMessage: string
  contributionEventEnabled: boolean
  contributionEventTitle: string
  contributionEventMessage: string
  contributionRecordedEnabled: boolean
  contributionRecordedTitle: string
  contributionRecordedMessage: string
}
type Candidate = { id: string; fullName: string; percentage: number; attended: number; sessions: number }
type Member = { id: string; fullName: string }
type Event = { id: string; name: string; contributedMemberIds: string[] }
type PageData = {
  settings: Settings
  attendanceCandidates: Candidate[]
  members: Member[]
  activeMembers: number
  contributionEvents: Event[]
  firebase: { browserConfigured: boolean; serverConfigured: boolean; registeredDevices: number }
}

const inputClass = "min-h-11 w-full rounded-lg border border-[#D7E4D9] bg-white px-3 text-sm text-[#163D2E] outline-none transition focus-visible:border-[#08784F] focus-visible:ring-2 focus-visible:ring-[#08784F]/20"
const DEFAULTS: Settings = {
  attendanceThreshold: 50,
  attendanceTitle: "Attendance reminder",
  attendanceMessage: "Hi {{name}}, your attendance is {{percentage}}%. We missed you at recent activities.",
  activityEnabled: true,
  activityTitle: "New activity",
  activityMessage: "{{activity}} is scheduled for {{date}}{{time}}.",
  contributionEventEnabled: true,
  contributionEventTitle: "New contribution event",
  contributionEventMessage: "{{event}} is now open for contributions.",
  contributionRecordedEnabled: true,
  contributionRecordedTitle: "Contribution recorded",
  contributionRecordedMessage: "Your contribution for {{event}} has been recorded. Thank you.",
}

export default function NotificationManagementPage() {
  const { user } = useAuth()
  const [data, setData] = useState<PageData | null>(null)
  const [settings, setSettings] = useState<Settings>(DEFAULTS)
  const [threshold, setThreshold] = useState("50")
  const [comparison, setComparison] = useState<"below" | "above" | "equal">("below")
  const [selected, setSelected] = useState<string[]>([])
  const [selectedEvent, setSelectedEvent] = useState("")
  const [sendType, setSendType] = useState<"attendance" | "contribution_reminder">("attendance")
  const [title, setTitle] = useState(DEFAULTS.attendanceTitle)
  const [message, setMessage] = useState(DEFAULTS.attendanceMessage)
  const [busy, setBusy] = useState(false)
  const [loadingCandidates, setLoadingCandidates] = useState(false)
  const [candidateListLoaded, setCandidateListLoaded] = useState(false)
  const [status, setStatus] = useState("")
  const [error, setError] = useState("")
  const candidatesRequest = useRef<AbortController | null>(null)
  const isThresholdValid = threshold !== "" &&
    Number.isInteger(Number(threshold)) &&
    Number(threshold) >= 0 &&
    Number(threshold) <= 100

  const load = useCallback(async () => {
    const response = await fetch("/api/admin/notification-management", { cache: "no-store" })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || "Unable to load notification management.")
    setData(result)
    setSelected([])
    setSettings(result.settings)
    setThreshold(String(result.settings.attendanceThreshold))
  }, [])

  useEffect(() => {
    if (user) {
      void load().catch((loadError) => setError(loadError instanceof Error ? loadError.message : "Unable to load settings."))
    }
  }, [load, user])

  const loadCandidates = async () => {
    const parsedThreshold = Number(threshold)
    if (!Number.isInteger(parsedThreshold) || parsedThreshold < 0 || parsedThreshold > 100) {
      setError("Enter an attendance percentage from 0 to 100.")
      return
    }
    candidatesRequest.current?.abort()
    const controller = new AbortController()
    candidatesRequest.current = controller
    setLoadingCandidates(true)
    setError("")
    setStatus("")
    setSelected([])
    setCandidateListLoaded(false)
    setSendType("attendance")
    setTitle(settings.attendanceTitle)
    setMessage(settings.attendanceMessage)
    setData((current) => current ? { ...current, attendanceCandidates: [] } : current)
    try {
      const response = await fetch(`/api/admin/notification-management?threshold=${parsedThreshold}&comparison=${comparison}`, {
        cache: "no-store",
        signal: controller.signal,
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Unable to load matching members.")
      setData((current) => current ? { ...current, attendanceCandidates: result.attendanceCandidates } : current)
      setSelected(result.attendanceCandidates.map((candidate: Candidate) => candidate.id))
      setCandidateListLoaded(true)
    } catch (loadError) {
      if (!controller.signal.aborted) {
        setError(loadError instanceof Error ? loadError.message : "Unable to load matching members.")
      }
    } finally {
      if (candidatesRequest.current === controller) {
        candidatesRequest.current = null
        setLoadingCandidates(false)
      }
    }
  }

  const selectedEventRecord = data?.contributionEvents.find((event) => event.id === selectedEvent)
  const attendanceSelectedCount = sendType === "attendance" ? selected.length : 0
  const eligibleMembers = useMemo(() => {
    if (sendType === "attendance") return data?.attendanceCandidates || []
    const contributedIds = new Set(selectedEventRecord?.contributedMemberIds || [])
    return (data?.members || []).filter((member) => !contributedIds.has(member.id))
  }, [data, sendType, selectedEventRecord])

  const saveSettings = async () => {
    setBusy(true)
    setError("")
    setStatus("")
    try {
      const response = await fetch("/api/admin/notification-management", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Unable to save settings.")
      setSettings(result.settings)
      setThreshold(String(result.settings.attendanceThreshold))
      setStatus("Automation settings saved.")
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to save settings.")
    } finally {
      setBusy(false)
    }
  }

  const sendSelected = async () => {
    setBusy(true)
    setError("")
    setStatus("")
    try {
      const response = await fetch("/api/admin/notification-management", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: sendType,
          title,
          message,
          memberIds: selected,
          eventId: selectedEvent,
          threshold: Number(threshold),
          comparison,
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Unable to send notifications.")
      setSelected([])
      setStatus(`${result.created} in-app notification${result.created === 1 ? "" : "s"} sent. Phone push: ${result.push}.`)
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "Unable to send notifications.")
    } finally {
      setBusy(false)
    }
  }

  const updateTemplate = (field: keyof Settings, value: string | number | boolean) => {
    setSettings((current) => ({ ...current, [field]: value }))
  }

  if (!user) return null

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 px-3 pb-8 pt-3 text-[#173B2E] sm:space-y-5 sm:px-5 sm:pt-5">
      <header className="rounded-xl border border-[#DCEAE0] bg-white px-4 py-3 shadow-sm sm:rounded-2xl sm:px-5 sm:py-4">
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#E8F4EC] text-[#08784F]">
            <Users aria-hidden="true" className="size-5" />
          </span>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-[#173B2E] sm:text-xl">Attendance follow-up</h1>
            <p className="mt-0.5 text-sm leading-5 text-[#61766A]">Choose a comparison and percentage, then click Load members. Excused sessions are excluded.</p>
          </div>
        </div>
      </header>
      <nav aria-label="Follow-up type" className="grid grid-cols-2 gap-2 rounded-xl border border-[#DCEAE0] bg-white p-1.5 shadow-sm">
        <Link href="/dashboard/notification-management" aria-current="page" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#E8F4EC] px-3 text-center text-sm font-semibold text-[#176341] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#08784F]">
          Attendance follow-up
        </Link>
        <Link href="/dashboard/contribution-notifications" className="inline-flex min-h-11 items-center justify-center rounded-lg px-3 text-center text-sm font-semibold text-[#61766A] transition hover:bg-[#F3F8F4] hover:text-[#176341] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#08784F]">
          Contribution follow-up
        </Link>
      </nav>

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {status && <p role="status" className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">{status}</p>}
      {!data ? <p className="rounded-xl bg-white p-5 text-sm">Loading notification settings…</p> : (
        <>
          <section className="overflow-hidden rounded-xl border border-[#DCEAE0] bg-white shadow-sm sm:rounded-2xl">
            <div className="grid gap-0 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
              <div className="min-w-0 space-y-4 p-4 sm:p-5">
                <div>
                  <h2 className="text-sm font-bold text-[#173B2E]">Find matching members</h2>
                  <p className="mt-1 text-sm text-[#61766A]">Set an attendance rate to find the members to follow up with.</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label htmlFor="attendance-comparison" className="space-y-1.5 text-sm font-semibold text-[#314B3D]">
                    <span className="block">Attendance rate is</span>
                    <select id="attendance-comparison" value={comparison} onChange={(event) => {
                      candidatesRequest.current?.abort()
                      setLoadingCandidates(false)
                      setCandidateListLoaded(false)
                      setComparison(event.target.value as "below" | "above" | "equal")
                      setData((current) => current ? { ...current, attendanceCandidates: [] } : current)
                      setSelected([])
                    }} className={inputClass}>
                      <option value="below">Below</option>
                      <option value="above">Above</option>
                      <option value="equal">Equal to</option>
                    </select>
                  </label>
                  <label htmlFor="attendance-threshold" className="space-y-1.5 text-sm font-semibold text-[#314B3D]">
                    <span className="block">Percentage (%)</span>
                    <input id="attendance-threshold" type="number" inputMode="numeric" min={0} max={100} value={threshold} aria-invalid={!isThresholdValid} onChange={(event) => {
                      const value = event.target.value
                      const parsedValue = Number(value)
                      candidatesRequest.current?.abort()
                      setLoadingCandidates(false)
                      setCandidateListLoaded(false)
                      setThreshold(value)
                      if (Number.isInteger(parsedValue) && parsedValue >= 0 && parsedValue <= 100) {
                        updateTemplate("attendanceThreshold", parsedValue)
                      }
                      setData((current) => current ? { ...current, attendanceCandidates: [] } : current)
                      setSelected([])
                      if (sendType !== "attendance") {
                        setSendType("attendance")
                        setTitle(settings.attendanceTitle)
                        setMessage(settings.attendanceMessage)
                      }
                    }} className={inputClass} />
                  </label>
                </div>
                {!isThresholdValid && <p className="text-sm text-[#A12E2E]" role="alert">Enter a whole percentage from 0 to 100.</p>}
                <button type="button" disabled={busy || loadingCandidates || !isThresholdValid} onClick={() => void loadCandidates()} className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[#08784F] px-4 text-sm font-semibold text-white transition hover:bg-[#066440] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#08784F] disabled:cursor-not-allowed disabled:opacity-55 sm:w-auto">
                  {loadingCandidates ? "Loading members…" : "Load members"}
                </button>

                <div className="rounded-lg border border-[#DCEAE0] bg-[#F6FAF7] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#173B2E]" aria-live="polite">
                      {attendanceSelectedCount} of {data.attendanceCandidates.length} matching members selected
                    </p>
                    {candidateListLoaded && data.attendanceCandidates.length > 0 && (
                      <span className="rounded-full bg-[#E5F2E9] px-2.5 py-1 text-xs font-semibold text-[#176341]">
                        {data.attendanceCandidates.length} found
                      </span>
                    )}
                  </div>
                  <div className="mt-2 max-h-56 space-y-0.5 overflow-y-auto overscroll-contain" aria-busy={loadingCandidates}>
                    {loadingCandidates ? (
                      <p className="py-2 text-sm text-[#61766A]" role="status">Loading members for this attendance rate…</p>
                    ) : candidateListLoaded && data.attendanceCandidates.length ? data.attendanceCandidates.map((candidate) => (
                      <label key={candidate.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 text-sm hover:bg-white focus-within:ring-2 focus-within:ring-[#08784F]/30">
                        <input type="checkbox" checked={selected.includes(candidate.id)} onChange={(event) => {
                          if (sendType !== "attendance") {
                            setSendType("attendance")
                            setTitle(settings.attendanceTitle)
                            setMessage(settings.attendanceMessage)
                          }
                          setSelected((current) => event.target.checked ? [...current, candidate.id] : current.filter((id) => id !== candidate.id))
                        }} className="size-4 accent-[#08784F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#08784F]" />
                        <span className="min-w-0 flex-1 truncate font-medium text-[#263F32]">{candidate.fullName}</span>
                        <span className="shrink-0 text-xs tabular-nums text-[#61766A]">{candidate.percentage}% · {candidate.attended}/{candidate.sessions}</span>
                      </label>
                    )) : candidateListLoaded ? (
                      <p className="py-2 text-sm text-[#61766A]">No active members match this attendance rate.</p>
                    ) : (
                      <p className="py-2 text-sm text-[#61766A]">Click <span className="font-semibold text-[#176341]">Load members</span> to see matching members.</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="min-w-0 space-y-4 border-t border-[#E5EEE7] p-4 sm:p-5 lg:border-l lg:border-t-0">
                <div>
                  <h2 className="text-sm font-bold text-[#173B2E]">Follow-up message</h2>
                  <p className="mt-1 text-sm text-[#61766A]">Personalize the message sent to each selected member.</p>
                </div>
                <label htmlFor="attendance-message-title" className="block space-y-1.5 text-sm font-semibold text-[#314B3D]">
                  <span className="block">Message title</span>
                  <input id="attendance-message-title" maxLength={120} value={settings.attendanceTitle} onChange={(event) => { updateTemplate("attendanceTitle", event.target.value); setTitle(event.target.value) }} className={inputClass} />
                </label>
                <label htmlFor="attendance-message" className="block space-y-1.5 text-sm font-semibold text-[#314B3D]">
                  <span className="block">Message</span>
                  <textarea id="attendance-message" aria-describedby="attendance-message-help" maxLength={1000} value={settings.attendanceMessage} onChange={(event) => { updateTemplate("attendanceMessage", event.target.value); setMessage(event.target.value) }} className={`${inputClass} min-h-28 resize-y py-3 leading-6`} />
                </label>
                <p id="attendance-message-help" className="text-xs leading-5 text-[#61766A]">
                  Supported placeholders: <code className="rounded bg-[#F0F5F1] px-1 py-0.5 text-[#176341]">{"{{name}}"}</code> for the member name and <code className="rounded bg-[#F0F5F1] px-1 py-0.5 text-[#176341]">{"{{percentage}}"}</code> for their attendance rate.
                </p>
                <div className="grid gap-2 pt-1 sm:grid-cols-2">
                  <button type="button" onClick={() => { setSendType("attendance"); setTitle(settings.attendanceTitle); setMessage(settings.attendanceMessage); }} className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-[#9ABBA5] bg-white px-4 text-sm font-semibold text-[#176341] transition hover:bg-[#F3F8F4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#08784F]">
                    Use attendance follow-up
                  </button>
                  <button type="button" disabled={busy || loadingCandidates || !selected.length || sendType !== "attendance"} onClick={() => void sendSelected()} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#08784F] px-4 text-sm font-semibold text-white transition hover:bg-[#066440] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#08784F] disabled:cursor-not-allowed disabled:opacity-55">
                    <Send aria-hidden="true" className="size-4" />Send to {selected.length} selected
                  </button>
                </div>
              </div>
            </div>
          </section>

          <section className="space-y-4 rounded-2xl border border-[#DDE9E0] bg-white p-4 shadow-sm sm:p-5">
            <div>
              <h2 className="text-base font-extrabold">Automatic notifications</h2>
              <p className="mt-1 text-sm text-[#63796C]">Activity and new contribution-event notices go to active members. Contribution-recorded notices are sent privately to the member whose contribution was added.</p>
            </div>
            {([
              ["activityEnabled", "activityTitle", "activityMessage", "New activity created", "{{activity}}, {{date}}, {{time}}"],
              ["contributionEventEnabled", "contributionEventTitle", "contributionEventMessage", "Contribution event created", "{{event}}"],
              ["contributionRecordedEnabled", "contributionRecordedTitle", "contributionRecordedMessage", "Contribution recorded", "{{event}}"],
            ] as const).map(([enabledField, titleField, messageField, label, variables]) => (
              <div key={enabledField} className="space-y-2 rounded-xl border border-[#E4ECE5] p-3">
                <label className="flex items-center gap-2 text-sm font-bold">
                  <input type="checkbox" checked={settings[enabledField]} onChange={(event) => updateTemplate(enabledField, event.target.checked)} />
                  {label}
                </label>
                {enabledField === "contributionRecordedEnabled" && (
                  <p className="text-xs leading-5 text-[#63796C]">The member whose payment is recorded receives this message in their Contributions notifications.</p>
                )}
                <div className="grid gap-2 sm:grid-cols-2">
                  <input aria-label={`${label} title`} value={settings[titleField]} onChange={(event) => updateTemplate(titleField, event.target.value)} className={inputClass} />
                  <textarea aria-label={`${label} message`} value={settings[messageField]} onChange={(event) => updateTemplate(messageField, event.target.value)} className={`${inputClass} min-h-20 py-2`} />
                </div>
                <p className="text-xs text-[#63796C]">Template fields: {variables}</p>
              </div>
            ))}
            <button type="button" disabled={busy} onClick={() => void saveSettings()} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#08784F] px-4 text-sm font-bold text-white disabled:opacity-50"><Save aria-hidden="true" className="size-4" />Save automation settings</button>
          </section>

          <section className="space-y-4 rounded-2xl border border-[#DDE9E0] bg-white p-4 shadow-sm sm:p-5">
            <div>
              <h2 className="text-base font-extrabold">Send a contribution reminder</h2>
              <p className="mt-1 text-sm text-[#63796C]">Choose an event, select members who have not contributed, and send a message.</p>
            </div>
            <select value={selectedEvent} onChange={(event) => { setSendType("contribution_reminder"); setSelectedEvent(event.target.value); setSelected([]); setTitle("Contribution reminder"); setMessage("Hi {{name}}, please remember your contribution for {{event}}."); }} className={inputClass}>
              <option value="">Choose contribution event</option>
              {data.contributionEvents.map((event) => <option key={event.id} value={event.id}>{event.name}</option>)}
            </select>
            {selectedEventRecord && (
              <div className="max-h-52 space-y-1 overflow-auto rounded-lg border border-[#E4ECE5] p-2">
                {eligibleMembers.length ? eligibleMembers.map((member) => (
                  <label key={member.id} className="flex min-h-10 items-center gap-2 px-2 text-sm">
                    <input type="checkbox" checked={selected.includes(member.id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, member.id] : current.filter((id) => id !== member.id))} />
                    {member.fullName}
                  </label>
                )) : <p className="p-3 text-sm text-[#63796C]">All active members have contributed to this event.</p>}
              </div>
            )}
            <div className="grid gap-2 sm:grid-cols-2">
              <input aria-label="Reminder title" maxLength={120} value={sendType === "contribution_reminder" ? title : "Contribution reminder"} onChange={(event) => { setSendType("contribution_reminder"); setTitle(event.target.value) }} className={inputClass} />
              <textarea aria-label="Reminder message" maxLength={1000} value={sendType === "contribution_reminder" ? message : "Hi {{name}}, please remember your contribution for {{event}}."} onChange={(event) => { setSendType("contribution_reminder"); setMessage(event.target.value) }} className={`${inputClass} min-h-20 py-2`} />
            </div>
            <button type="button" disabled={busy || !selectedEvent || !selected.length || sendType !== "contribution_reminder"} onClick={() => void sendSelected()} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#08784F] px-4 text-sm font-bold text-white disabled:opacity-50"><Send aria-hidden="true" className="size-4" />Send reminder to {selected.length}</button>
          </section>

          <section className="rounded-2xl border border-[#DDE9E0] bg-white p-4 text-sm shadow-sm sm:p-5">
            <h2 className="flex items-center gap-2 font-extrabold"><Smartphone aria-hidden="true" className="size-4" />Firebase phone delivery</h2>
            <div className="mt-2 space-y-1 text-[#63796C]">
              <p>Browser setup: {data.firebase.browserConfigured ? "configured" : "awaiting Firebase public config and VAPID key"}.</p>
              <p>Server credentials: {data.firebase.serverConfigured ? "configured" : "awaiting Firebase service account credentials"}.</p>
              <p>{data.firebase.registeredDevices} device token(s) registered.</p>
            </div>
            <p className="mt-2 text-xs text-[#63796C]">Notifications are stored in the app inbox regardless of phone-push setup. Members must enable browser notifications on each device.</p>
          </section>
        </>
      )}
    </div>
  )
}
