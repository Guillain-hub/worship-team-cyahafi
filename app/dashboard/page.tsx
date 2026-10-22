"use client"

import { useEffect, useState } from "react"
import { useAuth } from "@/components/auth-provider"
import DashboardOverview from "@/components/dashboard-overview"
import { ConfirmActionDialog } from "@/components/ui/confirm-action-dialog"
import { DashboardSkeleton } from "@/components/ui/dashboard-skeleton"
import { useToast } from "@/hooks/use-toast"

export default function DashboardPage() {
  const { user } = useAuth()
  const { toast } = useToast()
  const roleName =
    typeof user?.role === "object" && user.role ? user.role.name : user?.role
  const [isLoading, setIsLoading] = useState(true)
  const [members, setMembers] = useState<any[]>([])
  const [netBalance, setNetBalance] = useState<number | null>(null)
  const [activities, setActivities] = useState<any[]>([])
  const [avgAttendance, setAvgAttendance] = useState<string>("—")
  const [announcement, setAnnouncement] = useState("")
  const [announcementsList, setAnnouncementsList] = useState<any[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingContent, setEditingContent] = useState("")
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)

  useEffect(() => {
    async function init() {
      try {
        const [mRes, aRes, annRes, cRes, eRes] = await Promise.all([
          fetch("/api/members").then((response) => response.json()),
          fetch("/api/activities").then((response) => response.json()),
          fetch("/api/announcements").then((response) => response.json()),
          fetch("/api/contributions").then((response) => response.json()),
          fetch("/api/expenses").then((response) => response.json()),
        ])
        const membersData = mRes.members || []
        const activitiesData = aRes.activities || []

        const normalizedActivities = activitiesData.map((activity: any) => {
          const date = activity?.date ? new Date(activity.date) : null
          const present = Number(activity?.attendanceCount) || 0
          const excused = Number(activity?.excusedCount) || 0
          return {
            ...activity,
            date: date ? new Date(date.getFullYear(), date.getMonth(), date.getDate()) : null,
            attendedNbr: present,
            excusedNbr: excused,
            missedNbr: Math.max(0, membersData.length - present - excused),
            attendanceSaved: Boolean(activity?.attendanceSaved),
          }
        })

        setMembers(membersData)
        setActivities(normalizedActivities)
        setAnnouncementsList(annRes.announcements || [])

        const contributions = cRes.events || []
        const totalContributions = contributions.reduce(
          (sum: number, event: any) => sum + (Number(event.actualTotal) || 0),
          0,
        )
        const expenses = eRes.expenses || []
        const totalExpenses = expenses.reduce(
          (sum: number, expense: any) => sum + (Number(expense.amount) || 0),
          0,
        )
        setNetBalance(totalContributions - totalExpenses)
        setIsLoading(false)

        if (membersData.length > 0 && normalizedActivities.length > 0) {
          const attendanceRates = normalizedActivities.map((activity: any) => {
            const attended = Number(activity.attendedNbr || 0)
            return attended / membersData.length
          })
          const average = Math.round(
            (attendanceRates.reduce(
              (sum: number, percentage: number) => sum + percentage,
              0,
            ) /
              Math.max(1, attendanceRates.length)) *
              100,
          )
          setAvgAttendance(`${average}%`)
        }
      } catch (error) {
        console.error("Unable to load the dashboard data.", error)
      } finally {
        setIsLoading(false)
      }
    }

    void init()
  }, [])

  const timeAgo = (value?: string) => {
    if (!value) return ""
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return ""
    const seconds = Math.floor((Date.now() - date.getTime()) / 1000)
    if (seconds < 60) return `${seconds}s ago`
    const minutes = Math.floor(seconds / 60)
    if (minutes < 60) return `${minutes}m ago`
    const hours = Math.floor(minutes / 60)
    if (hours < 24) return `${hours}h ago`
    return `${Math.floor(hours / 24)}d ago`
  }

  const startOfToday = new Date()
  startOfToday.setHours(0, 0, 0, 0)

  const upcoming = activities
    .filter((activity) => {
      const date = activity?.date ? (activity.date as Date) : null
      return Boolean(date && date.getTime() >= startOfToday.getTime())
    })
    .sort(
      (first, second) =>
        (first.date?.getTime() || 0) - (second.date?.getTime() || 0),
    )

  const recent = activities
    .filter((activity) => {
      const date = activity?.date ? (activity.date as Date) : null
      return Boolean(date && date.getTime() < startOfToday.getTime())
    })
    .sort(
      (first, second) =>
        (second.date?.getTime() || 0) - (first.date?.getTime() || 0),
    )
    .slice(0, 3)

  const handleBroadcastMessage = async () => {
    if (!announcement.trim()) return
    try {
      const response = await fetch("/api/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          author: user?.fullName || "Leader",
          content: announcement,
          createdAt: new Date().toISOString(),
        }),
      })
      const json = await response.json()
      if (!response.ok) {
        throw new Error(json.error || "Failed to publish announcement")
      }
      if (json.announcement) {
        setAnnouncementsList((previous) => [
          json.announcement,
          ...previous,
        ])
        setAnnouncement("")
        toast({
          title: "Broadcast published",
          description: "Your announcement was shared successfully.",
          variant: "success",
          duration: 3500,
        })
      }
    } catch (error) {
      console.error("Unable to publish announcement.", error)
      toast({
        title: "Unable to publish broadcast",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    }
  }

  const handleDeleteAnnouncement = async (id: string) => {
    try {
      const response = await fetch(`/api/announcements/${id}`, {
        method: "DELETE",
      })
      const json = await response.json()
      if (!response.ok) {
        throw new Error(json.error || "Failed to delete broadcast.")
      }
      setAnnouncementsList((previous) =>
        previous.filter((item) => String(item.id) !== String(id)),
      )
      setPendingDeleteId(null)
      toast({
        title: "Broadcast deleted",
        description: "The announcement was deleted successfully.",
        variant: "success",
        duration: 3500,
      })
    } catch (error) {
      console.error("Unable to delete announcement.", error)
      toast({
        title: "Unable to delete broadcast",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    }
  }

  const startEdit = (item: any) => {
    setEditingId(String(item.id))
    setEditingContent(item.content || "")
  }

  const cancelEdit = () => {
    setEditingId(null)
    setEditingContent("")
  }

  const saveEdit = async (id: string) => {
    if (!editingContent.trim()) {
      toast({
        title: "Announcement content required",
        description: "Enter announcement content before saving.",
        variant: "destructive",
      })
      return
    }
    try {
      const response = await fetch(`/api/announcements/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: editingContent }),
      })
      const json = await response.json()
      if (!response.ok) {
        throw new Error(json.error || "Failed to update announcement.")
      }
      setAnnouncementsList((previous) =>
        previous.map((item) =>
          String(item.id) === String(id) ? json.announcement : item,
        ),
      )
      cancelEdit()
      toast({
        title: "Broadcast updated",
        description: "Your announcement changes were saved.",
        variant: "success",
        duration: 3500,
      })
    } catch (error) {
      console.error("Unable to update announcement.", error)
      toast({
        title: "Unable to update broadcast",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      })
    }
  }

  if (isLoading) {
    return (
      <div className="py-4">
        <DashboardSkeleton message="Loading dashboard" cards={4} rows={4} />
      </div>
    )
  }

  return (
    <>
      <DashboardOverview
        user={user}
        roleName={roleName}
        members={members}
        activities={activities}
        upcoming={upcoming}
        recent={recent}
        avgAttendance={avgAttendance}
        netBalance={netBalance}
        announcements={announcementsList}
        announcement={announcement}
        onAnnouncementChange={setAnnouncement}
        onBroadcast={handleBroadcastMessage}
        editingId={editingId}
        editingContent={editingContent}
        onEditingContentChange={setEditingContent}
        onStartEdit={startEdit}
        onCancelEdit={cancelEdit}
        onSaveEdit={saveEdit}
        onDelete={setPendingDeleteId}
        timeAgo={timeAgo}
      />
      <ConfirmActionDialog
        open={!!pendingDeleteId}
        onOpenChange={(open) => !open && setPendingDeleteId(null)}
        title="Delete this broadcast?"
        description="This announcement will be permanently removed."
        confirmLabel="Delete broadcast"
        onConfirm={() => pendingDeleteId
          ? handleDeleteAnnouncement(pendingDeleteId)
          : undefined}
      />
    </>
  )
}
