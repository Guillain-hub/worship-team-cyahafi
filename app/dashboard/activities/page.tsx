"use client"

import { useEffect, useState, useMemo } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  CalendarDays,
  CalendarPlus,
  ChevronRight,
  FileText,
  Home,
  Leaf,
  Loader2,
  LogOut,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  UserCheck,
  Calendar,
  Clock,
  X,
  UserRound,
  Info,
  Check,
  UsersRound,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { useAuth } from "@/components/auth-provider"
import { useToast } from "@/hooks/use-toast"
import { ConfirmActionDialog } from "@/components/ui/confirm-action-dialog"
import { DashboardSkeleton } from "@/components/ui/dashboard-skeleton"

type Activity = {
  id: string
  name: string
  date: Date
  time?: string
  location?: string
  attendanceBy?: string | null
  attendanceCount?: number
  missedCount?: number
  excusedCount?: number
  attendanceSaved?: boolean
}

export default function ActivitiesPage() {
  const { user, logout } = useAuth()
  const { toast } = useToast()
  const router = useRouter()

  const [activities, setActivities] = useState<Activity[]>([])
  const [members, setMembers] = useState<any[]>([])

  const [isLoading, setIsLoading] = useState(true)
  const [showHistory, setShowHistory] = useState(false)

  /* ============== HELPER FUNCTIONS FOR DATE HANDLING ============== */
  const parseLocalDate = (dateStr: any): Date => {
    if (!dateStr) return new Date()
    const date = new Date(dateStr)
    return new Date(date.getFullYear(), date.getMonth(), date.getDate())
  }

  const formatDateForInput = (date: Date) => {
    const year = date.getFullYear()
    const month = (date.getMonth() + 1).toString().padStart(2, '0')
    const day = date.getDate().toString().padStart(2, '0')
    return `${year}-${month}-${day}`
  }

  /* Check if activity is locked (cannot mark attendance) */
  const isActivityLocked = (activity: Activity): boolean => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const activityDate = new Date(activity.date)
    activityDate.setHours(0, 0, 0, 0)

    if (activityDate > today) return true      // Future: cannot mark yet
    if (activityDate < today) return true      // Past: history
    return false                               // Today: mark allowed
  }

  const [showCreateDialog, setShowCreateDialog] = useState(false)
  const [isCreating, setIsCreating] = useState(false)
  const [createError, setCreateError] = useState("")
  const [showAssignDialog, setShowAssignDialog] = useState(false)
  const [showEditDialog, setShowEditDialog] = useState(false)
  const [showMembersDialog, setShowMembersDialog] = useState(false)
  const [isAssigningLeader, setIsAssigningLeader] = useState(false)
  const [assignLeaderError, setAssignLeaderError] = useState("")

  const [selectedActivity, setSelectedActivity] = useState<Activity | null>(null)
  const [pendingDeleteActivity, setPendingDeleteActivity] = useState<Activity | null>(null)
  const [assignedLeader, setAssignedLeader] = useState<string>("")
  const [selectedMembersStatus, setSelectedMembersStatus] = useState<'present' | 'excused' | 'missed' | null>(null)
  const [selectedMembersList, setSelectedMembersList] = useState<string[]>([])

  const [createForm, setCreateForm] = useState({
    name: "",
    date: "",
    time: "",
    location: "",
  })

  const [editForm, setEditForm] = useState({
    name: "",
    date: "",
    time: "",
    location: "",
  })

  /* ---------------- LOAD DATA ---------------- */
  const loadData = async (showLoading = true) => {
    if (showLoading) setIsLoading(true)
    try {
      const [aRes, mRes] = await Promise.all([
        fetch("/api/activities", { cache: "no-store" }),
        fetch("/api/members", { cache: "no-store" }),
      ])

      console.log('Activities response:', { status: aRes.status, ok: aRes.ok, statusText: aRes.statusText })
      console.log('Members response:', { status: mRes.status, ok: mRes.ok, statusText: mRes.statusText })

      if (!aRes.ok) {
        let errData: any = {}
        try {
          errData = await aRes.clone().json()
        } catch (e) {
          const text = await aRes.text()
          console.error('Activities API raw response:', text)
          errData = { rawBody: text }
        }
        console.error('Activities API error:', errData)
        throw new Error(`Activities API error: ${aRes.status} ${aRes.statusText}`)
      }

      if (!mRes.ok) {
        let errData: any = {}
        try {
          errData = await mRes.clone().json()
        } catch (e) {
          const text = await mRes.text()
          console.error('Members API raw response:', text)
          errData = { rawBody: text }
        }
        console.error('Members API error:', errData)
        throw new Error(`Members API error: ${mRes.status} ${mRes.statusText}`)
      }

      const aJson = await aRes.json()
      const mJson = await mRes.json()

      console.log('Parsed activities:', aJson)
      console.log('Parsed members:', mJson)

      const parsedActivities = (aJson.activities || []).map((a: any) => ({
        ...a,
        date: parseLocalDate(a.date),
        attendanceCount: Number(a.attendanceCount) || 0,
        attendanceBy: a.attendanceBy || null,
        missedCount: Math.max(0, (mJson.members || []).length - (Number(a.attendanceCount) || 0) - (Number(a.excusedCount) || 0)),
        excusedCount: Number(a.excusedCount) || 0,
        attendanceSaved: Boolean(a.attendanceSaved),
      }))

      setActivities(parsedActivities)
      setMembers(mJson.members || [])
      if (showLoading) setIsLoading(false)

      console.log('Activities page loaded successfully')
    } catch (e) {
      console.error('Load data error:', e)
    } finally {
      if (showLoading) setIsLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  useEffect(() => {
    const refreshActivities = () => {
      if (document.visibilityState === "visible") void loadData(false)
    }

    window.addEventListener("focus", refreshActivities)
    window.addEventListener("pageshow", refreshActivities)
    window.addEventListener("attendance:changed", refreshActivities)
    document.addEventListener("visibilitychange", refreshActivities)

    return () => {
      window.removeEventListener("focus", refreshActivities)
      window.removeEventListener("pageshow", refreshActivities)
      window.removeEventListener("attendance:changed", refreshActivities)
      document.removeEventListener("visibilitychange", refreshActivities)
    }
  }, [])

  /* Auto-refresh at midnight to move activities to history */
  useEffect(() => {
    const now = new Date()
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
    const msUntilMidnight = tomorrow.getTime() - now.getTime()
    
    const timer = setTimeout(() => {
      loadData()
    }, msUntilMidnight)
    
    return () => clearTimeout(timer)
  }, [activities])

  /* ---------------- FILTER ---------------- */
  const displayList = useMemo(() => {
    // Get today's date at midnight in local time (no timezone shifts)
    const today = new Date()
    today.setHours(0, 0, 0, 0)

    // Activities already have dates normalized to local dates, so compare directly
    return showHistory
      ? activities.filter(a => a.date < today)
      : activities.filter(a => a.date >= today)
  }, [activities, showHistory])

  const { upcomingActivities, historyActivities } = useMemo(() => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)

    return {
      upcomingActivities: activities.filter((activity) => activity.date >= today),
      historyActivities: activities.filter((activity) => activity.date < today),
    }
  }, [activities])

  /* ---------------- FILTER LEADERS BY ROLE ---------------- */
  const leaders = useMemo(() => {
    return (members || []).filter((m: any) => {
      // Handle both string role and object role with name property
      const roleValue = typeof m.role === 'object' && m.role?.name 
        ? m.role.name 
        : m.role
      return roleValue === "Leader"
    })
  }, [members])

  const userRole = typeof user?.role === "object" ? user.role?.name : user?.role
  const isAdmin = userRole === "Admin"
  const handleLogout = async () => {
    await logout()
    router.replace("/login")
  }

  /* ---------------- SHOW MEMBERS BY STATUS ---------------- */
  const handleShowMembers = async (
    activity: Activity,
    status: "present" | "excused" | "missed"
  ) => {
    try {
      const res = await fetch(`/api/activities/${activity.id}/attendance`)
      const data = await res.json()
      const attendance = data.attendance || []

      let filteredMembers: string[] = []

      if (status === "present") {
        filteredMembers = attendance
          .filter((r: any) => String(r.status).toLowerCase().startsWith("p"))
          .map((r: any) => {
            const member = members.find((m: any) => m.id === r.memberId)
            return member?.fullName || member?.name || "Unknown"
          })
      } else if (status === "excused") {
        filteredMembers = attendance
          .filter((r: any) => String(r.status).toLowerCase().startsWith("e"))
          .map((r: any) => {
            const member = members.find((m: any) => m.id === r.memberId)
            return member?.fullName || member?.name || "Unknown"
          })
      } else if (status === "missed") {
        const presentIds = attendance
          .filter((r: any) =>
            String(r.status).toLowerCase().startsWith("p") ||
            String(r.status).toLowerCase().startsWith("e")
          )
          .map((r: any) => r.memberId)

        filteredMembers = members
          .filter((m: any) => !presentIds.includes(m.id))
          .map((m: any) => m.fullName || m.name)
      }

      setSelectedMembersStatus(status)
      setSelectedMembersList(filteredMembers)
      setSelectedActivity(activity)
      setShowMembersDialog(true)
    } catch (e) {
      console.error(e)
    }
  }

  /* ---------------- CREATE ---------------- */
  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsCreating(true)
    setCreateError("")
    try {
      const response = await fetch("/api/activities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(createForm),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok) {
        throw new Error(result?.error || `Unable to create the activity (${response.status}). Please try again.`)
      }
      if (!result?.activity) throw new Error("The server returned an invalid response while creating the activity.")
      setShowCreateDialog(false)
      setCreateForm({ name: "", date: "", time: "", location: "" })
      toast({
        title: "Activity created successfully",
        description: "Your activity is ready.",
        variant: "success",
        duration: 3500,
      })
      await loadData(false)
    } catch (error) {
      console.error("Failed to create activity:", error)
      setCreateError(error instanceof Error ? error.message : "Unable to create the activity. Please try again.")
    } finally {
      setIsCreating(false)
    }
  }

  /* ---------------- EDIT ACTIVITY ---------------- */
  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedActivity) return

    try {
      const response = await fetch(`/api/activities/${selectedActivity.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok) {
        throw new Error(result?.error || `Unable to update the activity (${response.status}).`)
      }
      setShowEditDialog(false)
      setSelectedActivity(null)
      toast({
        title: "Activity updated successfully",
        description: "Your changes have been saved.",
        variant: "success",
        duration: 3500,
      })
      await loadData(false)
    } catch (error) {
      console.error("Failed to update activity:", error)
      toast({
        title: "Unable to update activity",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    }
  }

  const openEditDialog = (activity: Activity) => {
    setSelectedActivity(activity)
    setEditForm({
      name: activity.name,
      date: formatDateForInput(activity.date),
      time: activity.time || "",
      location: activity.location || "",
    })
    setShowEditDialog(true)
  }

  /* ---------------- ASSIGN ATTENDANCE LEADER ---------------- */
  const handleAssignLeader = async () => {
    if (!selectedActivity || !assignedLeader || isAssigningLeader) return

    setIsAssigningLeader(true)
    setAssignLeaderError("")
    try {
      const response = await fetch(`/api/activities/${selectedActivity.id}/assign`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attendanceBy: assignedLeader }),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok) {
        throw new Error(result?.error || `Unable to assign the leader (${response.status}).`)
      }

      setShowAssignDialog(false)
      setAssignedLeader("")
      setSelectedActivity(null)
      toast({
        title: "Leader assigned successfully",
        description: "Attendance responsibility has been updated.",
        variant: "success",
        duration: 3500,
      })
      await loadData(false)
    } catch (error) {
      console.error("Failed to assign attendance leader:", error)
      setAssignLeaderError(error instanceof Error ? error.message : "Unable to assign the leader. Please try again.")
    } finally {
      setIsAssigningLeader(false)
    }
  }

  /* ---------------- DELETE ---------------- */
  const handleDelete = async (id: string) => {
    try {
      const response = await fetch(`/api/activities/${id}`, { method: "DELETE" })
      const result = await response.json().catch(() => null)
      if (!response.ok) {
        throw new Error(result?.error || `Unable to delete the activity (${response.status}).`)
      }
      toast({
        title: "Activity deleted successfully",
        description: "The activity has been removed.",
        variant: "success",
        duration: 3500,
      })
      setPendingDeleteActivity(null)
      await loadData(false)
    } catch (error) {
      console.error("Failed to delete activity:", error)
      toast({
        title: "Unable to delete activity",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    }
  }

  const renderActivityCards = (activityList: Activity[], isHistory: boolean) => (
    <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
      {activityList.map((act) => (
        <article key={act.id} className="rounded-[24px] border border-[#E0EBE3] bg-white p-4 shadow-[0_5px_18px_rgba(16,61,51,.055)] transition-shadow hover:shadow-[0_9px_24px_rgba(16,61,51,.09)] sm:p-5">
          <div className="flex gap-3.5">
            <div className="relative isolate flex w-[62px] shrink-0 flex-col items-center justify-center self-start overflow-hidden rounded-[18px] bg-[#07543B] px-2 py-3 text-center text-white shadow-sm">
              <img src="/uploads/cross%20in%20green1.jpg" alt="" aria-hidden="true" className="absolute inset-0 z-0 size-full object-cover object-[center_22%]" />
              <span aria-hidden="true" className="absolute inset-0 z-0 bg-[#043B29]/45" />
              <span className="relative z-10 text-[10px] font-extrabold uppercase tracking-wider drop-shadow">
                {act.date.toLocaleDateString("en-US", { month: "short" })}
              </span>
              <span className="relative z-10 mt-0.5 text-[24px] font-extrabold leading-none drop-shadow">
                {act.date.getDate()}
              </span>
              <CalendarDays aria-hidden="true" className="relative z-10 mt-2 size-4 drop-shadow" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="min-w-0 flex-1 text-[17px] font-extrabold leading-snug text-[#103D33]">
                  {act.name}
                </h3>
                <Badge className={`shrink-0 rounded-full border-0 px-2.5 py-1 text-[10px] font-bold ${isHistory ? "bg-[#F0F2F0] text-[#5E7067]" : "bg-[#E4F4E9] text-[#07543B]"}`}>
                  {isHistory ? "Completed" : act.date.toDateString() === new Date().toDateString() ? "Today" : "Upcoming"}
                </Badge>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-2 text-[13px] text-[#688078]">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays aria-hidden="true" className="size-4 shrink-0 text-[#16845A]" />
                  {act.date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" })}
                </span>
                {act.time && (
                  <span className="inline-flex items-center gap-1.5">
                    <Clock aria-hidden="true" className="size-4 shrink-0 text-[#16845A]" />
                    {act.time}
                  </span>
                )}
                {act.location && (
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    <MapPin aria-hidden="true" className="size-4 shrink-0 text-[#16845A]" />
                    <span className="truncate">{act.location}</span>
                  </span>
                )}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => handleShowMembers(act, "present")} aria-label={`View ${act.attendanceCount ?? 0} present members`} className="min-h-8 rounded-full bg-[#E5F4EB] px-2.5 text-xs font-bold text-[#17694A] hover:bg-[#D5EBDD]">Present {act.attendanceCount ?? 0}</button>
                <button type="button" onClick={() => handleShowMembers(act, "excused")} aria-label={`View ${act.excusedCount ?? 0} excused members`} className="min-h-8 rounded-full bg-[#FFF3DC] px-2.5 text-xs font-bold text-[#8A5B13] hover:bg-[#FCECCB]">Excused {act.excusedCount ?? 0}</button>
                <button type="button" onClick={() => handleShowMembers(act, "missed")} aria-label={`View ${act.missedCount ?? 0} missed members`} className="min-h-8 rounded-full bg-[#FCE9E7] px-2.5 text-xs font-bold text-[#9F443D] hover:bg-[#F7D9D6]">Missed {act.missedCount ?? 0}</button>
              </div>
              {act.attendanceBy && (
                <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-[#688078]">
                  <UserCheck aria-hidden="true" className="size-3.5 text-[#16845A]" />
                  Attendance by {act.attendanceBy}
                </p>
              )}
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#EAF0EB] pt-3">
            <Link href={`/dashboard/activities/${act.id}/attendance`} className="inline-flex min-h-11 flex-1 items-center justify-between rounded-xl bg-[#F3F8F1] px-3.5 text-sm font-bold text-[#07543B] transition hover:bg-[#E4F4E9]">
              {isHistory ? "View activity" : "Mark attendance"}
              <ChevronRight aria-hidden="true" className="size-4" />
            </Link>
            {isAdmin && (
              <div className="flex items-center gap-1">
                <Button type="button" variant="ghost" size="icon" aria-label={`Assign attendance leader for ${act.name}`} className="size-10 rounded-xl text-[#17694A] hover:bg-[#E4F4E9]" onClick={() => { setSelectedActivity(act); setAssignedLeader(""); setShowAssignDialog(true) }}>
                  <UserCheck aria-hidden="true" className="size-4" />
                </Button>
                <Button type="button" variant="ghost" size="icon" aria-label={`Edit ${act.name}`} className="size-10 rounded-xl text-[#17694A] hover:bg-[#E4F4E9]" onClick={() => openEditDialog(act)}>
                  <Pencil aria-hidden="true" className="size-4" />
                </Button>
                <Button type="button" variant="ghost" size="icon" aria-label={`Delete ${act.name}`} className="size-10 rounded-xl text-[#A63F36] hover:bg-[#FCE9E7]" onClick={() => setPendingDeleteActivity(act)}>
                  <Trash2 aria-hidden="true" className="size-4" />
                </Button>
              </div>
            )}
          </div>
        </article>
      ))}
    </div>
  )

  return (
    <div className="mx-auto min-h-[calc(100vh-7rem)] max-w-5xl pb-[calc(8rem+env(safe-area-inset-bottom))] text-[#103D33]">
      <header className="relative isolate -mx-3 mb-6 overflow-hidden rounded-b-[30px] bg-gradient-to-br from-[#064B35] via-[#08734B] to-[#0A4E38] px-5 pb-6 pt-[calc(1rem+env(safe-area-inset-top))] text-white shadow-[0_12px_28px_rgba(5,84,59,.16)] sm:-mx-4 sm:mb-8 sm:px-7">
        <img src="/uploads/pinter.jpg" alt="" aria-hidden="true" className="absolute inset-0 -z-20 size-full object-cover object-center" />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-[#042B20]/90 via-[#064B35]/75 to-[#064B35]/45" />
        <div className="relative z-10 flex items-center gap-3">
          <Link href="/dashboard" aria-label="Dashboard home" className="grid size-12 shrink-0 place-items-center rounded-full border border-white/20 bg-white/10 text-white shadow-sm transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
            <Home aria-hidden="true" className="size-6" />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-white/75">Worship Team Cyahafi</p>
            <h1 className="truncate text-[25px] font-extrabold leading-tight tracking-tight">Activities</h1>
          </div>
          <Button type="button" variant="ghost" size="icon" onClick={handleLogout} aria-label="Log out" className="size-11 shrink-0 rounded-full border border-white/15 bg-white/10 text-white hover:bg-white/20 hover:text-white focus-visible:ring-white">
            <LogOut aria-hidden="true" className="size-5" />
          </Button>
        </div>
      </header>

      <div className="space-y-5 px-1 sm:px-0">
        <section aria-label="Service schedule" className="flex items-center">
          <div className="flex items-center gap-3">
            <span className="relative isolate grid size-12 shrink-0 place-items-center overflow-hidden rounded-[17px] bg-[#07543B] text-white shadow-sm">
              <img src="/uploads/cross%20in%20green1.jpg" alt="" aria-hidden="true" className="absolute inset-0 z-0 size-full object-cover object-[center_22%]" />
              <span aria-hidden="true" className="absolute inset-0 z-0 bg-[#043B29]/45" />
              <CalendarDays aria-hidden="true" className="relative z-10 size-6 drop-shadow" />
            </span>
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[.18em] text-[#688078]">Upcoming activities</p>
              <h2 className="mt-0.5 text-[25px] font-extrabold leading-tight tracking-tight text-[#103D33]">
                Service Schedule
              </h2>
            </div>
          </div>
        </section>

        {isLoading ? (
          <div className="py-2">
            <DashboardSkeleton message="Loading activities" cards={2} rows={3} />
          </div>
        ) : (
          <div className="space-y-8">
            <section id="upcoming-activities" aria-labelledby="upcoming-activities-heading" className="scroll-mt-5">
              {upcomingActivities.length === 0 ? (
                <div className="rounded-[26px] border border-[#E0EBE3] bg-white px-5 py-10 text-center shadow-[0_8px_24px_rgba(16,61,51,.06)] sm:px-10 sm:py-14">
                  <span className="relative isolate mx-auto grid size-[76px] place-items-center overflow-hidden rounded-full bg-[#E4F4E9] text-[#07543B]">
                    <img src="/uploads/cross%20in%20green1.jpg" alt="" aria-hidden="true" className="absolute inset-0 z-0 size-full object-cover object-[center_22%]" />
                    <span aria-hidden="true" className="absolute inset-0 z-0 rounded-full bg-[#043B29]/45" />
                    <CalendarDays aria-hidden="true" className="relative z-10 size-9 text-white drop-shadow" />
                  </span>
                  <h3 id="upcoming-activities-heading" className="mt-5 text-xl font-extrabold tracking-tight text-[#103D33]">
                    Nothing scheduled yet
                  </h3>
                  <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#688078]">
                    Your upcoming worship services and team activities will appear here.
                  </p>
                  {isAdmin && (
                    <Button type="button" onClick={() => setShowCreateDialog(true)} className="mt-6 min-h-12 rounded-2xl bg-[#08784F] px-5 text-sm font-bold text-white shadow-sm hover:bg-[#07543B]">
                      <Plus aria-hidden="true" className="size-5" />
                      Create first activity
                    </Button>
                  )}
                </div>
              ) : (
                <>
                  <h3 id="upcoming-activities-heading" className="sr-only">Upcoming activities</h3>
                  {renderActivityCards(upcomingActivities, false)}
                </>
              )}
            </section>

            <section id="activity-history" aria-labelledby="activity-history-heading" className="scroll-mt-5 border-t border-[#E0EBE3] pt-6">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#688078]">Past activities</p>
                  <h3 id="activity-history-heading" className="mt-1 text-xl font-extrabold tracking-tight text-[#103D33]">Activity History</h3>
                </div>
                <span className="rounded-full bg-[#E4F4E9] px-3 py-1.5 text-xs font-bold text-[#07543B]">
                  {historyActivities.length} {historyActivities.length === 1 ? "activity" : "activities"}
                </span>
              </div>
              {historyActivities.length > 0 ? (
                renderActivityCards(historyActivities, true)
              ) : (
                <div className="rounded-[22px] border border-dashed border-[#CFE0D4] bg-white/80 px-5 py-6 text-center">
                  <p className="text-sm font-semibold text-[#49675C]">No past activities yet</p>
                  <p className="mt-1 text-xs text-[#688078]">Completed activities will appear here.</p>
                </div>
              )}
            </section>
          </div>
        )}

        <div className="hidden">
          {/* Desktop Table View */}
          <div className="hidden md:block overflow-x-auto">
            <Table>
              <TableHeader className="bg-transparent">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="font-black uppercase text-xs tracking-wider">Activity</TableHead>
                  <TableHead className="font-black uppercase text-xs tracking-wider">Schedule</TableHead>
                  <TableHead className="font-black uppercase text-xs tracking-wider">Attendance</TableHead>
                  <TableHead className="font-black uppercase text-xs tracking-wider text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {displayList.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-12">
                      <p className="text-muted-foreground text-sm">
                        {showHistory ? "No completed activities yet." : "No upcoming activities."}
                      </p>
                    </TableCell>
                  </TableRow>
                ) : (
                  displayList.map((act, idx) => (
                    <TableRow 
                      key={act.id}
                      className="hover:bg-transparent transition-colors border-b border-border/30"
                    >
                      {/* ACTIVITY NAME & LOCATION */}
                      <TableCell className="py-4">
                        <div className="space-y-2">
                          <div className="font-bold text-sm md:text-base text-foreground">
                            {act.name}
                          </div>
                          {act.location && (
                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                              <MapPin size={14} className="flex-shrink-0" />
                              {act.location}
                            </div>
                          )}
                        </div>
                      </TableCell>

                      {/* DATE & TIME */}
                      <TableCell className="py-4">
                        <div className="space-y-2">
                          <div className="flex items-center gap-1.5 text-sm font-medium">
                            <Calendar size={14} className="flex-shrink-0 text-primary" />
                            {act.date.toLocaleDateString('en-US', { 
                              weekday: 'short', 
                              month: 'short', 
                              day: 'numeric' 
                            })}
                          </div>
                          {act.time && (
                            <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                              <Clock size={14} className="flex-shrink-0" />
                              {act.time}
                            </div>
                          )}
                        </div>
                      </TableCell>

                      {/* ATTENDANCE BADGES */}
                      <TableCell className="py-4">
                        <div className="space-y-3">
                          <div className="flex gap-1.5 flex-wrap">
                            <button
                              onClick={() => handleShowMembers(act, "present")}
                              className="inline-block hover:scale-105 transition-transform"
                              title="Click to see names"
                            >
                              <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs cursor-pointer">
                                P: {act.attendanceCount ?? 0}
                              </Badge>
                            </button>
                            <button
                              onClick={() => handleShowMembers(act, "excused")}
                              className="inline-block hover:scale-105 transition-transform"
                              title="Click to see names"
                            >
                              <Badge className="bg-amber-600 hover:bg-amber-700 text-white font-black text-xs cursor-pointer">
                                E: {act.excusedCount ?? 0}
                              </Badge>
                            </button>
                            <button
                              onClick={() => handleShowMembers(act, "missed")}
                              className="inline-block hover:scale-105 transition-transform"
                              title="Click to see names"
                            >
                              <Badge className="bg-destructive hover:bg-destructive/80 text-white font-black text-xs cursor-pointer">
                                M: {act.missedCount ?? 0}
                              </Badge>
                            </button>
                          </div>
                          {act.attendanceBy && (
                            <div className="text-xs text-muted-foreground flex items-center gap-1 bg-transparent/40 px-2.5 py-1.5 rounded-md w-fit">
                              <UserCheck size={13} className="flex-shrink-0" />
                              <span className="font-medium">{act.attendanceBy}</span>
                            </div>
                          )}
                        </div>
                      </TableCell>

                      {/* ACTIONS */}
                      <TableCell className="py-4 text-right">
                        <div className="flex gap-1.5 justify-end">
                          <Link href={`/dashboard/activities/${act.id}/attendance`}>
                            <Button 
                              size="sm"
                              variant={showHistory || isActivityLocked(act) ? "outline" : "default"}
                              className="font-black text-xs rounded-full"
                              disabled={isActivityLocked(act) && !showHistory}
                            >
                              {showHistory ? "View Only" : "Mark"}
                            </Button>
                          </Link>

                          {isAdmin && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                className="rounded-full"
                                onClick={() => {
                                  setSelectedActivity(act)
                                  setAssignedLeader("")
                                  setShowAssignDialog(true)
                                }}
                                title="Assign attendance leader"
                              >
                                <UserCheck size={14} />
                              </Button>

                              <Button
                                size="sm"
                                variant="outline"
                                className="rounded-full"
                                onClick={() => openEditDialog(act)}
                                title="Edit activity"
                              >
                                <Pencil size={14} />
                              </Button>

                              <Button
                                size="sm"
                                variant="outline"
                                className="rounded-full text-destructive hover:text-destructive"
                                onClick={() => setPendingDeleteActivity(act)}
                                title="Delete activity"
                              >
                                <Trash2 size={14} />
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {/* Mobile Card View */}
          <div className="md:hidden space-y-3 p-3 sm:p-4">
            {displayList.length === 0 ? (
              <p className="text-muted-foreground text-sm text-center py-8">
                {showHistory ? "No completed activities yet." : "No upcoming activities."}
              </p>
            ) : (
              displayList.map((act) => (
                <div
                  key={act.id}
                  className="p-3 sm:p-4 rounded-lg border border-border/50 bg-transparent/20 space-y-3"
                >
                  {/* Name & Location */}
                  <div className="space-y-1">
                    <h3 className="font-bold text-sm sm:text-base">{act.name}</h3>
                    {act.location && (
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <MapPin size={12} className="flex-shrink-0" />
                        {act.location}
                      </div>
                    )}
                  </div>

                  {/* Date & Time */}
                  <div className="space-y-1 text-xs sm:text-sm">
                    <div className="flex items-center gap-1.5 font-medium">
                      <Calendar size={12} className="flex-shrink-0 text-primary" />
                      {act.date.toLocaleDateString('en-US', {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </div>
                    {act.time && (
                      <div className="flex items-center gap-1.5 text-muted-foreground">
                        <Clock size={12} className="flex-shrink-0" />
                        {act.time}
                      </div>
                    )}
                  </div>

                  {/* Attendance Badges */}
                  <div className="space-y-2">
                    <div className="flex gap-1.5 flex-wrap">
                      <button
                        onClick={() => handleShowMembers(act, "present")}
                        className="inline-block hover:scale-105 transition-transform"
                      >
                        <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer">
                          P: {act.attendanceCount ?? 0}
                        </Badge>
                      </button>
                      <button
                        onClick={() => handleShowMembers(act, "excused")}
                        className="inline-block hover:scale-105 transition-transform"
                      >
                        <Badge className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs cursor-pointer">
                          E: {act.excusedCount ?? 0}
                        </Badge>
                      </button>
                      <button
                        onClick={() => handleShowMembers(act, "missed")}
                        className="inline-block hover:scale-105 transition-transform"
                      >
                        <Badge className="bg-destructive hover:bg-destructive/80 text-white font-bold text-xs cursor-pointer">
                          M: {act.missedCount ?? 0}
                        </Badge>
                      </button>
                    </div>
                    {act.attendanceBy && (
                      <div className="text-xs text-muted-foreground flex items-center gap-1 bg-transparent/40 px-2 py-1 rounded w-fit">
                        <UserCheck size={11} className="flex-shrink-0" />
                        <span className="font-medium">{act.attendanceBy}</span>
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="grid grid-cols-2 gap-2 pt-2">
                    <Link href={`/dashboard/activities/${act.id}/attendance`}>
                      <Button
                        size="sm"
                        variant={showHistory || isActivityLocked(act) ? "outline" : "default"}
                        className="font-bold text-xs rounded-lg w-full"
                        disabled={isActivityLocked(act) && !showHistory}
                      >
                        {showHistory ? "View" : "Mark"}
                      </Button>
                    </Link>

                    {isAdmin && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          className="rounded-lg"
                          onClick={() => {
                            setSelectedActivity(act)
                            setAssignedLeader("")
                            setShowAssignDialog(true)
                          }}
                          title="Assign"
                        >
                          <UserCheck size={12} />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="rounded-lg"
                          onClick={() => openEditDialog(act)}
                          title="Edit"
                        >
                          <Pencil size={12} />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="rounded-lg text-destructive hover:text-destructive"
                          onClick={() => setPendingDeleteActivity(act)}
                          title="Delete"
                        >
                          <Trash2 size={12} />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {isAdmin && (
        <Button
          type="button"
          onClick={() => setShowCreateDialog(true)}
          aria-label="Add activity"
          title="Add activity"
          className="fixed bottom-[calc(6.2rem+env(safe-area-inset-bottom))] right-[max(1.25rem,calc(50%-13.75rem))] z-40 grid !size-[58px] !min-h-[58px] !min-w-[58px] place-items-center rounded-full bg-gradient-to-br from-[#16845A] to-[#07543B] !p-0 text-white shadow-[0_10px_24px_rgba(7,84,59,.32)] ring-4 ring-white/80 transition-all hover:-translate-y-0.5 hover:shadow-[0_13px_28px_rgba(7,84,59,.4)] active:scale-[.97]"
        >
          <Plus aria-hidden="true" className="size-7 stroke-[2.5]" />
        </Button>
      )}

      {/* CREATE DIALOG */}
      <Dialog
        open={showCreateDialog}
        onOpenChange={(open) => {
          setShowCreateDialog(open)
          if (open) setCreateError("")
        }}
      >
        <DialogContent
          showCloseButton={false}
          aria-describedby="create-activity-description"
          className="fixed inset-x-0 bottom-0 top-auto left-1/2 z-50 flex max-h-[min(94dvh,820px)] w-full max-w-[480px] -translate-x-1/2 translate-y-0 flex-col gap-0 overflow-hidden rounded-t-[32px] rounded-b-none border-0 bg-[#FFFEFC] p-0 text-[#164C3C] shadow-[0_-12px_36px_rgba(16,61,51,.18)] sm:top-1/2 sm:bottom-auto sm:max-w-lg sm:-translate-y-1/2 sm:rounded-[30px] sm:border sm:border-[#E0EBE3] sm:shadow-[0_24px_70px_rgba(16,61,51,.2)]"
        >
          <div aria-hidden="true" className="mx-auto mt-3 h-1.5 w-11 shrink-0 rounded-full bg-[#CBDCD1] sm:hidden" />
          <DialogHeader className="relative shrink-0 px-5 pb-4 pt-4 text-left sm:px-7 sm:pt-7">
            <DialogClose asChild>
              <button
                type="button"
                aria-label="Close add activity form"
                className="absolute right-5 top-4 grid size-10 place-items-center rounded-full border border-[#D8E7DD] bg-[#F2F8F3] text-[#245B47] transition hover:bg-[#E5F3EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16845A] focus-visible:ring-offset-2 sm:right-7 sm:top-6"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </DialogClose>
            <span className="mb-3 grid size-12 place-items-center rounded-full bg-[#E5F3EB] text-[#08784F] ring-1 ring-[#D2E8D9]">
              <CalendarPlus aria-hidden="true" className="size-6" />
            </span>
            <DialogTitle className="pr-12 text-[23px] font-extrabold leading-tight tracking-tight text-[#164C3C] sm:text-[25px]">
              Add New Activity
            </DialogTitle>
            <DialogDescription id="create-activity-description" className="mt-1 text-sm leading-5 text-[#6B877B]">
              Create a new activity for the worship team.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreate} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-7 sm:pb-6">
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="create-name" className="text-[13px] font-bold text-[#245B47]">Activity Name <span className="text-[#B4463D]">*</span></Label>
                <div className="relative">
                  <FileText aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-[#6B927E]" />
                  <Input
                    id="create-name"
                    placeholder="e.g. Sunday Service"
                    value={createForm.name}
                    onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                    required
                    className="!h-[50px] !rounded-[15px] !border-[#CEE1D5] !bg-[#E5F3EB] !pl-11 !pr-4 !text-[15px] !text-[#164C3C] shadow-none placeholder:!text-[#789385] focus-visible:!border-[#16845A] focus-visible:!ring-[#16845A]/25"
                  />
                </div>
              </div>

              <div className="grid gap-4 min-[380px]:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="create-date" className="text-[13px] font-bold text-[#245B47]">Date <span className="text-[#B4463D]">*</span></Label>
                  <div className="relative">
                    <CalendarDays aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-[#6B927E]" />
                    <Input
                      id="create-date"
                      type="date"
                      value={createForm.date}
                      onChange={(e) => setCreateForm({ ...createForm, date: e.target.value })}
                      required
                      className="!h-[50px] !min-w-0 !rounded-[15px] !border-[#CEE1D5] !bg-[#E5F3EB] !pl-11 !pr-3 !text-[14px] !text-[#164C3C] shadow-none focus-visible:!border-[#16845A] focus-visible:!ring-[#16845A]/25"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="create-time" className="text-[13px] font-bold text-[#245B47]">Time <span className="text-xs font-medium text-[#789385]">(optional)</span></Label>
                  <div className="relative">
                    <Clock aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-[#6B927E]" />
                    <Input
                      id="create-time"
                      type="time"
                      value={createForm.time}
                      onChange={(e) => setCreateForm({ ...createForm, time: e.target.value })}
                      className="!h-[50px] !min-w-0 !rounded-[15px] !border-[#CEE1D5] !bg-[#E5F3EB] !pl-11 !pr-3 !text-[14px] !text-[#164C3C] shadow-none focus-visible:!border-[#16845A] focus-visible:!ring-[#16845A]/25"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="create-location" className="text-[13px] font-bold text-[#245B47]">Location <span className="text-xs font-medium text-[#789385]">(optional)</span></Label>
                <div className="relative">
                  <MapPin aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-[#6B927E]" />
                  <Input
                    id="create-location"
                    placeholder="e.g. Church Hall"
                    value={createForm.location}
                    onChange={(e) => setCreateForm({ ...createForm, location: e.target.value })}
                    className="!h-[50px] !rounded-[15px] !border-[#CEE1D5] !bg-[#E5F3EB] !pl-11 !pr-4 !text-[15px] !text-[#164C3C] shadow-none placeholder:!text-[#789385] focus-visible:!border-[#16845A] focus-visible:!ring-[#16845A]/25"
                  />
                </div>
              </div>

            </div>

            {createError && (
              <p role="alert" className="mt-4 rounded-xl border border-[#F0C9C4] bg-[#FFF2F0] px-3.5 py-3 text-sm font-medium text-[#9F443D]">
                {createError}
              </p>
            )}

            <DialogFooter className="mt-5 flex-col gap-2 sm:flex-col">
              <Button
                type="submit"
                disabled={isCreating}
                className="min-h-[52px] w-full rounded-[15px] bg-gradient-to-r from-[#08784F] to-[#07543B] text-[15px] font-bold text-white shadow-[0_7px_18px_rgba(8,120,79,.23)] transition hover:from-[#076A46] hover:to-[#06452F] focus-visible:ring-2 focus-visible:ring-[#16845A] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isCreating ? <Loader2 aria-hidden="true" className="size-5 animate-spin" /> : <CalendarPlus aria-hidden="true" className="size-5" />}
                {isCreating ? "Creating activity…" : "Create Activity"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowCreateDialog(false)}
                disabled={isCreating}
                className="min-h-[50px] w-full rounded-[15px] border-[#BCD7C6] !bg-[#F3F8F3] !text-[15px] !font-bold !text-[#245B47] hover:!bg-[#E5F3EB] hover:!text-[#245B47] focus-visible:ring-2 focus-visible:ring-[#16845A] focus-visible:ring-offset-2 dark:!bg-[#F3F8F3] dark:!text-[#245B47]"
              >
                Cancel
              </Button>
            </DialogFooter>

            <div aria-hidden="true" className="relative mt-4 flex min-h-10 items-center justify-center overflow-hidden rounded-2xl bg-[#F3F8F3] text-[#6B877B] [@media(max-height:700px)]:hidden">
              <span className="absolute -left-2 -top-5 h-12 w-32 -rotate-6 rounded-[50%] bg-[#E5F3EB]" />
              <span className="absolute -right-3 -bottom-6 h-12 w-36 rotate-6 rounded-[50%] bg-[#E5F3EB]" />
              <Leaf className="relative z-10 mr-2 size-4 text-[#16845A]" />
              <span className="relative z-10 text-xs font-medium italic">Together we serve, together in purpose.</span>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* EDIT DIALOG */}
      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent className="max-w-full sm:max-w-md mx-2">
          <DialogHeader>
            <DialogTitle className="text-lg sm:text-xl">Edit Activity</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleEdit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-name" className="text-sm">Activity Name</Label>
              <Input
                id="edit-name"
                placeholder="e.g., Sunday Service"
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                required
                className="text-sm"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-date" className="text-sm">Date</Label>
              <Input
                id="edit-date"
                type="date"
                value={editForm.date}
                onChange={(e) => setEditForm({ ...editForm, date: e.target.value })}
                required
                className="text-sm"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-time" className="text-sm">Time</Label>
              <Input
                id="edit-time"
                type="time"
                value={editForm.time}
                onChange={(e) => setEditForm({ ...editForm, time: e.target.value })}
                className="text-sm"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-location" className="text-sm">Location</Label>
              <Input
                id="edit-location"
                placeholder="e.g., Church Hall"
                value={editForm.location}
                onChange={(e) => setEditForm({ ...editForm, location: e.target.value })}
                className="text-sm"
              />
            </div>

            <DialogFooter className="gap-2 sm:gap-0 flex-col-reverse sm:flex-row">
              <Button type="button" variant="outline" onClick={() => setShowEditDialog(false)} className="w-full sm:w-auto">
                Cancel
              </Button>
              <Button type="submit" className="w-full sm:w-auto">Save Changes</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ASSIGN LEADER DIALOG */}
      <Dialog
        open={showAssignDialog}
        onOpenChange={(open) => {
          setShowAssignDialog(open)
          if (open) setAssignLeaderError("")
        }}
      >
        <DialogContent
          showCloseButton={false}
          aria-describedby="assign-leader-description"
          className="fixed inset-x-0 bottom-0 top-auto left-1/2 z-50 flex max-h-[min(92dvh,680px)] w-full max-w-[480px] -translate-x-1/2 translate-y-0 flex-col gap-0 overflow-hidden rounded-t-[32px] rounded-b-none border-0 bg-[#FFFEFC] p-0 text-[#164C3C] shadow-[0_-12px_36px_rgba(16,61,51,.18)] sm:top-1/2 sm:bottom-auto sm:max-w-lg sm:-translate-y-1/2 sm:rounded-[30px] sm:border sm:border-[#E0EBE3] sm:shadow-[0_24px_70px_rgba(16,61,51,.2)]"
        >
          <div aria-hidden="true" className="mx-auto mt-3 h-1.5 w-11 shrink-0 rounded-full bg-[#CBDCD1] sm:hidden" />
          <DialogHeader className="relative shrink-0 px-5 pb-5 pt-5 text-left sm:px-7 sm:pt-7">
            <DialogClose asChild>
              <button
                type="button"
                aria-label="Close assign leader dialog"
                className="absolute right-5 top-5 grid size-10 place-items-center rounded-full border border-[#D8E7DD] bg-[#F2F8F3] text-[#245B47] transition hover:bg-[#E5F3EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16845A] focus-visible:ring-offset-2 sm:right-7 sm:top-7"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </DialogClose>
            <span className="mb-3 grid size-[58px] place-items-center rounded-full bg-[#E4F4E9] text-[#08784F] ring-1 ring-[#D2E8D9]">
              <UserCheck aria-hidden="true" className="size-7" />
            </span>
            <DialogTitle className="pr-12 text-[23px] font-extrabold leading-tight tracking-tight text-[#103D33] sm:text-[25px]">
              Assign Attendance Leader
            </DialogTitle>
            <DialogDescription id="assign-leader-description" className="mt-1 text-sm leading-5 text-[#688078]">
              {selectedActivity?.name || "Choose a team member to lead attendance."}
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:px-7 sm:pb-7">
            <div className="space-y-2">
              <Label htmlFor="leader-select" className="text-[13px] font-bold text-[#245B47]">
                Select leader <span className="text-[#B4463D]">*</span>
              </Label>
              <Select value={assignedLeader} onValueChange={setAssignedLeader}>
                <SelectTrigger
                  id="leader-select"
                  className="!h-[56px] !rounded-[16px] !border-[#CEE1D5] !bg-[#E5F3EB] !px-4 !text-[15px] !text-[#164C3C] shadow-none focus:!ring-2 focus:!ring-[#16845A]/25 focus:!ring-offset-0 data-[placeholder]:!text-[#789385]"
                >
                  <span className="mr-3 grid size-8 shrink-0 place-items-center rounded-full bg-white/70 text-[#16845A]">
                    <UserRound aria-hidden="true" className="size-[18px]" />
                  </span>
                  <SelectValue placeholder="Choose a leader..." />
                </SelectTrigger>
                <SelectContent className="max-w-[calc(100vw-2.5rem)] border-[#E0EBE3] bg-white text-[#164C3C]">
                  {leaders.length === 0 ? (
                    <div className="space-y-1.5 p-3">
                      <p className="text-sm font-semibold text-[#245B47]">No leaders available</p>
                      <p className="text-xs leading-5 text-[#688078]">Please create members with Leader role first.</p>
                    </div>
                  ) : (
                    leaders.map((leader) => (
                      <SelectItem key={leader.id} value={leader.fullName || leader.name} className="min-h-11 focus:bg-[#E5F3EB] focus:text-[#07543B]">
                        <span className="font-medium">{leader.fullName || leader.name}</span>
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-[#688078]">
              <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#16845A]" />
              Choose a team member to manage attendance.
            </p>

            {assignLeaderError && (
              <p role="alert" className="mt-4 rounded-xl border border-[#F0C9C4] bg-[#FFF2F0] px-3.5 py-3 text-sm font-medium text-[#9F443D]">
                {assignLeaderError}
              </p>
            )}

            <div className="mt-6 space-y-3">
              <Button
                type="button"
                onClick={handleAssignLeader}
                disabled={!assignedLeader || isAssigningLeader}
                className="h-14 w-full rounded-2xl bg-[#08784F] text-[15px] font-bold text-white shadow-[0_7px_16px_rgba(8,120,79,.2)] hover:bg-[#07543B] focus-visible:ring-2 focus-visible:ring-[#16845A] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-[#A9C9B7] disabled:text-white/90 disabled:shadow-none"
              >
                {isAssigningLeader ? <Loader2 aria-hidden="true" className="mr-2 size-5 animate-spin" /> : <UserCheck aria-hidden="true" className="mr-2 size-5" />}
                {isAssigningLeader ? "Assigning..." : "Assign Leader"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowAssignDialog(false)}
                disabled={isAssigningLeader}
                className="h-[52px] w-full rounded-2xl border-[#BFD8C8] bg-white text-[15px] font-bold text-[#07543B] hover:bg-[#F3F8F1] hover:text-[#07543B] focus-visible:ring-2 focus-visible:ring-[#16845A] focus-visible:ring-offset-2"
              >
                Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* MEMBERS LIST DIALOG */}
      <Dialog open={showMembersDialog} onOpenChange={setShowMembersDialog}>
        <DialogContent
          showCloseButton={false}
          aria-describedby="members-status-description"
          className="fixed inset-x-0 bottom-0 top-auto left-1/2 z-50 flex max-h-[min(86dvh,640px)] w-full max-w-[480px] -translate-x-1/2 translate-y-0 flex-col gap-0 overflow-hidden rounded-t-[32px] rounded-b-none border-0 bg-[#FFFEFC] p-0 text-[#164C3C] shadow-[0_-12px_36px_rgba(16,61,51,.18)] sm:top-1/2 sm:bottom-auto sm:max-w-lg sm:-translate-y-1/2 sm:rounded-[30px] sm:border sm:border-[#E0EBE3] sm:shadow-[0_24px_70px_rgba(16,61,51,.2)]"
        >
          <div aria-hidden="true" className="mx-auto mt-3 h-1.5 w-11 shrink-0 rounded-full bg-[#CBDCD1] sm:hidden" />
          <DialogHeader className="relative shrink-0 px-5 pb-4 pt-5 text-left sm:px-7 sm:pt-7">
            <DialogClose asChild>
              <button
                type="button"
                aria-label="Close attendance members"
                className="absolute right-5 top-5 grid size-10 place-items-center rounded-full border border-[#D8E7DD] bg-[#F2F8F3] text-[#245B47] transition hover:bg-[#E5F3EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16845A] focus-visible:ring-offset-2 sm:right-7 sm:top-7"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </DialogClose>
            <span className={`mb-3 grid size-[54px] place-items-center rounded-full ring-1 ${
              selectedMembersStatus === "present"
                ? "bg-[#E4F4E9] text-[#08784F] ring-[#D2E8D9]"
                : selectedMembersStatus === "excused"
                  ? "bg-[#FFF3DC] text-[#8A5B13] ring-[#F5E4C2]"
                  : "bg-[#FCE9E7] text-[#9F443D] ring-[#F2D3D0]"
            }`}>
              {selectedMembersStatus === "present"
                ? <Check aria-hidden="true" className="size-6" />
                : <UsersRound aria-hidden="true" className="size-6" />}
            </span>
            <DialogTitle className="pr-12 text-[22px] font-extrabold leading-tight tracking-tight text-[#103D33] sm:text-[24px]">
              {selectedMembersStatus === "present"
                ? "Members Present"
                : selectedMembersStatus === "excused"
                  ? "Members Excused"
                  : "Members Missed"}
            </DialogTitle>
            <DialogDescription id="members-status-description" className="mt-1 text-sm leading-5 text-[#688078]">
              {selectedActivity?.name || "Attendance list"}
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4 sm:px-7">
            <div className="mb-3 flex items-center justify-between rounded-2xl border border-[#E0EBE3] bg-[#F3F8F1] px-4 py-3">
              <span className="text-sm font-semibold text-[#49675C]">Team members</span>
              <span className="rounded-full bg-white px-3 py-1 text-xs font-extrabold text-[#07543B] shadow-sm">
                {selectedMembersList.length}
              </span>
            </div>
            {selectedMembersList.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#CFE0D4] bg-white px-4 py-8 text-center">
                <span className="mx-auto grid size-11 place-items-center rounded-full bg-[#E4F4E9] text-[#16845A]">
                  <UsersRound aria-hidden="true" className="size-5" />
                </span>
                <p className="mt-3 text-sm font-semibold text-[#49675C]">No members in this category</p>
              </div>
            ) : (
              <ul className="space-y-2">
                {selectedMembersList.map((name, idx) => (
                  <li
                    key={`${name}-${idx}`}
                    className="flex min-h-12 items-center gap-3 rounded-2xl border border-[#E6EEE8] bg-white px-3.5 py-2.5 text-sm text-[#164C3C] shadow-[0_2px_8px_rgba(16,61,51,.035)]"
                  >
                    <span className={`grid size-8 shrink-0 place-items-center rounded-full ${
                      selectedMembersStatus === "present"
                        ? "bg-[#E4F4E9] text-[#08784F]"
                        : selectedMembersStatus === "excused"
                          ? "bg-[#FFF3DC] text-[#8A5B13]"
                          : "bg-[#FCE9E7] text-[#9F443D]"
                    }`}>
                      {selectedMembersStatus === "present"
                        ? <Check aria-hidden="true" className="size-4" />
                        : <UserRound aria-hidden="true" className="size-4" />}
                    </span>
                    <span className="font-semibold">{name}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <DialogFooter className="shrink-0 px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-1 sm:px-7 sm:pb-7">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowMembersDialog(false)}
              className="h-[52px] w-full rounded-2xl border-[#BFD8C8] bg-white text-[15px] font-bold text-[#07543B] hover:bg-[#F3F8F1] hover:text-[#07543B] focus-visible:ring-2 focus-visible:ring-[#16845A] focus-visible:ring-offset-2"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmActionDialog
        open={!!pendingDeleteActivity}
        onOpenChange={(open) => !open && setPendingDeleteActivity(null)}
        title="Delete this activity?"
        description={pendingDeleteActivity
          ? `"${pendingDeleteActivity.name}" and its activity record will be removed.`
          : "This activity will be removed."}
        confirmLabel="Delete activity"
        onConfirm={() => pendingDeleteActivity
          ? handleDelete(pendingDeleteActivity.id)
          : undefined}
      />
    </div>
  )
}
