"use client"

import { useEffect, useState } from "react"
import { useParams } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { CalendarDays, ChevronLeft, Clock, MapPin, Save, Search, Users, Check, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { useAuth } from "@/components/auth-provider"
import { useToast } from "@/hooks/use-toast"
import { ConfirmActionDialog } from "@/components/ui/confirm-action-dialog"
import { DashboardSkeleton } from "@/components/ui/dashboard-skeleton"

// Updated type to include Excused
type AttendanceStatus = "Present" | "Absent" | "Excused"

// 🔐 ATTENDANCE LOCK — EXPIRATION ONLY
function computeAttendanceLock(activity: any) {
  const now = new Date()

  if (!activity?.date) {
    return { locked: true, reason: 'Activity date is missing' }
  }

  // Support both YYYY-MM-DD and full ISO datetime from the API.
  // If server sends an ISO string (e.g. 2026-01-30T00:00:00.000Z) we parse it
  // then use the local year/month/day to compute the lock time.
  let year: number, month: number, day: number
  const dateOnlyMatch = /^\d{4}-\d{2}-\d{2}$/.test(activity.date)
  if (dateOnlyMatch) {
    [year, month, day] = activity.date.split('-').map(Number)
  } else {
    const parsed = new Date(activity.date)
    if (isNaN(parsed.getTime())) {
      return { locked: true, reason: 'Activity date is invalid' }
    }
    year = parsed.getFullYear()
    month = parsed.getMonth() + 1
    day = parsed.getDate()
  }

  // Lock at midnight AFTER activity day (local timezone)
  const lockAt = new Date(year, month - 1, day + 1, 0, 0, 0)

  console.log("Now:", now.toString())
  console.log("Lock At:", lockAt.toString())

  // 🔒 ONLY expiration check
  if (now >= lockAt) {
    return {
      locked: true,
      reason: 'Attendance is locked. Activity date has expired.'
    }
  }

  return { locked: false, reason: null }
}

export default function AttendancePage() {
  const { activityId } = useParams<{ activityId: string }>()
  const { user } = useAuth()
  const { toast } = useToast()

  const [activity, setActivity] = useState<any>(null)
  const [members, setMembers] = useState<any[]>([])
  const [attendance, setAttendance] = useState<Record<string, AttendanceStatus>>({})
  const [savedAttendance, setSavedAttendance] = useState<Record<string, AttendanceStatus>>({})
  const [hasSavedAttendance, setHasSavedAttendance] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [loading, setLoading] = useState(false)
  const [attendanceLocked, setAttendanceLocked] = useState(false)
  const [lockMessage, setLockMessage] = useState<string | null>(null)
  const [filterStatus, setFilterStatus] = useState<'All' | 'Present' | 'Absent' | 'Excused'>('All')
  const [assignedLeaderId, setAssignedLeaderId] = useState<string | null>(null)
  const [accessAllowed, setAccessAllowed] = useState<boolean>(true)
  const [memberSearch, setMemberSearch] = useState("")
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [initialLoading, setInitialLoading] = useState(true)

  // 🔹 LOAD DATA (Correctly handling the new Role object from API)
  useEffect(() => {
    if (!activityId) return

    async function load() {
      try {
        const [aRes, mRes, attRes] = await Promise.all([
          fetch(`/api/activities/${activityId}`),
          fetch(`/api/members`),
          fetch(`/api/activities/${activityId}/attendance`),
        ])

        const aJson = await aRes.json()
        const mJson = await mRes.json()
        const attJson = await attRes.json()

        // Keep activity date as-is from server (will handle UTC in lock function)
        // Don't normalize - it causes timezone shifts

        setActivity(aJson.activity)
        setMembers(mJson.members || [])
        setAssignedLeaderId(aJson.activity?.attendanceById || aJson.activity?.attendanceBy)

        const map: Record<string, AttendanceStatus> = {}
        const savedFlag = attJson && typeof attJson.saved === 'boolean' ? attJson.saved : (Array.isArray(attJson.attendance) && attJson.attendance.length > 0)

        if (savedFlag) {
          for (const r of attJson.attendance) {
            const raw = (r.status || '').toLowerCase()
            let normalized: AttendanceStatus = 'Absent'
            if (raw.startsWith('p')) normalized = 'Present'
            else if (raw.startsWith('e')) normalized = 'Excused'
            map[r.memberId] = normalized
          }
          setHasSavedAttendance(true)
          setSavedAttendance(attendance)
          setIsEditing(false)
        } else {
          // Default everyone to Absent for first time
          for (const m of mJson.members || []) {
            map[m.id] = "Absent"
          }
          setHasSavedAttendance(false)
        }
        setAttendance(map)
        setSavedAttendance(map)

        // 🔐 Apply attendance lock logic on page load (expiration-only)
        if (!savedFlag) {
          const { locked, reason } = computeAttendanceLock(aJson.activity)
          setAttendanceLocked(locked)
          setLockMessage(reason)
          setIsEditing(!locked)
        }
      } catch (e) {
        console.error("Failed to load attendance page", e)
      } finally {
        setInitialLoading(false)
      }
    }
    load()
  }, [activityId, user])

  // 🔹 DEDICATED ACCESS CONTROL EFFECT
  // This runs separately to ensure assignedLeaderId is available before checking access
  useEffect(() => {
    if (!user || !assignedLeaderId) {
      setAccessAllowed(false)
      return
    }

    const role = typeof user.role === 'object' && user.role ? user.role.name : user.role

    if (role === 'Admin') {
      setAccessAllowed(true)
      return
    }

    if (role === 'Leader') {
      // If `assignedLeaderId` is actually an ID, compare to user.id.
      // If it's a name (fallback from older data), compare to user.fullName.
      const assigned = String(assignedLeaderId)
      const isIdLike = /^[0-9a-fA-F-]{8,}$/.test(assigned)
      if (isIdLike) {
        setAccessAllowed(String(user.id) === assigned)
      } else {
        setAccessAllowed(String(user.fullName) === assigned)
      }
      return
    }

    setAccessAllowed(false)
  }, [user, assignedLeaderId])

  // 🔹 STATUS CHANGE
  const setStatus = (memberId: string, status: AttendanceStatus) => {
    if (!isEditing) return
    setAttendance((prev) => ({ ...prev, [memberId]: status }))
  }

  // 🔹 SAVE OR UPDATE
  const saveAttendance = async () => {
    if (!activityId) return
    
    // Safety check for user role object vs string
    const userRole: any = typeof user?.role === 'object' && user?.role ? user.role.name : user?.role
    if (!user || !["Admin", "Leader"].includes(userRole)) {
      toast({ title: "Not allowed", description: "You don't have permission to save attendance.", variant: "destructive" })
      return
    }
    if (!accessAllowed) {
      toast({ title: "Not allowed", description: "You are not allowed to save attendance for this activity.", variant: "destructive" })
      return
    }

    // 🔐 Enforce lock check before saving (MANDATORY - never trust client state)
    const { locked, reason } = computeAttendanceLock(activity)
    if (locked) {
      toast({ title: "Attendance is locked", description: reason || "Attendance can no longer be changed.", variant: "destructive" })
      return
    }

    const attendees = Object.entries(attendance).map(([memberId, status]) => ({
      memberId,
      status: status,
    }))

    setLoading(true)
    try {
      const res = await fetch(`/api/activities/${activityId}/attendance`, {
        method: hasSavedAttendance ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attendees }),
      })

      const json = await res.json()
      if (!res.ok) {
        toast({ title: "Unable to save attendance", description: json.error || "Please try again.", variant: "destructive" })
        return
      }

      setHasSavedAttendance(true)
      setIsEditing(false)
      window.dispatchEvent(new Event("attendance:changed"))
      toast({
        title: hasSavedAttendance ? "Attendance updated successfully" : "Attendance saved successfully",
        description: "Attendance records have been saved.",
        variant: "success",
        duration: 3500,
      })
    } catch (e) {
      toast({ title: "Unable to save attendance", description: "A network error occurred.", variant: "destructive" })
    } finally {
      setLoading(false)
    }
  }

  const visibleMembers = members.filter((member) => {
    const matchesStatus = filterStatus === "All" || attendance[member.id] === filterStatus
    const query = memberSearch.trim().toLocaleLowerCase()
    const matchesSearch =
      !query ||
      String(member.fullName || "").toLocaleLowerCase().includes(query) ||
      String(member.phone || "").toLocaleLowerCase().includes(query)
    return matchesStatus && matchesSearch
  })
  const attendanceCounts = members.reduce(
    (counts, member) => {
      const status = attendance[member.id] || "Absent"
      counts[status] += 1
      return counts
    },
    { Present: 0, Absent: 0, Excused: 0 } as Record<AttendanceStatus, number>,
  )
  const changedCount = members.filter(
    (member) => attendance[member.id] !== savedAttendance[member.id],
  ).length
  const userRole = typeof user?.role === "object" ? user.role?.name : user?.role
  const canManageAttendance =
    accessAllowed &&
    ["Admin", "Leader"].includes(userRole || "") &&
    !attendanceLocked

  const toggleEditMode = () => {
    if (isEditing) {
      if (hasSavedAttendance && changedCount > 0) {
        setConfirmDiscard(true)
        return
      }
      setAttendance(savedAttendance)
      setIsEditing(false)
      return
    }
    setIsEditing(true)
  }

  const markAllPresent = () => {
    if (isEditing) {
      setAttendance(Object.fromEntries(members.map((member) => [member.id, "Present"])) as Record<string, AttendanceStatus>)
    }
  }

  if (initialLoading) {
    return (
      <div className="py-4">
        <DashboardSkeleton message="Loading attendance" cards={4} rows={4} />
      </div>
    )
  }

  return (
    <div className="mx-auto min-h-[calc(100vh-7rem)] max-w-5xl pb-[calc(11rem+env(safe-area-inset-bottom))] text-[#0F2A1E]">
      <header className="relative isolate -mx-3 mb-3 overflow-hidden rounded-b-[30px] bg-gradient-to-br from-[#064B35] via-[#08734B] to-[#0A4E38] px-5 pb-5 pt-[calc(1rem+env(safe-area-inset-top))] text-white shadow-[0_12px_28px_rgba(5,84,59,.16)] sm:-mx-4 sm:mb-5 sm:px-7">
        <img src="/uploads/pinter.jpg" alt="" aria-hidden="true" className="absolute inset-0 -z-20 size-full object-cover object-center" />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-[#042B20]/90 via-[#064B35]/75 to-[#064B35]/45" />
        <div className="relative z-10 flex items-center gap-3">
          <Button variant="ghost" size="icon" asChild className="size-11 shrink-0 rounded-full border border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white">
            <Link href="/dashboard/activities" aria-label="Back to activities">
              <ChevronLeft aria-hidden="true" className="size-5" />
            </Link>
          </Button>
          <h1 className="min-w-0 flex-1 truncate text-2xl font-extrabold tracking-tight">Attendance</h1>
          {canManageAttendance && (
            <Button type="button" aria-pressed={isEditing} onClick={toggleEditMode} className={`min-h-11 rounded-full border-[1.5px] px-4 text-sm font-bold shadow-sm ${isEditing ? "border-[#17694A] bg-[#17694A] text-white hover:bg-[#12583E]" : "border-[#1F7A52] bg-white text-[#17694A] hover:bg-[#E1F0E6]"}`}>
              {isEditing ? "Cancel" : "Edit"}
            </Button>
          )}
        </div>
      </header>

      <div className="space-y-3 px-1 sm:px-0">
        <section aria-label="Activity details" className="rounded-[20px] bg-white px-4 py-3.5 shadow-[0_2px_10px_rgba(15,42,30,.04)]">
          <b className="block text-lg font-extrabold text-[#0F2A1E]">{activity?.name || "Loading activity…"}</b>
          <span className="mt-1 block text-[13px] text-[#5F6F66]">
            {activity?.date ? new Date(activity.date).toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : ""}
            {isEditing ? " · Editing" : attendanceLocked ? " · Closed" : hasSavedAttendance ? " · Viewing" : " · Taking attendance"}
          </span>
          {(activity?.time || activity?.location || activity?.attendanceBy) && (
            <span className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#5F6F66]">
              {activity?.time && <span className="inline-flex items-center gap-1"><Clock aria-hidden="true" className="size-3.5" />{activity.time}</span>}
              {activity?.location && <span className="inline-flex items-center gap-1"><MapPin aria-hidden="true" className="size-3.5" />{activity.location}</span>}
              {activity?.attendanceBy && <span className="inline-flex items-center gap-1"><Users aria-hidden="true" className="size-3.5" />Leader: {activity.attendanceBy}</span>}
            </span>
          )}
        </section>
        <section aria-label="Attendance summary. Tap a tile to filter" className="grid grid-cols-4 gap-2">
          {([
            ["All", members.length, "text-[#5F6F66]"],
            ["Present", attendanceCounts.Present, "text-[#1B8A5A]"],
            ["Excused", attendanceCounts.Excused, "text-[#C77700]"],
            ["Absent", attendanceCounts.Absent, "text-[#C0392B]"],
          ] as const).map(([status, count, color]) => (
            <button key={status} type="button" onClick={() => setFilterStatus(filterStatus === status ? "All" : status as typeof filterStatus)} aria-pressed={filterStatus === status} className={`min-w-0 rounded-[16px] border-2 px-1.5 py-2 text-center shadow-[0_2px_10px_rgba(15,42,30,.04)] transition-colors ${filterStatus === status ? "border-[#17694A] bg-[#E1F0E6]" : "border-transparent bg-white"}`}>
              <span className={`block text-xl font-extrabold leading-tight ${color}`}>{count}</span>
              <span className={`mt-1 block truncate text-[10px] font-bold sm:text-[11px] ${color}`}>{status}</span>
            </button>
          ))}
        </section>

      {/* Access control message for non-assigned leaders */}
      {!accessAllowed && (
        <div role="alert" className="rounded-2xl border border-[#F2D4D0] bg-[#FFF4F2] p-4">
          <p className="text-sm font-bold text-[#9F443D]">You are not allowed to take attendance for this activity.</p>
          {activity?.attendanceBy ? (
            <p className="mt-1 text-xs text-[#805D58]">
              This activity is assigned to <strong>{activity.attendanceBy}</strong>. Only they or an admin can take attendance.
            </p>
          ) : (
            <p className="mt-1 text-xs text-[#805D58]">Only the assigned leader or an admin can take attendance.</p>
          )}
        </div>
      )}

      {/* Attendance locked message */}
      {accessAllowed && attendanceLocked && (
        <div role="status" className="rounded-2xl border border-[#F1E0B8] bg-[#FFF8E9] p-4">
          <p className="text-sm font-bold text-[#8A5B13]">{lockMessage}</p>
        </div>
      )}

      <label className="flex min-h-[50px] items-center gap-2.5 rounded-full bg-white px-4 text-[#5F6F66] shadow-[0_2px_10px_rgba(15,42,30,.04)] focus-within:outline focus-within:outline-2 focus-within:outline-[#1F7A52]">
        <Search aria-hidden="true" className="size-5 shrink-0" />
        <Input value={memberSearch} onChange={(event) => setMemberSearch(event.target.value)} type="search" placeholder="Search by name" aria-label="Search members" autoComplete="off" className="h-11 min-w-0 border-0 bg-transparent px-0 text-base text-[#0F2A1E] shadow-none placeholder:text-[#7A8B82] focus-visible:ring-0 dark:!bg-transparent" />
      </label>
      {canManageAttendance && isEditing && (
        <Button type="button" onClick={markAllPresent} className="min-h-12 w-full rounded-2xl border-[1.5px] border-dashed border-[#1F7A52] bg-[#E1F0E6] text-sm font-bold text-[#17694A] shadow-none hover:bg-[#D5EBDD]">
          <Check aria-hidden="true" className="size-4" />
          Mark everyone present
        </Button>
      )}

      <section aria-label="Member attendance list" className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-extrabold text-[#0F2A1E]">Members</h2>
          <span className="text-xs font-semibold text-[#5F6F66]">{visibleMembers.length} shown</span>
        </div>
        {visibleMembers.length === 0 ? (
          <div className="rounded-[20px] bg-white px-4 py-10 text-center text-sm text-[#5F6F66] shadow-[0_2px_10px_rgba(15,42,30,.04)]">
            <Users aria-hidden="true" className="mx-auto size-8 text-[#8AA698]" />
            <p className="mt-3 font-semibold">No members found</p>
          </div>
        ) : (
          <ul className="m-0 list-none rounded-[20px] bg-white px-3.5 shadow-[0_2px_10px_rgba(15,42,30,.04)]">
            {visibleMembers.map((member) => {
              const status = attendance[member.id] || "Absent"
              const initials = String(member.fullName || "?").trim().split(/\s+/).slice(0, 2).map((part: string) => part[0]?.toLocaleUpperCase()).join("")
              const options: { value: AttendanceStatus; icon: typeof Check; tone: string }[] = [
                { value: "Present", icon: Check, tone: "p" },
                { value: "Excused", icon: Clock, tone: "l" },
                { value: "Absent", icon: X, tone: "a" },
              ]
              return (
                <li key={member.id} className={`flex min-h-[76px] items-center gap-2.5 border-b border-[#E8EEE9] py-3 last:border-0 sm:gap-3`}>
                  <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-[#17694A] text-sm font-extrabold text-white">{initials || "?"}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-bold text-[#0F2A1E] sm:text-sm">{member.fullName}</p>
                    <p className="mt-0.5 truncate text-[11px] text-[#5F6F66]">{member.phone || "No phone"}{!hasSavedAttendance && status === "Absent" ? " · Not marked" : ""}</p>
                  </div>
                  <div className="flex shrink-0 gap-1.5" role="group" aria-label={`Attendance for ${member.fullName}`}>
                    {options.map(({ value, icon: Icon, tone }) => (
                      <button key={value} type="button" disabled={!isEditing || !canManageAttendance} aria-pressed={status === value} aria-label={`Mark ${member.fullName} ${value.toLowerCase()}`} title={value} onClick={() => setStatus(member.id, value)} className={`grid size-10 place-items-center rounded-[14px] border-[1.5px] transition-colors disabled:cursor-default ${tone === "p" ? "border-[#C9D3CC] text-[#1B8A5A]" : tone === "l" ? "border-[#C9D3CC] text-[#C77700]" : "border-[#C9D3CC] text-[#C0392B]"} ${status === value ? tone === "p" ? "border-transparent bg-[#1B8A5A] text-white" : tone === "l" ? "border-transparent bg-[#C77700] text-white" : "border-transparent bg-[#C0392B] text-white" : "bg-white"} ${!isEditing && status !== value ? "opacity-30" : ""} ${isEditing ? "hover:bg-[#E1F0E6]" : ""}`}>
                        <Icon aria-hidden="true" className="size-[18px]" />
                      </button>
                    ))}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
      
      {!isEditing && hasSavedAttendance && (
        <p className="py-2 text-center text-xs text-[#5F6F66]">Attendance is in view mode. Select Edit to make changes.</p>
      )}
        <ConfirmActionDialog
          open={confirmDiscard}
          onOpenChange={setConfirmDiscard}
          title="Discard attendance changes?"
          description="Your unsaved attendance changes will be discarded."
          confirmLabel="Discard changes"
          onConfirm={() => {
            setAttendance(savedAttendance)
            setIsEditing(false)
            setConfirmDiscard(false)
          }}
        />
      </div>
      {canManageAttendance && isEditing && (
        <div className="fixed inset-x-0 bottom-[calc(5.2rem+env(safe-area-inset-bottom))] z-40 mx-auto w-full max-w-[480px] px-4">
          <Button type="button" onClick={saveAttendance} disabled={loading || (hasSavedAttendance && changedCount === 0)} className="min-h-14 w-full rounded-[28px] bg-[#17694A] text-base font-extrabold text-white shadow-[0_8px_20px_rgba(23,105,74,.35)] hover:bg-[#12583E] disabled:bg-[#9DB5A8] disabled:shadow-none">
            <Save aria-hidden="true" className="mr-2 size-5" />
            {loading ? "Saving…" : hasSavedAttendance ? changedCount ? `Save changes (${changedCount})` : "No changes yet" : "Save attendance"}
          </Button>
        </div>
      )}
    </div>
  )
}