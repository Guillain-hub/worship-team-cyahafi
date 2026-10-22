"use client"

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { 
  Plus, Pencil, Search, Trash2, UserCheck,
  Loader2, Minus, History, ArrowDownRight,
  Wallet, FileText, CalendarDays, ChevronDown, ChevronRight,
  CalendarRange, CheckCircle2, CircleAlert, Clock, Users, Eye, EyeOff
} from 'lucide-react'
import { useAuth } from '@/components/auth-provider'
import { ConfirmActionDialog } from '@/components/ui/confirm-action-dialog'
import { DashboardSkeleton } from '@/components/ui/dashboard-skeleton'

export default function ContributionsLandingPage() {
  const { toast } = useToast()
  const router = useRouter()
  const { user, loading: authLoading } = useAuth()
  const userRole = typeof user?.role === 'object' ? user.role?.name : user?.role
  const isAdmin = userRole === 'Admin'

  const [loading, setLoading] = useState(true)
  const [events, setEvents] = useState<any[]>([])
  const [leaders, setLeaders] = useState<any[]>([])
  const [expenses, setExpenses] = useState<any[]>([]) 
  const [searchTerm, setSearchTerm] = useState('')
  const [showBalance, setShowBalance] = useState(false)
  
  // UI States
  const [showHistory, setShowHistory] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [expenseOpen, setExpenseOpen] = useState(false)
  const [assignEvent, setAssignEvent] = useState<any | null>(null)
  const [assignedLeaderId, setAssignedLeaderId] = useState('')
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear())
  const [editing, setEditing] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [isAssigningLeader, setIsAssigningLeader] = useState(false)
  
  // Form States
  const [currentEvent, setCurrentEvent] = useState<any>({ id: '', name: '', type: 'MONTHLY', date: '' })
  const [customType, setCustomType] = useState('')
  const [expenseForm, setExpenseForm] = useState({ id: '', reason: '', amount: 0, date: '' })
  const [expenseEditing, setExpenseEditing] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<{ kind: 'usage' | 'event'; id: string; label: string } | null>(null)

  const localDateString = (d?: any) => {
    if (!d) return ''
    const dt = new Date(d)
    return [dt.getFullYear(), String(dt.getMonth() + 1).padStart(2, '0'), String(dt.getDate()).padStart(2, '0')].join('-')
  }

  async function load(showLoading = true) {
    if (showLoading) setLoading(true)
    try {
      const [res, expRes, membersRes] = await Promise.all([
        fetch('/api/contributions'),
        fetch('/api/expenses'),
        isAdmin ? fetch('/api/members') : Promise.resolve(null),
      ])
      const [json, expJson, membersJson] = await Promise.all([
        res.json(),
        expRes.json(),
        membersRes?.json() ?? Promise.resolve(null),
      ])
      if (!res.ok) {
        throw new Error([json.error, json.details].filter(Boolean).join(': ') || `Request failed (${res.status})`)
      }
      setEvents(json.events || [])
      if (!expRes.ok) throw new Error(expJson.error || `Unable to fetch usage records (${expRes.status})`)
      setExpenses(expJson.expenses || [])
      if (isAdmin) {
        if (!membersRes || !membersRes.ok) throw new Error(membersJson?.error || `Unable to fetch leaders (${membersRes?.status ?? 'unknown'})`)
        setLeaders((membersJson.members || []).filter((member: any) => {
          const role = typeof member.role === 'object' ? member.role?.name : member.role
          return role === 'Leader'
        }))
      }
    } catch (e) {
      console.error('Unable to load contribution data:', e)
      toast({
        title: 'Unable to load contributions',
        description: e instanceof Error ? e.message : 'Please try again.',
        variant: 'destructive',
      })
    } finally {
      if (showLoading) setLoading(false)
    }
  }

  useEffect(() => {
    if (!authLoading) load()
  }, [authLoading, isAdmin])

  const handleAssignLeader = async () => {
    if (!assignEvent || isAssigningLeader) return
    setIsAssigningLeader(true)
    try {
      const response = await fetch(`/api/contributions/${assignEvent.id}/assign`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignedLeaderId: assignedLeaderId || null }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error([result.error, result.details].filter(Boolean).join(': ') || `Unable to assign leader (${response.status})`)
      }
      setAssignEvent(null)
      toast({ title: assignedLeaderId ? 'Leader assigned' : 'Leader assignment removed' })
      await load(false)
    } catch (error) {
      console.error('Failed to assign contribution leader:', error)
      toast({
        title: 'Unable to assign leader',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      })
    } finally {
      setIsAssigningLeader(false)
    }
  }

  const grossCollection = events.reduce((acc, ev) => acc + (ev.actualTotal || 0), 0)
  const totalExpenses = expenses.reduce((acc, expense) => acc + (expense.amount || 0), 0)
  const netBalance = grossCollection - totalExpenses
  const availableYears = Array.from(new Set([
    new Date().getFullYear(),
    ...events
      .filter((event) => event.name !== '_internal_usage' && event.date)
      .map((event) => new Date(event.date).getFullYear())
      .filter(Number.isFinite),
  ])).sort((a, b) => b - a)
  const visibleEvents = events
    .filter((event) => event.name !== '_internal_usage' && event.date)
    .filter((event) => new Date(event.date).getFullYear() === selectedYear)
    .filter((event) => `${event.name} ${event.type}`.toLowerCase().includes(searchTerm.toLowerCase()))
  const selectedYearTotal = visibleEvents.reduce((sum, event) => sum + (Number(event.actualTotal) || 0), 0)

  if (loading) {
    return (
      <div className="py-4">
        <DashboardSkeleton message="Loading contributions" cards={3} rows={3} />
      </div>
    )
  }

  const handleRecordUsage = async () => {
    if (expenseForm.amount <= 0 || !expenseForm.reason) {
      return toast({ title: "Details required", description: "Enter amount and reason" })
    }
    setIsProcessing(true)
    try {
      // Find or create 'System_Internal' event just for database compatibility
      // We keep this hidden from the user interface
      let eventIdToUse: string | undefined = undefined
      const internalEvent = events.find(ev => ev.name === '_internal_usage')
      
      if (internalEvent) {
        eventIdToUse = internalEvent.id
      } else {
        const createRes = await fetch('/api/contributions', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: '_internal_usage', date: new Date().toISOString(), type: 'OTHER' })
        })
        const createJson = await createRes.json().catch(() => ({}))
        eventIdToUse = createJson.event?.id
      }

      let res
      if (expenseEditing && expenseForm.id) {
        // Edit existing expense
        res = await fetch(`/api/expenses/${expenseForm.id}`, {
          method: 'PATCH',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ amount: expenseForm.amount, reason: expenseForm.reason, date: expenseForm.date || new Date().toISOString() })
        })
      } else {
        res = await fetch('/api/expenses', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            eventId: eventIdToUse, 
            amount: expenseForm.amount, 
            reason: expenseForm.reason,
            recipient: 'N/A' 
          })
        })
      }

      console.log('Record usage response:', { status: res.status, ok: res.ok })
      const responseData = await res.json().catch(() => ({}))
      console.log('Record usage response data:', responseData)

      if (!res.ok) {
        throw new Error(responseData.error || 'Failed to save')
      }
      
      toast({ title: expenseEditing ? 'Usage Updated' : 'Usage Recorded' })
      setExpenseOpen(false)
      setExpenseEditing(false)
      setExpenseForm({ id: '', reason: '', amount: 0, date: '' })
      void load(false)
    } catch (e) {
      console.error('Record usage error:', e)
      toast({ title: "Unable to save", variant: "destructive", description: "Please check your information and try again" })
    } finally { setIsProcessing(false) }
  }

  const deleteExpense = async (id: string) => {
    try {
      const res = await fetch(`/api/expenses/${id}`, { method: 'DELETE', credentials: 'include' })
      console.log('Delete response:', { status: res.status, ok: res.ok })
      
      const responseData = await res.json().catch(() => ({}))
      console.log('Delete response data:', responseData)
      
      if (!res.ok) {
        throw new Error(responseData.error || 'Failed to delete')
      }
      
      toast({ title: 'Usage record deleted' })
      setPendingDelete(null)
      void load(false)
    } catch (err) { 
      console.error('Delete error:', err)
      toast({ title: 'Unable to delete', variant: 'destructive', description: 'Please try again' }) 
    }
  }

  const startEditExpense = (e: React.MouseEvent, ex: any) => {
    e.stopPropagation()
    setExpenseEditing(true)
    setExpenseForm({ 
      id: ex.id, 
      reason: ex.reason, 
      amount: ex.amount || 0, 
      date: ex.date ? localDateString(ex.date) : '' 
    })
    setExpenseOpen(true)
  }

  const handleSaveEvent = async () => {
    if (!currentEvent.name) return toast({ title: 'Name required' })
    setIsProcessing(true)
    try {
      const method = editing ? 'PATCH' : 'POST'
      const url = editing ? `/api/contributions/${currentEvent.id}` : '/api/contributions'
      const res = await fetch(url, {
        method,
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: currentEvent.name,
          date: currentEvent.date || new Date().toISOString(),
          type: currentEvent.type === 'OTHER' ? (customType || 'OTHER') : (currentEvent.type || 'MONTHLY')
        })
      })
      
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}))
        throw new Error(errorData.error || 'Failed to save')
      }
      
      toast({
        title: editing ? 'Event updated successfully' : 'Event created successfully',
        description: editing ? 'Your contribution event has been updated.' : 'Your contribution event is ready.',
        variant: 'success',
        duration: 3500,
      })
      setFormOpen(false)
      setEditing(false)
      setCustomType('')
      setCurrentEvent({ id: '', name: '', type: 'MONTHLY', date: '' })
      void load(false)
    } catch (e) {
      console.error('Save event error:', e)
      toast({ title: 'Unable to save event', variant: 'destructive', description: 'Please check your information and try again' })
    } finally { setIsProcessing(false) }
  }

  const deleteEvent = async (id: string) => {
    try {
      const res = await fetch(`/api/contributions/${id}`, { method: 'DELETE', credentials: 'include' })
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}))
        throw new Error(errorData.error || 'Failed to delete')
      }
      toast({ title: 'Event deleted' })
      setPendingDelete(null)
      void load(false)
    } catch (err) {
      console.error('Delete event error:', err)
      toast({ title: 'Unable to delete event', variant: 'destructive', description: 'Please try again' })
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-1 pb-5 pt-3 text-[#103D33] sm:space-y-7 sm:pt-5">
      <section aria-label="Contribution balance" className="relative isolate flex min-h-[136px] items-center gap-4 overflow-hidden rounded-[24px] bg-[#063D20] px-5 py-5 text-white shadow-[0_8px_22px_rgba(5,84,59,.12)] sm:px-6">
        <img src="/uploads/cross%20in%20green1.jpg" alt="" aria-hidden="true" className="absolute inset-0 z-0 size-full object-cover object-[center_42%]" />
        <span aria-hidden="true" className="absolute inset-0 z-10 bg-gradient-to-r from-[#032D17]/90 via-[#064B25]/78 to-[#053A1E]/55" />
        <span className="relative z-20 grid size-11 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/10 text-white backdrop-blur-sm">
          <Wallet aria-hidden="true" className="size-5" />
        </span>
        <div className="relative z-20 min-w-0 flex-1">
          <p className="text-sm font-medium text-white/75">Available Balance</p>
          <p className="mt-1 break-words text-xl font-extrabold tracking-tight sm:text-2xl">
            {showBalance ? `RWF ${netBalance.toLocaleString()}` : '••••••••'}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={showBalance ? 'Hide balance' : 'Show balance'}
          aria-pressed={showBalance}
          onClick={() => setShowBalance((shown) => !shown)}
          className="relative z-20 size-11 shrink-0 rounded-xl border border-white/15 bg-white/10 text-white hover:bg-white/10 hover:text-white active:bg-white/10 active:text-white focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#07543B]"
        >
          {showBalance
            ? <EyeOff aria-hidden="true" className="size-5" />
            : <Eye aria-hidden="true" className="size-5" />}
        </Button>
      </section>

      <section aria-label="Contribution actions" className={`grid gap-3 ${isAdmin ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {isAdmin && <Button
          type="button"
          variant="ghost"
          style={{ backgroundColor: '#08764F', color: '#FFFFFF' }}
          className="h-auto min-h-[76px] justify-start gap-3 whitespace-normal rounded-2xl border border-[#08764F] bg-[#08764F] px-4 py-3 text-left text-white shadow-[0_6px_16px_rgba(8,118,79,.16)] hover:bg-[#08764F] hover:text-white active:bg-[#08764F] active:text-white focus-visible:ring-2 focus-visible:ring-[#16845A] focus-visible:ring-offset-2"
          onClick={() => { setExpenseEditing(false); setExpenseForm({ id: '', reason: '', amount: 0, date: '' }); setExpenseOpen(true) }}
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/15">
            <Minus aria-hidden="true" className="size-5" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-bold">New Usage</span>
            <span className="mt-0.5 block text-xs font-medium text-white/75">Record a deduction</span>
          </span>
        </Button>}
        <Button
          type="button"
          variant="ghost"
          style={{ backgroundColor: '#FFFFFF', color: '#173D2F' }}
          className="h-auto min-h-[76px] justify-start gap-3 whitespace-normal rounded-2xl border border-[#E0EAE3] bg-white px-4 py-3 text-left text-[#173D2F] shadow-[0_3px_12px_rgba(16,61,51,.045)] hover:border-[#E0EAE3] hover:bg-white hover:text-[#173D2F] active:border-[#E0EAE3] active:bg-white active:text-[#173D2F] focus-visible:ring-2 focus-visible:ring-[#16845A] focus-visible:ring-offset-2"
          onClick={() => setShowHistory((shown) => !shown)}
          aria-expanded={showHistory}
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#E8F5EC] text-[#08764F]">
            <History aria-hidden="true" className="size-5" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-bold">{showHistory ? 'Hide history' : 'History'}</span>
            <span className="mt-0.5 block text-xs font-medium text-[#6B7F73]">View usage records</span>
          </span>
        </Button>
      </section>

        {showHistory && (
          <section aria-label="Usage history" className="overflow-hidden rounded-2xl border border-[#E0EAE3] bg-white shadow-[0_5px_18px_rgba(16,61,51,.045)]">
            <div className="flex items-center justify-between border-b border-[#EAF0EB] px-4 py-3.5">
              <div>
                <h2 className="text-sm font-bold text-[#173D2F]">Usage history</h2>
                <p className="mt-0.5 text-xs text-[#718278]">{expenses.length} {expenses.length === 1 ? 'record' : 'records'}</p>
              </div>
              <History aria-hidden="true" className="size-5 text-[#16845A]" />
            </div>
            <div className="space-y-2.5 p-3 sm:p-4">
                {expenses.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#D9E6DC] px-4 py-8 text-center text-sm text-[#718278]">No usage records found</p>
                ) : expenses.map((ex) => (
                  <article key={ex.id} className="flex min-w-0 flex-col gap-2 rounded-xl border border-[#E9F0EA] bg-[#FCFEFC] px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-[#FFF0EF] text-[#A9473E]">
                        <ArrowDownRight aria-hidden="true" className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="break-words text-sm font-semibold text-[#173D2F]">{ex.reason}</p>
                        <p className="mt-1 flex items-center gap-1 text-xs text-[#718278]">
                          <Clock aria-hidden="true" className="size-3.5 shrink-0" />
                          {new Date(ex.date || Date.now()).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                    <div className="flex w-full min-w-0 items-center justify-between gap-1.5 sm:w-auto sm:shrink-0 sm:justify-end">
                      <span className="whitespace-nowrap text-sm font-bold text-[#A9473E]">−{ex.amount?.toLocaleString()} RWF</span>
                      {isAdmin && <div className="flex items-center">
                        <Button type="button" variant="ghost" size="icon" className="size-10 rounded-xl text-[#49675C] hover:bg-transparent hover:text-[#49675C] active:bg-transparent active:text-[#49675C] focus-visible:ring-2 focus-visible:ring-[#16845A]" aria-label="Edit usage record" onClick={(e) => startEditExpense(e, ex)}><Pencil aria-hidden="true" className="size-4" /></Button>
                        <Button type="button" variant="ghost" size="icon" className="size-10 rounded-xl text-[#A9473E] hover:bg-transparent hover:text-[#A9473E] active:bg-transparent active:text-[#A9473E] focus-visible:ring-2 focus-visible:ring-[#A9473E]" aria-label="Delete usage record" onClick={(e) => { e.stopPropagation(); setPendingDelete({ kind: 'usage', id: ex.id, label: ex.reason }) }}><Trash2 aria-hidden="true" className="size-4" /></Button>
                      </div>}
                    </div>
                  </article>
                ))}
            </div>
          </section>
        )}

      <section aria-labelledby="monthly-contributions-heading" className="space-y-4">
        <div className="flex flex-col gap-4 px-0.5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[.16em] text-[#16845A]">Collections</p>
            <h2 id="monthly-contributions-heading" className="mt-1 text-xl font-extrabold tracking-tight text-[#173D2F] sm:text-2xl">Monthly Contributions</h2>
            <p className="mt-1 text-[13px] text-[#718278]">Review collection events and member payments.</p>
          </div>
          <div className={`grid gap-2 sm:flex sm:shrink-0 sm:items-center ${isAdmin ? 'grid-cols-[minmax(0,1fr)_auto]' : 'grid-cols-1'}`}>
            <label className="relative flex h-11 min-w-0 items-center rounded-xl border border-[#DDE9E0] bg-white px-3 text-[#18314A] shadow-sm transition focus-within:border-[#16845A] focus-within:ring-2 focus-within:ring-[#16845A]/20 sm:min-w-[112px]">
              <CalendarRange aria-hidden="true" className="mr-2 size-4 shrink-0 text-[#16845A]" />
              <select
                value={selectedYear}
                onChange={(event) => setSelectedYear(Number(event.target.value))}
                aria-label="Select contribution year"
                className="h-full w-full appearance-none bg-transparent pr-5 text-sm font-bold outline-none"
              >
                {availableYears.map((year) => <option key={year} value={year}>{year}</option>)}
              </select>
              <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3" size={17} />
            </label>
            {isAdmin && <Button
              type="button"
              size="sm"
              onClick={() => { setEditing(false); setCurrentEvent({ id: '', name: '', type: 'MONTHLY', date: '' }); setFormOpen(true) }}
              className="h-11 rounded-xl bg-[#08764F] px-4 font-bold text-white shadow-sm hover:bg-[#08764F] hover:text-white active:bg-[#08764F] active:text-white focus-visible:ring-2 focus-visible:ring-[#16845A] focus-visible:ring-offset-2"
            >
              <Plus aria-hidden="true" className="mr-1.5 size-4" /> New Event
            </Button>}
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex flex-col gap-3 rounded-2xl border border-[#E0EAE3] bg-white p-4 shadow-[0_3px_12px_rgba(16,61,51,.035)] sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-bold text-[#173D2F]">{selectedYear} collection activity</p>
              <p className="mt-1 text-xs text-[#718278]">
                {visibleEvents.length} matching {visibleEvents.length === 1 ? 'event' : 'events'} · RWF {selectedYearTotal.toLocaleString()} collected
              </p>
            </div>
            <div className="relative w-full sm:max-w-[300px]">
              <Search aria-hidden="true" className="absolute left-3.5 top-1/2 z-10 size-4 -translate-y-1/2 text-[#718278]" />
              <Input
                placeholder="Search collections"
                aria-label="Search collections"
                style={{ backgroundColor: '#FFFFFF' }}
                className="h-11 rounded-xl border-[#E0EAE3] bg-white dark:!bg-white pl-10 text-sm placeholder:text-[#829188] focus-visible:border-[#16845A] focus-visible:ring-[#16845A]/25"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-col gap-3">
            {visibleEvents.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D5E3D9] bg-white px-4 py-10 text-center text-[#718278]">
                <CalendarDays aria-hidden="true" className="mx-auto size-9 text-[#16845A]" />
                <p className="mt-3 text-sm font-bold text-[#173D2F]">
                  {loading ? 'Loading contribution events...' : 'No contribution events found'}
                </p>
                <p className="mt-1 text-sm">
                  {searchTerm ? 'Try another search term.' : `There are no events for ${selectedYear}.`}
                </p>
              </div>
            ) : visibleEvents.map((event) => {
              const status = event.locked ? 'Completed' : event.totalContributors > 0 ? 'Partial' : 'Not Paid'
              const statusStyle = event.locked
                ? 'bg-[#E2F4E8] text-[#17694A]'
                : 'bg-[#FFF4DD] text-[#946000]'

              return (
                <article key={event.id} className="overflow-hidden rounded-2xl border border-[#E0EAE3] bg-white shadow-[0_4px_14px_rgba(16,61,51,.04)]">
                  <button
                    type="button"
                    onClick={() => router.push(`/dashboard/contributions/${event.id}`)}
                    className="group flex w-full min-w-0 items-start gap-3 p-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#16845A] sm:items-center sm:gap-4 sm:p-4"
                  >
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#E8F5EC] text-[#08764F] sm:size-12">
                      <CalendarDays aria-hidden="true" className="size-5 sm:size-[22px]" strokeWidth={2} />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <span className="line-clamp-2 break-words text-sm font-bold leading-snug text-[#173D2F] sm:text-[15px]">{event.name}</span>
                      <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-[#718278]">
                        <span>{new Date(event.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                        <span aria-hidden="true" className="text-[#B6C4BA]">·</span>
                        <span>{event.type}</span>
                        <span aria-hidden="true" className="text-[#B6C4BA]">·</span>
                        <span className="inline-flex items-center gap-1"><Users aria-hidden="true" className="size-3.5" />{event.totalContributors || 0} paid</span>
                      </span>
                      {event.assignedLeader && <span className="truncate text-xs font-medium text-[#16845A]">Leader: {event.assignedLeader.fullName}</span>}
                    </span>
                    <span className="flex max-w-[38%] shrink-0 flex-col items-end gap-2 sm:max-w-none">
                      <span className="break-words text-right text-xs font-extrabold leading-tight tracking-tight text-[#173D2F] sm:text-base">RWF {(Number(event.actualTotal) || 0).toLocaleString()}</span>
                      <span className={`inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold ${statusStyle}`}>
                        {event.locked ? <CheckCircle2 aria-hidden="true" className="size-3.5" /> : <CircleAlert aria-hidden="true" className="size-3.5" />}
                        {status}
                      </span>
                    </span>
                    <ChevronRight aria-hidden="true" className="mt-3 size-4 shrink-0 text-[#9AAA9F] sm:mt-0" />
                  </button>
                  {isAdmin && <div className="flex items-center justify-between border-t border-[#EDF2EE] bg-[#FCFEFC] px-3 py-1.5">
                    <span className="text-[11px] font-medium text-[#718278]">Event actions</span>
                    <div className="flex items-center gap-0.5">
                      <Button type="button" variant="ghost" style={{ backgroundColor: 'transparent', color: '#17694A' }} className="h-10 gap-2 rounded-xl px-3 text-xs font-semibold text-[#17694A] hover:bg-transparent hover:text-[#17694A] active:bg-transparent active:text-[#17694A] focus-visible:ring-2 focus-visible:ring-[#16845A]" aria-label={`Assign leader for ${event.name}`} onClick={() => { setAssignEvent(event); setAssignedLeaderId(event.assignedLeaderId || '') }}>
                        <UserCheck aria-hidden="true" className="size-4" />
                        <span>Assign leader</span>
                      </Button>
                      <Button type="button" variant="ghost" size="icon" style={{ backgroundColor: 'transparent', color: '#49675C' }} className="size-10 rounded-xl text-[#49675C] hover:bg-transparent hover:text-[#49675C] active:bg-transparent active:text-[#49675C] focus-visible:ring-2 focus-visible:ring-[#16845A]" aria-label={`Edit ${event.name}`} onClick={() => { setEditing(true); setCurrentEvent(event); setFormOpen(true) }}><Pencil aria-hidden="true" className="size-4" /></Button>
                      <Button type="button" variant="ghost" size="icon" style={{ backgroundColor: 'transparent', color: '#A9473E' }} className="size-10 rounded-xl text-[#A9473E] hover:bg-transparent hover:text-[#A9473E] active:bg-transparent active:text-[#A9473E] focus-visible:ring-2 focus-visible:ring-[#A9473E]" aria-label={`Delete ${event.name}`} onClick={(e) => { e.stopPropagation(); setPendingDelete({ kind: 'event', id: event.id, label: event.name }) }}><Trash2 aria-hidden="true" className="size-4" /></Button>
                    </div>
                  </div>}
                </article>
              )
            })}
          </div>
        </div>

        <p className="px-1 pt-1 text-xs text-[#718278]">
          Showing {visibleEvents.length} {visibleEvents.length === 1 ? 'event' : 'events'} for <strong className="font-semibold text-[#49675C]">{selectedYear}</strong>. Select a collection to view member payments.
        </p>
      </section>

      <Dialog open={isAdmin && !!assignEvent} onOpenChange={(open) => { if (!open && !isAssigningLeader) setAssignEvent(null) }}>
        <DialogContent closeButtonClassName="hover:bg-transparent hover:text-[#49675C] active:bg-transparent active:text-[#49675C]" className="max-h-[min(90dvh,720px)] overflow-y-auto rounded-[26px] border-[#DDE9E0] bg-[#F8FBF9] p-0 shadow-[0_24px_70px_rgba(16,61,51,.2)] sm:max-w-[460px]">
          <DialogHeader className="border-b border-[#E5EEE7] px-5 pb-5 pt-6 text-left sm:px-6">
            <span className="mb-3 grid size-11 place-items-center rounded-xl bg-[#E4F3E8] text-[#08764F]">
              <UserCheck aria-hidden="true" className="size-5" />
            </span>
            <DialogTitle className="text-xl font-extrabold tracking-tight text-[#173D2F]">Assign contribution leader</DialogTitle>
            <DialogDescription className="text-sm leading-relaxed text-[#718278]">
              Choose the leader who will record and update payments for this event.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 px-5 py-5 sm:px-6">
            <div className="rounded-2xl border border-[#E2ECE4] bg-white p-4 shadow-[0_2px_8px_rgba(16,61,51,.025)]">
              <p className="text-[11px] font-bold uppercase tracking-[.12em] text-[#718278]">Contribution event</p>
              <p className="mt-1 break-words text-sm font-bold text-[#173D2F]">{assignEvent?.name}</p>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-[#49675C]">Leader</label>
              <Select value={assignedLeaderId || 'unassigned'} onValueChange={(value) => setAssignedLeaderId(value === 'unassigned' ? '' : value)}>
                <SelectTrigger className="h-12 rounded-xl border-[#DDE9E0] bg-white text-sm focus:ring-[#16845A]/30"><SelectValue placeholder="Choose a leader" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="unassigned">No leader assigned</SelectItem>
                  {leaders.map((leader) => <SelectItem key={leader.id} value={leader.id}>{leader.fullName}</SelectItem>)}
                </SelectContent>
              </Select>
              <p className="text-xs leading-relaxed text-[#718278]">Only you and the assigned leader can record payments for this event.</p>
            </div>
          </div>
          <DialogFooter className="border-t border-[#E5EEE7] bg-white/70 px-5 py-4 sm:px-6">
            <Button type="button" variant="ghost" className="h-11 rounded-xl text-[#49675C] hover:bg-transparent hover:text-[#49675C] active:bg-transparent active:text-[#49675C]" onClick={() => setAssignEvent(null)} disabled={isAssigningLeader}>Cancel</Button>
            <Button type="button" className="h-11 rounded-xl bg-[#08764F] px-5 font-bold text-white hover:bg-[#08764F] hover:text-white active:bg-[#08764F] active:text-white focus-visible:ring-[#16845A]" onClick={handleAssignLeader} disabled={isAssigningLeader}>
              {isAssigningLeader && <Loader2 className="mr-2 size-4 animate-spin" />}
              Save assignment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG: NEW EVENT */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent
          overlayClassName="bg-black/45 supports-[backdrop-filter]:backdrop-blur-[2px]"
          closeButtonClassName="top-4 right-4 grid size-10 place-items-center rounded-xl border border-[#DDE9E0] bg-white text-[#49675C] opacity-100 hover:bg-white hover:text-[#49675C] active:bg-white active:text-[#49675C] focus-visible:ring-2 focus-visible:ring-[#16845A]"
          className="max-h-[calc(100dvh-1rem)] overflow-y-auto rounded-[24px] border border-[#DDE9E0] bg-[#F8FBF9] p-0 shadow-[0_20px_60px_rgba(16,61,51,.2)] sm:max-h-[min(90dvh,720px)] sm:max-w-[520px]"
        >
          <DialogHeader className="border-b border-[#E5EEE7] px-5 pb-5 pt-6 pr-16 text-left sm:px-6 sm:pr-16">
            <span className="mb-3 grid size-11 place-items-center rounded-xl bg-[#E4F3E8] text-[#08764F]">
              <CalendarDays aria-hidden="true" className="size-5" />
            </span>
            <DialogTitle className="text-xl font-extrabold tracking-tight text-[#173D2F]">{editing ? 'Edit contribution event' : 'New contribution event'}</DialogTitle>
            <DialogDescription className="text-sm leading-relaxed text-[#718278]">Add the event details for your contribution collection.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 px-5 py-5 sm:px-6">
            <div className="space-y-2">
              <label htmlFor="contribution-event-name" className="text-xs font-bold text-[#49675C]">Event name <span className="text-[#A9473E]">*</span></label>
              <Input id="contribution-event-name" value={currentEvent.name} onChange={(e) => setCurrentEvent({...currentEvent, name: e.target.value})} className="h-12 rounded-xl border-[#DDE9E0] bg-white text-sm focus-visible:border-[#16845A] focus-visible:ring-[#16845A]/25" />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label htmlFor="contribution-event-date" className="text-xs font-bold text-[#49675C]">Date</label>
                <Input id="contribution-event-date" type="date" value={currentEvent.date ? localDateString(currentEvent.date) : ''} onChange={(e) => setCurrentEvent({...currentEvent, date: e.target.value})} className="h-12 min-w-0 rounded-xl border-[#DDE9E0] bg-white text-sm focus-visible:border-[#16845A] focus-visible:ring-[#16845A]/25" />
              </div>
              <div className="space-y-2">
                <label htmlFor="contribution-event-type" className="text-xs font-bold text-[#49675C]">Type</label>
                <Select value={currentEvent.type} onValueChange={(v) => {
                  setCurrentEvent({...currentEvent, type: v})
                  if (v !== 'OTHER') setCustomType('')
                }}>
                  <SelectTrigger id="contribution-event-type" className="h-12 rounded-xl border-[#DDE9E0] bg-white text-sm focus:ring-[#16845A]/30"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MONTHLY">Monthly</SelectItem>
                    <SelectItem value="ONE_OFF">One-off</SelectItem>
                    <SelectItem value="WEDDING">Wedding</SelectItem>
                    <SelectItem value="CONDOLENCE">Condolence</SelectItem>
                    <SelectItem value="HEALTH_SUPPORT">Health Support</SelectItem>
                    <SelectItem value="OTHER">Other (custom)</SelectItem>
                  </SelectContent>
                </Select>

                {currentEvent.type === 'OTHER' && (
                  <div className="space-y-2 pt-2">
                    <label htmlFor="contribution-event-custom-type" className="text-xs font-bold text-[#49675C]">Custom type</label>
                    <Input id="contribution-event-custom-type" placeholder="Enter custom contribution type" value={customType} onChange={(e) => setCustomType(e.target.value)} className="h-12 rounded-xl border-[#DDE9E0] bg-white text-sm focus-visible:border-[#16845A] focus-visible:ring-[#16845A]/25" />
                  </div>
                )}
              </div>
            </div>
          </div>
          <DialogFooter className="flex-col-reverse gap-2 border-t border-[#E5EEE7] bg-white/70 px-5 py-4 sm:flex-row sm:px-6">
            <Button type="button" variant="outline" className="h-12 w-full rounded-xl border-[#CFE0D4] bg-white font-semibold text-[#17694A] hover:bg-white hover:text-[#17694A] active:bg-white active:text-[#17694A] focus-visible:ring-2 focus-visible:ring-[#16845A] sm:w-auto" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="button" className="h-12 w-full rounded-xl bg-[#08764F] px-5 font-bold text-white hover:bg-[#08764F] hover:text-white active:bg-[#08764F] active:text-white focus-visible:ring-2 focus-visible:ring-[#16845A] sm:w-auto" onClick={handleSaveEvent}>{editing ? 'Save event' : 'Create event'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG: USAGE (Clean Version) */}
      <Dialog open={expenseOpen} onOpenChange={setExpenseOpen}>
        <DialogContent
          overlayClassName="bg-black/45 supports-[backdrop-filter]:backdrop-blur-[2px]"
          closeButtonClassName="top-4 right-4 grid size-10 place-items-center rounded-xl border border-[#DDE9E0] bg-white text-[#49675C] opacity-100 hover:bg-white hover:text-[#49675C] active:bg-white active:text-[#49675C] focus-visible:ring-2 focus-visible:ring-[#16845A]"
          className="max-h-[calc(100dvh-1rem)] overflow-y-auto rounded-[24px] border border-[#DDE9E0] bg-[#F8FBF9] p-0 shadow-[0_20px_60px_rgba(16,61,51,.2)] sm:max-h-[min(90dvh,720px)] sm:max-w-[480px]"
        >
          <DialogHeader className="border-b border-[#E5EEE7] px-5 pb-5 pt-6 pr-16 text-left sm:px-6 sm:pr-16">
            <span className="mb-3 grid size-11 place-items-center rounded-xl bg-[#E4F3E8] text-[#08764F]">
              <Wallet aria-hidden="true" className="size-5" />
            </span>
            <DialogTitle className="text-xl font-extrabold tracking-tight text-[#173D2F]">{expenseEditing ? 'Edit usage' : 'Record usage'}</DialogTitle>
            <DialogDescription className="text-sm leading-relaxed text-[#718278]">Record an amount deducted from the available contribution balance.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 px-5 py-5 sm:px-6">
            <div className="space-y-2">
              <label htmlFor="usage-reason" className="text-xs font-bold text-[#49675C]">Reason for payout <span className="text-[#A9473E]">*</span></label>
              <div className="relative">
                <FileText aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#829188]" />
                <Input
                id="usage-reason"
                aria-required="true"
                placeholder="Description of the usage" 
                value={expenseForm.reason} 
                onChange={(e) => setExpenseForm({...expenseForm, reason: e.target.value})} 
                className="h-12 rounded-xl border-[#DDE9E0] bg-white pl-10 text-sm focus-visible:border-[#16845A] focus-visible:ring-[#16845A]/25"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label htmlFor="usage-date" className="text-xs font-bold text-[#49675C]">Date</label>
                <div className="relative">
                  <CalendarDays aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#829188]" />
                  <Input id="usage-date" type="date" value={expenseForm.date ? localDateString(expenseForm.date) : ''} onChange={(e) => setExpenseForm({...expenseForm, date: e.target.value})} className="h-12 min-w-0 rounded-xl border-[#DDE9E0] bg-white pl-10 pr-2 text-sm focus-visible:border-[#16845A] focus-visible:ring-[#16845A]/25" />
                </div>
              </div>
              <div className="space-y-2">
                <label htmlFor="usage-amount" className="text-xs font-bold text-[#49675C]">Amount (RWF) <span className="text-[#A9473E]">*</span></label>
                <div className="relative">
                  <span aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[#718278]">RWF</span>
                  <Input
                    id="usage-amount"
                    aria-required="true"
                    type="number"
                    inputMode="decimal"
                    placeholder="0"
                    value={expenseForm.amount || ''}
                    onChange={(e) => setExpenseForm({...expenseForm, amount: Number(e.target.value)})}
                    className="h-12 rounded-xl border-[#DDE9E0] bg-white pl-14 font-mono text-base font-bold focus-visible:border-[#16845A] focus-visible:ring-[#16845A]/25"
                  />
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-2xl border border-[#D8EADF] bg-[#EAF5ED] px-4 py-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white text-[#08764F] shadow-sm">
                <Wallet aria-hidden="true" className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#49675C]">Available balance</p>
                <p className="mt-0.5 truncate text-sm font-bold text-[#173D2F]">RWF {netBalance.toLocaleString()}</p>
              </div>
            </div>
          </div>
          <DialogFooter className="flex-col-reverse gap-2 border-t border-[#E5EEE7] bg-white/70 px-5 py-4 sm:flex-row sm:px-6">
            <Button type="button" variant="outline" onClick={() => setExpenseOpen(false)} className="h-12 w-full rounded-xl border-[#CFE0D4] bg-white font-semibold text-[#17694A] hover:bg-white hover:text-[#17694A] active:bg-white active:text-[#17694A] focus-visible:ring-2 focus-visible:ring-[#16845A] sm:w-auto">Cancel</Button>
            <Button 
              type="button"
              disabled={isProcessing} 
              onClick={handleRecordUsage} 
              className="h-12 w-full rounded-xl bg-[#08764F] px-5 font-bold text-white hover:bg-[#08764F] hover:text-white active:bg-[#08764F] active:text-white focus-visible:ring-2 focus-visible:ring-[#16845A] sm:w-auto"
            >
               {isProcessing ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Wallet aria-hidden="true" className="mr-2 size-4" />}
               {expenseEditing ? 'Save usage' : 'Record usage'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmActionDialog
        open={!!pendingDelete}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={pendingDelete?.kind === 'usage' ? 'Delete this usage record?' : 'Delete this contribution event?'}
        description={pendingDelete?.label
          ? `"${pendingDelete.label}" will be permanently deleted.`
          : 'This item will be permanently deleted.'}
        confirmLabel={pendingDelete?.kind === 'usage' ? 'Delete record' : 'Delete event'}
        onConfirm={() => {
          if (!pendingDelete) return
          return pendingDelete.kind === 'usage'
            ? deleteExpense(pendingDelete.id)
            : deleteEvent(pendingDelete.id)
        }}
      />
    </div>
  )
}