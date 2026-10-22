"use client"

import { type FormEvent, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Cake, CalendarDays, ChevronRight, CircleAlert, Fingerprint, Loader2, Mail, MoreHorizontal, Pencil, Phone, Plus, RotateCw, Save, Search, ShieldCheck, Trash2, UserMinus, UserPlus, Users, Wallet, X } from "lucide-react"
import { useAuth } from '@/components/auth-provider'
import { useToast } from '@/hooks/use-toast'
import { MembersLoading } from '@/components/ui/members-loading'
import { SkeletonRows } from '@/components/ui/dashboard-skeleton'
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

const localDateString = (d?: any) => {
  if (!d) return ''
  const dt = new Date(d)
  return [dt.getFullYear(), String(dt.getMonth() + 1).padStart(2, '0'), String(dt.getDate()).padStart(2, '0')].join('-')
}

export default function MembersPage() {
  const { user } = useAuth()
  const { toast } = useToast()
  const [members, setMembers] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [editingMember, setEditingMember] = useState<any>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [memberTypeFilter, setMemberTypeFilter] = useState("ALL")
  const [selectedMember, setSelectedMember] = useState<any>(null)
  const [memberPendingDelete, setMemberPendingDelete] = useState<any>(null)
  const [memberDetails, setMemberDetails] = useState<any>(null)
  const [loadingDetails, setLoadingDetails] = useState(false)

  // Per-member processing flags and dialog save state
  const [processing, setProcessing] = useState<Record<string, boolean>>({})
  const [isSaving, setIsSaving] = useState(false)

  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    idNumber: '',
    birthDate: '',
    memberType: 'STUDENT',
    roleName: 'Member' 
  })

  useEffect(() => { loadMembers() }, [])

  async function loadMembers(showLoading = true) {
    if (showLoading) {
      setLoading(true)
      setLoadError("")
    }
    try {
      const res = await fetch('/api/members')
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json.error || `Unable to load members (${res.status}).`)
      }
      setMembers(json.members || [])
    } catch (e) { 
      console.error("Failed to load members:", e)
      if (showLoading) {
        setLoadError(e instanceof Error ? e.message : "Unable to load members. Please try again.")
      }
    } finally {
      if (showLoading) setLoading(false)
    }
  }

  async function loadMemberDetails(memberId: string) {
    setLoadingDetails(true)
    try {
      // Fetch attendance records directly for this member
      const attendanceRes = await fetch(`/api/members/${memberId}`)
      const attendanceData = await attendanceRes.json()
      
      // Fetch contribution records directly for this member
      const contributionRes = await fetch(`/api/members/${memberId}/contributions`)
      const contributionData = await contributionRes.json()
      
      setMemberDetails({
        attendances: attendanceData.attendance || [],
        contributions: contributionData.contributions || []
      })
    } catch (e) {
      console.error("Failed to load member details:", e)
    } finally {
      setLoadingDetails(false)
    }
  }

  const handleMemberClick = (member: any) => {
    setSelectedMember(member)
    setMemberDetails(null)
    loadMemberDetails(member.id)
  }

  const openEditDialog = (member: any) => {
    setEditingMember(member)
    setSelectedMember(null)
    setFormData({
      fullName: member.fullName || '',
      email: member.email || '',
      phone: member.phone || '',
      idNumber: member.idNumber || '',
      birthDate: member.birthDate ? localDateString(member.birthDate) : '',
      memberType: member.memberType || 'STUDENT',
      roleName: typeof member.role === 'object' ? member.role?.name : (member.role || 'Member')
    })
    setIsDialogOpen(true)
  }

  // 🔹 QUICK PROMOTE/DEMOTE LOGIC
  async function toggleRole(member: any) {
    const currentRoleName = typeof member.role === 'object' ? member.role?.name : member.role
    const newRole = currentRoleName === "Leader" ? "Member" : "Leader"

    setProcessing(prev => ({ ...prev, [member.id]: true }))
    try {
      const res = await fetch(`/api/members/${member.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ roleName: newRole }),
      })
      if (res.ok) {
        await loadMembers(false)
        toast({
          title: newRole === "Leader" ? "Leader role assigned" : "Member role updated",
          description: `${member.fullName}'s role was updated successfully.`,
          variant: "success",
          duration: 3500,
        })
      } else {
        const err = await res.json().catch(() => null)
        toast({ title: "Unable to update role", description: err?.error || "Please try again.", variant: "destructive" })
      }
    } catch (e) {
      toast({ title: "Unable to update role", description: "Network error updating role.", variant: "destructive" })
    } finally {
      setProcessing(prev => ({ ...prev, [member.id]: false }))
    }
  }

  // 🔹 UPDATED DELETE: Now performs Soft Delete (Deactivation)
  async function handleDelete(id: string) {
    setProcessing(prev => ({ ...prev, [id]: true }))
    try {
      const res = await fetch(`/api/members/${id}`, { method: 'DELETE', credentials: 'include' })
      if (res.ok) {
        setSelectedMember((current: any) => current?.id === id ? null : current)
        await loadMembers(false)
        toast({
          title: "Member deactivated successfully",
          description: "The member is no longer in the active member list.",
          variant: "success",
          duration: 3500,
        })
      } else {
        const err = await res.json().catch(() => null)
        toast({ title: "Could not deactivate member", description: err?.error || "Please try again.", variant: "destructive" })
      }
    } catch (e) { 
      toast({ title: "Could not deactivate member", description: "A network error occurred.", variant: "destructive" })
    } finally {
      setProcessing(prev => ({ ...prev, [id]: false }))
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const method = editingMember ? 'PUT' : 'POST'
    const url = editingMember ? `/api/members/${editingMember.id}` : '/api/members'
    setIsSaving(true)
    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(formData),
      })
      if (res.ok) { 
        await loadMembers(false)
        setIsDialogOpen(false)
        toast({
          title: editingMember ? "Member updated successfully" : "Member added successfully",
          description: editingMember ? "Member details have been saved." : "The new member has been added.",
          variant: "success",
          duration: 3500,
        })
      } else {
        const err = await res.json().catch(() => null)
        toast({ title: "Unable to save member", description: err?.error || "Please try again.", variant: "destructive" })
      }
    } catch (e) {
      toast({ title: "Unable to save member", description: "A network error occurred.", variant: "destructive" })
    } finally { setIsSaving(false) }
  }

  const isAdmin =
    (typeof user?.role === "object" ? user.role?.name : user?.role) === "Admin"
  const filteredMembers = members
    .filter((member) => {
      const name = String(member.fullName || "").toLowerCase()
      const phone = String(member.phone || "").toLowerCase()
      const matchesSearch =
        name.includes(searchQuery.trim().toLowerCase()) ||
        phone.includes(searchQuery.trim().toLowerCase())
      return (
        matchesSearch &&
        (memberTypeFilter === "ALL" || member.memberType === memberTypeFilter)
      )
    })
    .sort((first, second) =>
      String(first.fullName || "").localeCompare(String(second.fullName || "")),
    )
  const groupedMembers = filteredMembers.reduce<Record<string, any[]>>(
    (groups, member) => {
      const firstLetter =
        String(member.fullName || "?").trim().charAt(0).toLocaleUpperCase() || "#"
      groups[firstLetter] = [...(groups[firstLetter] || []), member]
      return groups
    },
    {},
  )
  const memberFilters = [
    { value: "ALL", label: "All" },
    { value: "EMPLOYED", label: "Employed" },
    { value: "SELF_EMPLOYED", label: "Self-employed" },
    { value: "STUDENT", label: "Student" },
  ]
  const memberTypeLabel = (type?: string) =>
    type === "EMPLOYED"
      ? "Employed"
      : type === "SELF_EMPLOYED"
        ? "Self-employed"
        : "Student"
  const memberTypeClasses = (type?: string) =>
    type === "EMPLOYED"
      ? "bg-[#EEE8FA] text-[#5B3C99]"
      : type === "SELF_EMPLOYED"
        ? "bg-[#FCEBDD] text-[#8A461B]"
        : "bg-[#E5EFFA] text-[#315E91]"
  const memberInitials = (name?: string) =>
    name
      ?.trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part: string) => part[0]?.toLocaleUpperCase())
      .join("") || "?"
  const roleNameFor = (member: any) =>
    typeof member?.role === "object"
      ? member.role?.name || "Member"
      : member?.role || "Member"
  const openAddDialog = () => {
    setEditingMember(null)
    setFormData({
      fullName: "",
      email: "",
      phone: "",
      idNumber: "",
      birthDate: "",
      memberType: "STUDENT",
      roleName: "Member",
    })
    setIsDialogOpen(true)
  }
  const recordedAttendances = (memberDetails?.attendances || []).filter(
    (attendance: any) => attendance.status !== "Not recorded",
  )

  return (
    <div className="mx-auto min-h-[calc(100vh-7rem)] max-w-[480px] px-4 pb-[calc(8rem+env(safe-area-inset-bottom))] text-[#102F25]">
      <header className="relative isolate -mx-4 mb-5 overflow-hidden rounded-b-[30px] bg-gradient-to-br from-[#064B35] via-[#08734B] to-[#0A4E38] px-5 pb-6 pt-[calc(1.5rem+env(safe-area-inset-top))] text-white shadow-[0_12px_28px_rgba(5,84,59,.16)]">
        <img
          src="/uploads/pinter.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 -z-20 h-full w-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-gradient-to-r from-[#042B20]/85 via-[#064B35]/60 to-[#064B35]/25"
        />
        <div className="relative z-10 flex items-center gap-3.5">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-[19px] border border-white/50 bg-white/[0.09] text-white">
            <Users aria-hidden="true" className="h-8 w-8" />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[26px] font-extrabold leading-tight tracking-tight">
              Members
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-white/75">
              Our community, stronger together
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-white/10 bg-white/[0.13] px-3 py-2 text-xs font-extrabold text-white">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#83E7A7] shadow-[0_0_0_4px_rgba(131,231,167,.12)]" />
            {loading ? "Loading members" : `${members.length} active`}
          </span>
        </div>
      </header>

      <div className="sticky top-0 z-20 -mx-4 flex flex-col gap-3 bg-gradient-to-b from-[#E6F2E9] via-[#E6F2E9] to-[#E6F2E9]/95 px-4 pb-3 pt-1">
        <label className="flex min-h-[50px] items-center gap-2.5 rounded-full bg-white px-4 text-[#5F6F66] shadow-[0_2px_10px_rgba(15,42,30,.05)] focus-within:outline focus-within:outline-2 focus-within:outline-[#1F7A52]">
          <Search aria-hidden="true" className="h-5 w-5 shrink-0" />
          <Input
            type="search"
            placeholder="Search by name or phone"
            aria-label="Search members by name or phone"
            autoComplete="off"
            className="!h-11 !min-w-0 !border-0 !bg-transparent px-0 text-base text-[#0F2A1E] shadow-none placeholder:text-[#87938B] focus-visible:!ring-0 dark:!bg-transparent"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
          />
        </label>
        <div
          role="group"
          aria-label="Filter members by category"
          className="-mx-1 flex gap-2 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {memberFilters.map((filter) => {
            const isSelected = memberTypeFilter === filter.value
            return (
              <button
                key={filter.value}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setMemberTypeFilter(filter.value)}
                className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F7A52] ${
                  isSelected
                    ? "bg-[#17694A] text-white shadow-sm"
                    : "bg-white text-[#254536] hover:bg-[#F4F8F5]"
                }`}
              >
                {filter.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="mt-1 space-y-3">
        {loading ? (
          <MembersLoading />
        ) : loadError ? (
          <section
            role="alert"
            className="flex min-h-52 flex-col items-center justify-center rounded-[20px] border border-[#E4CBC7] bg-white px-5 py-8 text-center shadow-[0_2px_10px_rgba(15,42,30,.045)]"
          >
            <span className="grid size-12 place-items-center rounded-full bg-[#FFF0EE] text-[#A63F36]">
              <CircleAlert aria-hidden="true" className="size-6" />
            </span>
            <h2 className="mt-3 text-sm font-extrabold text-[#254536]">Members couldn’t be loaded</h2>
            <p className="mt-1 max-w-xs text-xs leading-5 text-[#718077]">{loadError}</p>
            <Button
              type="button"
              onClick={() => void loadMembers()}
              className="mt-4 min-h-11 rounded-full bg-[#17694A] px-5 font-bold text-white hover:bg-[#12583E]"
            >
              <RotateCw aria-hidden="true" className="mr-2 size-4" />
              Try again
            </Button>
          </section>
        ) : filteredMembers.length === 0 ? (
          <div className="rounded-[20px] border border-dashed border-[#C8D9CD] bg-white/80 px-5 py-10 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[#EAF4EC] text-[#41815F]">
              <Users aria-hidden="true" className="h-6 w-6" />
            </span>
            <p className="mt-3 text-sm font-bold text-[#254536]">
              {members.length === 0 ? "No members yet" : "No members found"}
            </p>
            <p className="mt-1 text-xs text-[#718077]">
              {members.length === 0
                ? "New members will appear here once they are added."
                : "Try a different name, phone number, or category."}
            </p>
            {members.length === 0 && isAdmin && (
              <Button
                type="button"
                onClick={openAddDialog}
                className="mt-4 min-h-11 rounded-full bg-[#17694A] px-5 font-bold text-white hover:bg-[#12583E]"
              >
                <Plus aria-hidden="true" className="mr-2 size-4" />
                Add first member
              </Button>
            )}
          </div>
        ) : (
          <div className="members-list-enter space-y-3">
          {Object.entries(groupedMembers).map(([letter, group]) => (
            <section key={letter} aria-label={`Members starting with ${letter}`}>
              <h2 className="mb-1.5 ml-1 mt-3 text-[13px] font-extrabold text-[#1F7A52]">
                {letter}
              </h2>
              <ul className="m-0 list-none rounded-[20px] bg-white px-3.5 shadow-[0_2px_10px_rgba(15,42,30,.045)]">
                {group.map((member, index) => {
                  const roleName =
                    typeof member.role === "object"
                      ? member.role?.name || "Member"
                      : member.role || "Member"
                  const isProtectedAdmin = roleName === "Admin"
                  const isLast = index === group.length - 1
                  return (
                    <li
                      key={member.id}
                      className={`flex min-h-[76px] items-center gap-2.5 py-2 ${
                        isLast ? "" : "border-b border-[#E8EEE9]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleMemberClick(member)}
                        aria-label={`View details for ${member.fullName}`}
                        className="flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F7A52]"
                      >
                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#17694A] text-sm font-extrabold text-white">
                          {memberInitials(member.fullName)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-bold text-[#0F2A1E]">
                            {member.fullName || "Unnamed member"}
                          </span>
                          <span className="mt-1 flex min-w-0 items-center gap-1.5">
                            <span
                              className={`max-w-[118px] truncate rounded-lg px-2 py-0.5 text-[10px] font-bold ${memberTypeClasses(member.memberType)}`}
                            >
                              {memberTypeLabel(member.memberType)}
                            </span>
                            <span className="truncate text-xs text-[#5F6F66]">
                              {member.phone || "No phone yet"}
                            </span>
                          </span>
                        </span>
                      </button>

                      {member.phone ? (
                        <a
                          href={`tel:${member.phone}`}
                          aria-label={`Call ${member.fullName}`}
                          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#E1F0E6] text-[#1F7A52] transition-colors hover:bg-[#D2E9D9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F7A52]"
                        >
                          <Phone aria-hidden="true" className="h-5 w-5" />
                        </a>
                      ) : (
                        <span className="h-11 w-11 shrink-0" aria-hidden="true" />
                      )}

                      {isAdmin ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`More actions for ${member.fullName}`}
                              className="h-10 w-9 shrink-0 rounded-full text-[#718077] hover:bg-[#F0F7F1] hover:text-[#17694A]"
                            >
                              <MoreHorizontal aria-hidden="true" className="h-5 w-5" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="end"
                            className="w-52 rounded-xl border-[#E3EBE5] bg-white p-1.5 text-[#173B2B] shadow-lg"
                          >
                            <DropdownMenuItem
                              disabled={!!processing[member.id] || isProtectedAdmin}
                              onSelect={() => void toggleRole(member)}
                              className="min-h-10 rounded-lg"
                            >
                              {roleName === "Leader" ? (
                                <UserMinus aria-hidden="true" className="h-4 w-4" />
                              ) : (
                                <UserPlus aria-hidden="true" className="h-4 w-4" />
                              )}
                              {roleName === "Leader" ? "Demote to member" : "Promote to leader"}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              disabled={isProtectedAdmin}
                              onSelect={() => openEditDialog(member)}
                              className="min-h-10 rounded-lg"
                            >
                              <Pencil aria-hidden="true" className="h-4 w-4" />
                              Edit member
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              variant="destructive"
                              disabled={!!processing[member.id] || isProtectedAdmin}
                              onSelect={() => setMemberPendingDelete(member)}
                              className="min-h-10 rounded-lg"
                            >
                              {processing[member.id] ? (
                                <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                              ) : (
                                <Trash2 aria-hidden="true" className="h-4 w-4" />
                              )}
                              Deactivate member
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleMemberClick(member)}
                          aria-label={`View details for ${member.fullName}`}
                          className="grid h-10 w-8 shrink-0 place-items-center text-[#718077] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F7A52]"
                        >
                          <ChevronRight aria-hidden="true" className="h-5 w-5" />
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
          </div>
        )}
      </div>

      {isAdmin && (
        <Button
          type="button"
          onClick={openAddDialog}
          aria-label="Add member"
          title="Add member"
          className="fixed bottom-[calc(6.2rem+env(safe-area-inset-bottom))] right-[max(1.25rem,calc(50%-13.75rem))] z-40 grid !size-[58px] !min-h-[58px] !min-w-[58px] place-items-center rounded-full bg-gradient-to-br from-[#16845A] to-[#07543B] !p-0 text-white shadow-[0_10px_24px_rgba(7,84,59,.32)] ring-4 ring-white/80 transition-all hover:-translate-y-0.5 hover:shadow-[0_13px_28px_rgba(7,84,59,.4)] active:scale-[.97]"
        >
          <Plus aria-hidden="true" className="size-7 stroke-[2.5]" />
        </Button>
      )}

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent
          showCloseButton={false}
          className="fixed left-1/2 top-auto bottom-0 flex max-h-[min(92dvh,780px)] w-full max-w-[480px] translate-x-[-50%] translate-y-0 flex-col gap-0 overflow-hidden rounded-t-[30px] rounded-b-none border-0 bg-[#FEFFFE] px-5 pb-[calc(.75rem+env(safe-area-inset-bottom))] pt-3 text-[#102F25] shadow-[0_-10px_30px_rgba(16,47,37,.14)] sm:top-1/2 sm:bottom-auto sm:max-h-[min(88dvh,780px)] sm:max-w-lg sm:translate-y-[-50%] sm:rounded-[28px] sm:border sm:p-6"
        >
          <div aria-hidden="true" className="mx-auto mb-4 h-1.5 w-11 shrink-0 rounded-full bg-[#D5DFD7] sm:hidden" />
          <DialogClose asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Close member form"
              className="absolute right-4 top-4 z-10 size-10 rounded-full bg-[#F1F7F2] text-[#315846] hover:bg-[#E4F1E7] hover:text-[#07543B]"
            >
              <X aria-hidden="true" className="size-5" />
            </Button>
          </DialogClose>
          <DialogHeader className="mb-5 shrink-0 pr-12 text-left">
            <div className="flex items-center gap-3">
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[#E4F4E9] text-[#08784F]">
                {editingMember ? (
                  <Pencil aria-hidden="true" className="size-5" />
                ) : (
                  <UserPlus aria-hidden="true" className="size-6" />
                )}
              </span>
              <div className="min-w-0">
                <DialogTitle className="text-[22px] font-extrabold tracking-tight text-[#07543B]">
                  {editingMember ? "Edit member" : "Add member"}
                </DialogTitle>
                <DialogDescription className="mt-1 text-[13px] text-[#687C73]">
                  {editingMember
                    ? "Update this member’s profile information."
                    : "Add someone to the choir community."}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pb-4 [scrollbar-width:thin]">
              <div className="space-y-1.5">
                <Label htmlFor="member-full-name" className="text-[13px] font-bold text-[#164A35]">
                  Full name <span className="text-[#B5473D]">*</span>
                </Label>
                <Input id="member-full-name" required value={formData.fullName} onChange={(e) => setFormData({...formData, fullName: e.target.value})} autoComplete="name" aria-required="true" className="h-[52px] rounded-[15px] border-[#D8E8DC] bg-[#F2F8F3] px-4 text-base text-[#102F25] placeholder:text-[#82948A] focus-visible:bg-white focus-visible:ring-[#16845A] dark:!bg-[#F2F8F3] dark:focus-visible:!bg-white" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="member-phone" className="text-[13px] font-bold text-[#164A35]">
                  Phone number <span className="font-medium text-[#82948A]">(Optional)</span>
                </Label>
                <Input id="member-phone" type="tel" value={formData.phone} onChange={(e) => setFormData({...formData, phone: e.target.value})} autoComplete="tel" placeholder="Enter phone number" className="h-[52px] rounded-[15px] border-[#D8E8DC] bg-[#F2F8F3] px-4 text-base text-[#102F25] placeholder:text-[#82948A] focus-visible:bg-white focus-visible:ring-[#16845A] dark:!bg-[#F2F8F3] dark:focus-visible:!bg-white" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="member-email" className="text-[13px] font-bold text-[#164A35]">
                  Email address <span className="font-medium text-[#82948A]">(Optional)</span>
                </Label>
                <Input id="member-email" type="email" value={formData.email} onChange={(e) => setFormData({...formData, email: e.target.value})} autoComplete="email" placeholder="Enter email address" className="h-[52px] rounded-[15px] border-[#D8E8DC] bg-[#F2F8F3] px-4 text-base text-[#102F25] placeholder:text-[#82948A] focus-visible:bg-white focus-visible:ring-[#16845A] dark:!bg-[#F2F8F3] dark:focus-visible:!bg-white" />
              </div>
              <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="member-role" className="text-[13px] font-bold text-[#164A35]">System role</Label>
                  <Select value={formData.roleName} onValueChange={(v) => setFormData({...formData, roleName: v})}>
                    <SelectTrigger id="member-role" className="h-[52px] rounded-[15px] border-[#D8E8DC] bg-[#F2F8F3] px-4 text-base text-[#102F25] focus:ring-[#16845A] dark:!bg-[#F2F8F3] dark:hover:!bg-[#F2F8F3]"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {isAdmin ? <SelectItem value="Admin">Admin</SelectItem> : null}
                      <SelectItem value="Leader">Leader</SelectItem>
                      <SelectItem value="Member">Member</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="member-category" className="text-[13px] font-bold text-[#164A35]">Category</Label>
                  <Select value={formData.memberType} onValueChange={(v) => setFormData({...formData, memberType: v})}>
                    <SelectTrigger id="member-category" className="h-[52px] rounded-[15px] border-[#D8E8DC] bg-[#F2F8F3] px-4 text-base text-[#102F25] focus:ring-[#16845A] dark:!bg-[#F2F8F3] dark:hover:!bg-[#F2F8F3]"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="STUDENT">Student</SelectItem>
                      <SelectItem value="EMPLOYED">Employed</SelectItem>
                      <SelectItem value="SELF_EMPLOYED">Self-employed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="member-id-number" className="text-[13px] font-bold text-[#164A35]">
                    ID number <span className="font-medium text-[#82948A]">(Optional)</span>
                  </Label>
                  <Input id="member-id-number" value={formData.idNumber} onChange={(e) => setFormData({...formData, idNumber: e.target.value})} autoComplete="off" placeholder="Enter ID number" className="h-[52px] rounded-[15px] border-[#D8E8DC] bg-[#F2F8F3] px-4 text-base text-[#102F25] placeholder:text-[#82948A] focus-visible:bg-white focus-visible:ring-[#16845A] dark:!bg-[#F2F8F3] dark:focus-visible:!bg-white" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="member-birth-date" className="text-[13px] font-bold text-[#164A35]">
                    Birth date <span className="font-medium text-[#82948A]">(Optional)</span>
                  </Label>
                  <Input id="member-birth-date" type="date" value={formData.birthDate} onChange={(e) => setFormData({...formData, birthDate: e.target.value})} className="h-[52px] rounded-[15px] border-[#D8E8DC] bg-[#F2F8F3] px-3 text-base text-[#102F25] focus-visible:bg-white focus-visible:ring-[#16845A] dark:!bg-[#F2F8F3] dark:focus-visible:!bg-white" />
                </div>
              </div>
            </div>
            <DialogFooter className="mt-1 shrink-0 border-t border-[#E5EEE7] bg-[#FEFFFE] pt-3 sm:flex-col">
              <Button type="submit" className="h-[54px] w-full rounded-[17px] bg-[#08784F] text-base font-extrabold text-white shadow-[0_5px_14px_rgba(8,120,79,.2)] hover:bg-[#07543B] focus-visible:ring-[#16845A]" disabled={isSaving}>
                {isSaving ? <Loader2 aria-hidden="true" className="size-5 animate-spin" /> : <Save aria-hidden="true" className="size-5" />}
                {isSaving ? "Saving…" : editingMember ? "Save changes" : "Save member"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Member Detail Modal */}
      <Dialog open={!!selectedMember} onOpenChange={(open) => !open && setSelectedMember(null)}>
        <DialogContent className="fixed left-1/2 top-auto bottom-0 flex max-h-[92dvh] w-full max-w-[480px] translate-x-[-50%] translate-y-0 flex-col gap-0 overflow-hidden rounded-t-[30px] rounded-b-none border-0 bg-[#F8FAF6] px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3 text-[#102F25] shadow-[0_-10px_30px_rgba(16,47,37,.12)] sm:top-1/2 sm:bottom-auto sm:max-w-2xl sm:translate-y-[-50%] sm:rounded-[28px] sm:border sm:bg-white sm:p-6">
          {selectedMember && (
            <>
              <div aria-hidden="true" className="mx-auto mb-4 h-1.5 w-11 shrink-0 rounded-full bg-[#D5DFD7] sm:hidden" />
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4">
              <DialogHeader className="mb-4 text-left">
                <div className="flex items-center gap-3">
                  <span className="grid h-14 w-14 shrink-0 place-items-center rounded-[19px] bg-gradient-to-br from-[#0C8558] to-[#064D37] text-base font-extrabold text-white shadow-[0_3px_7px_rgba(5,84,59,.12)]">
                    {memberInitials(selectedMember.fullName)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <DialogTitle className="truncate text-xl font-extrabold tracking-tight text-[#102F25]">
                      {selectedMember.fullName}
                    </DialogTitle>
                    <DialogDescription className="mt-1 text-xs text-[#687C73]">
                      Member profile and activity
                    </DialogDescription>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <Badge className={`rounded-lg border-0 px-2 py-1 text-[10px] font-bold ${memberTypeClasses(selectedMember.memberType)}`}>
                        {memberTypeLabel(selectedMember.memberType)}
                      </Badge>
                      <Badge className="rounded-lg border-0 bg-[#E4F4E9] px-2 py-1 text-[10px] font-bold text-[#07543B]">
                        <ShieldCheck aria-hidden="true" className="mr-1 h-3 w-3" />
                        {roleNameFor(selectedMember)}
                      </Badge>
                    </div>
                  </div>
                </div>
              </DialogHeader>

              <div className="mb-4 grid grid-cols-2 gap-2.5 rounded-[20px] border border-[#E7EEE9] bg-white p-3.5 sm:grid-cols-2">
                <div className="flex min-w-0 items-start gap-2.5 rounded-xl bg-[#F8FAF8] p-3">
                  <Phone aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#08784F]" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#819087]">Phone</p>
                    {selectedMember.phone ? (
                      <a href={`tel:${selectedMember.phone}`} className="mt-0.5 block truncate text-xs font-bold text-[#173B2B]">
                        {selectedMember.phone}
                      </a>
                    ) : (
                      <p className="mt-0.5 truncate text-xs font-semibold text-[#687C73]">Not provided</p>
                    )}
                  </div>
                </div>
                <div className="flex min-w-0 items-start gap-2.5 rounded-xl bg-[#F8FAF8] p-3">
                  <Mail aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#08784F]" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#819087]">Email</p>
                    <p className="mt-0.5 truncate text-xs font-bold text-[#173B2B]">{selectedMember.email || "Not provided"}</p>
                  </div>
                </div>
                <div className="flex min-w-0 items-start gap-2.5 rounded-xl bg-[#F8FAF8] p-3">
                  <Fingerprint aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#08784F]" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#819087]">ID number</p>
                    <p className="mt-0.5 truncate text-xs font-bold text-[#173B2B]">{selectedMember.idNumber || "Not provided"}</p>
                  </div>
                </div>
                <div className="flex min-w-0 items-start gap-2.5 rounded-xl bg-[#F8FAF8] p-3">
                  <Cake aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#08784F]" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#819087]">Birth date</p>
                    <p className="mt-0.5 truncate text-xs font-bold text-[#173B2B]">
                      {selectedMember.birthDate
                        ? new Date(selectedMember.birthDate).toLocaleDateString()
                        : "Not provided"}
                    </p>
                  </div>
                </div>
              </div>

              {loadingDetails ? (
                <div role="status" aria-label="Loading member history">
                  <span className="sr-only">Loading member history</span>
                  <SkeletonRows rows={2} />
                </div>
              ) : memberDetails ? (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-[18px] border border-[#E0ECE3] bg-white p-3.5">
                      <p className="text-[11px] font-semibold text-[#687C73]">Attendance rate</p>
                      <p className="mt-1 text-2xl font-extrabold text-[#08784F]">
                        {recordedAttendances.length > 0
                          ? Math.round((recordedAttendances.filter((attendance: any) => attendance.status === "Present").length / recordedAttendances.length) * 100)
                          : 0}%
                      </p>
                    </div>
                    <div className="rounded-[18px] border border-[#E0ECE3] bg-white p-3.5">
                      <p className="text-[11px] font-semibold text-[#687C73]">Total contributions</p>
                      <p className="mt-1 truncate text-xl font-extrabold text-[#08784F]">
                        {memberDetails.contributions.reduce((sum: number, contribution: any) => sum + (Number(contribution.amount) || 0), 0).toLocaleString()} RWF
                      </p>
                    </div>
                  </div>

                  <section className="rounded-[20px] border border-[#E7EEE9] bg-white p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#102F25]">
                        <CalendarDays aria-hidden="true" className="h-4 w-4 text-[#08784F]" />
                        Recent attendance
                      </h3>
                      <span className="text-[11px] font-semibold text-[#819087]">
                        {recordedAttendances.length} records
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {recordedAttendances.length > 0 ? (
                        recordedAttendances.map((attendance: any) => (
                          <div key={attendance.id} className="flex items-center justify-between gap-3 rounded-xl bg-[#F8FAF8] px-3 py-2.5">
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-[#173B2B]">{attendance.name}</p>
                              <p className="mt-0.5 text-[10px] text-[#718077]">{new Date(attendance.date).toLocaleDateString()}</p>
                            </div>
                            <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${attendance.status === "Present" ? "bg-[#E2F3E7] text-[#176B43]" : attendance.status === "Excused" ? "bg-[#E8F1FA] text-[#35648A]" : "bg-[#FCE9E7] text-[#A63F36]"}`}>
                              {attendance.status === "Present" ? "Present" : attendance.status === "Excused" ? "Excused" : attendance.status}
                            </span>
                          </div>
                        ))
                      ) : (
                        <p className="rounded-xl bg-[#F8FAF8] px-3 py-4 text-center text-xs text-[#718077]">No attendance records yet.</p>
                      )}
                    </div>
                  </section>

                  <section className="rounded-[20px] border border-[#E7EEE9] bg-white p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#102F25]">
                        <Wallet aria-hidden="true" className="h-4 w-4 text-[#08784F]" />
                        Contributions
                      </h3>
                      <span className="text-[11px] font-semibold text-[#819087]">
                        {memberDetails.contributions.length} records
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {memberDetails.contributions.length > 0 ? (
                        memberDetails.contributions.map((contribution: any) => (
                          <div key={contribution.id} className="flex items-center justify-between gap-3 rounded-xl bg-[#F8FAF8] px-3 py-2.5">
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-[#173B2B]">
                                {contribution.name}
                                {contribution.type && <span className="ml-1 font-medium text-[#718077]">({contribution.type})</span>}
                              </p>
                              <p className="mt-0.5 text-[10px] text-[#718077]">{new Date(contribution.date).toLocaleDateString()}</p>
                            </div>
                            <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${contribution.amount > 0 ? "bg-[#E2F3E7] text-[#176B43]" : "bg-[#F0F2F0] text-[#687C73]"}`}>
                              {contribution.amount > 0 ? `${Number(contribution.amount).toLocaleString()} RWF` : "Not contributed"}
                            </span>
                          </div>
                        ))
                      ) : (
                        <p className="rounded-xl bg-[#F8FAF8] px-3 py-4 text-center text-xs text-[#718077]">No contribution records yet.</p>
                      )}
                    </div>
                  </section>
                </div>
              ) : (
                <p className="rounded-[18px] bg-white px-4 py-8 text-center text-sm text-[#687C73]">Member history is unavailable right now.</p>
              )}
              </div>

              <DialogFooter className="mt-3 grid shrink-0 grid-cols-2 gap-2 border-t border-[#E3EBE5] bg-[#F8FAF6] pt-3 sm:flex-row sm:justify-between sm:bg-white">
                {isAdmin ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => openEditDialog(selectedMember)}
                      disabled={roleNameFor(selectedMember) === "Admin"}
                      className="min-h-12 rounded-2xl border-[#D9E5DC] bg-white font-bold text-[#17694A] hover:bg-[#F2F8F3]"
                    >
                      <Pencil aria-hidden="true" className="mr-2 h-4 w-4" />
                      Edit
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setMemberPendingDelete(selectedMember)}
                      disabled={!!processing[selectedMember.id] || roleNameFor(selectedMember) === "Admin"}
                      className="min-h-12 rounded-2xl border-[#F0D8D5] bg-white font-bold text-[#A63F36] hover:bg-[#FFF4F2]"
                    >
                      {processing[selectedMember.id] ? (
                        <Loader2 aria-hidden="true" className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 aria-hidden="true" className="mr-2 h-4 w-4" />
                      )}
                      Deactivate
                    </Button>
                  </>
                ) : (
                  <Button onClick={() => setSelectedMember(null)} variant="outline" className="col-span-2 min-h-12 rounded-2xl border-[#D9E5DC] bg-white font-bold text-[#17694A]">
                    Close
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!memberPendingDelete}
        onOpenChange={(open) => !open && setMemberPendingDelete(null)}
      >
        <DialogContent className="fixed left-1/2 top-auto bottom-0 w-full max-w-[480px] translate-x-[-50%] translate-y-0 gap-0 rounded-t-[30px] rounded-b-none border-0 bg-white px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-3 text-[#102F25] shadow-[0_-10px_30px_rgba(16,47,37,.12)] sm:top-1/2 sm:bottom-auto sm:max-w-md sm:translate-y-[-50%] sm:rounded-[28px] sm:border sm:p-6">
          <div aria-hidden="true" className="mx-auto mb-4 h-1.5 w-11 rounded-full bg-[#D5DFD7] sm:hidden" />
          <DialogHeader className="gap-2 text-left">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#FFF0EE] text-[#A63F36]">
              <Trash2 aria-hidden="true" className="h-5 w-5" />
            </span>
            <DialogTitle className="text-xl font-extrabold text-[#102F25]">
              Deactivate member?
            </DialogTitle>
            <DialogDescription className="text-sm leading-relaxed text-[#687C73]">
              {memberPendingDelete
                ? `${memberPendingDelete.fullName} will be removed from the active member list. Their attendance and contribution history will be kept.`
                : "This member will be removed from the active list. Their history will be kept."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-5 grid grid-cols-2 gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              onClick={() => setMemberPendingDelete(null)}
              className="min-h-12 rounded-2xl border-[#D9E5DC] bg-white font-bold text-[#385448] hover:bg-[#F2F8F3]"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!memberPendingDelete || !!processing[memberPendingDelete.id]}
              onClick={async () => {
                await handleDelete(memberPendingDelete.id)
                setMemberPendingDelete(null)
              }}
              className="min-h-12 rounded-2xl bg-[#A63F36] font-bold text-white hover:bg-[#8F332D] disabled:bg-[#C9A5A1]"
            >
              {memberPendingDelete && processing[memberPendingDelete.id] ? (
                <Loader2 aria-hidden="true" className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Trash2 aria-hidden="true" className="mr-2 h-4 w-4" />
              )}
              Deactivate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}