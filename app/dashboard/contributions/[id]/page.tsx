"use client"

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Lock, Pencil, Save, ArrowLeft, Loader2, Phone, Search, CalendarDays, CircleCheck, Users, ShieldAlert, ChevronDown, Filter, Clock3, Wallet } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/components/auth-provider'
import { useToast } from '@/hooks/use-toast'
import { DashboardSkeleton } from '@/components/ui/dashboard-skeleton'

// 1. Logic-only Rates (Not in DB)
const MEMBER_RATES: Record<string, number> = {
  'EMPLOYED': 1000,
  'SELF_EMPLOYED': 2000,
  'STUDENT': 500,
  'UNEMPLOYED': 0
};

export default function ContributionDetail() {
  const params = useParams()
  const id = params?.id as string | undefined
  const { user } = useAuth()
  const { toast } = useToast()

  const [event, setEvent] = useState<any | null>(null)
  const [members, setMembers] = useState<any[]>([])
  const userRole = typeof user?.role === 'object' ? user.role?.name : user?.role
  const isAssignedLeader = userRole === 'Leader' &&
    String(event?.assignedLeaderId ?? '') === String(user?.id ?? '')
  const canEdit = userRole === 'Admin' || isAssignedLeader
  const [filter, setFilter] = useState<'all' | 'paid' | 'pending'>('all')
  const [rows, setRows] = useState<Record<string, { amount: string }>>({})
  const [statusMap, setStatusMap] = useState<Record<string, boolean>>({}) 
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [isEditingMode, setIsEditingMode] = useState(false)
  const [saving, setSaving] = useState(false)
  const [memberSearch, setMemberSearch] = useState('')
  const [filterMenuOpen, setFilterMenuOpen] = useState(false)

  async function loadData(showLoading = true) {
    if (showLoading) setLoading(true)
    setLoadError('')
    try {
      const [eRes, mRes] = await Promise.all([
        fetch(`/api/contributions/${id}`),
        fetch('/api/members'),
      ])
      const eJson = await eRes.json().catch(() => ({}))
      const mJson = await mRes.json()
      if (!eRes.ok) throw new Error([eJson.error, eJson.details].filter(Boolean).join(': ') || `Unable to fetch contribution (${eRes.status})`)
      if (!mRes.ok) throw new Error(mJson.error || `Unable to fetch members (${mRes.status})`)
      
      const currentEvent = eJson.event || null
      setEvent(currentEvent)
      setMembers(mJson.members || [])

      const amountMap: Record<string, any> = {}
      const statusInit: Record<string, boolean> = {}
      const existingContribs = currentEvent?.contributions || []
      
      mJson.members?.forEach((m: any) => {
        const existing = existingContribs.find((c: any) => c.memberId === m.id)
        
        // FLEXIBLE LOGIC:
        // If they already paid, show that amount.
        // If they haven't paid AND it's a Monthly event, show the SUGGESTED rate.
        // If the event is a Wedding, default to FRW 3000 for each member.
        // Otherwise, leave it empty.
        let suggestedAmount = ''
        if (existing) {
          suggestedAmount = String(existing.amount)
        } else if (currentEvent?.type === 'WEDDING') {
          suggestedAmount = '3000'
        } else if (currentEvent?.type === 'MONTHLY') {
          suggestedAmount = String(MEMBER_RATES[m.memberType] || '')
        }

        amountMap[m.id] = { amount: suggestedAmount }
        statusInit[m.id] = !!existing
      })
      
      setRows(amountMap)
      setStatusMap(statusInit)
    } catch (err) {
      console.error('Unable to load contribution event:', err)
      setLoadError(err instanceof Error ? err.message : 'Unable to load contribution event.')
    } finally {
      if (showLoading) setLoading(false)
    }
  }

  useEffect(() => {
    if (id) loadData()
  }, [id])

  async function handleGlobalSave() {
    setSaving(true)
    try {
      const syncPromises = members.map(async (m) => {
        const isMarkedPaid = statusMap[m.id]
        const amt = rows[m.id]?.amount
        
        const response = isMarkedPaid && Number(amt) > 0
          ? await fetch(`/api/contributions/${id}/member`, {
            method: 'PUT', headers: { 'Content-Type': 'application/json' }, 
            body: JSON.stringify({ memberId: m.id, amount: Number(amt) }) 
          })
          : await fetch(`/api/contributions/${id}/member`, {
            method: 'DELETE', headers: { 'Content-Type': 'application/json' }, 
            body: JSON.stringify({ memberId: m.id }) 
          })
        if (!response.ok) {
          const result = await response.json().catch(() => ({}))
          throw new Error(result.error || 'Unable to save contribution changes')
        }
      })
      await Promise.all(syncPromises)
      await loadData(false)
      setIsEditingMode(false)
      toast({
        title: 'Contributions saved successfully',
        description: 'Member payment records have been updated.',
        variant: 'success',
        duration: 3500,
      })
    } catch (e) {
      console.error('Contribution save error:', e)
      toast({
        title: 'Unable to save contributions',
        description: e instanceof Error ? e.message : 'Please try again.',
        variant: 'destructive',
      })
    } finally { setSaving(false) }
  }

  const totalPaid = Object.keys(statusMap).reduce((sum, memberId) => {
    if (statusMap[memberId]) return sum + (Number(rows[memberId]?.amount) || 0)
    return sum
  }, 0)

  const filteredMembers = members.filter(m => {
    const matchesFilter = filter === 'paid'
      ? statusMap[m.id] === true
      : filter === 'pending'
        ? statusMap[m.id] === false
        : true
    const query = memberSearch.trim().toLowerCase()
    const matchesSearch = !query || [m.fullName, m.phone, m.memberType]
      .some(value => String(value ?? '').toLowerCase().includes(query))
    return matchesFilter && matchesSearch
  })

  if (loading) return (
    <div className="py-4">
      <DashboardSkeleton message="Loading member payments" cards={2} rows={4} />
    </div>
  )
  if (loadError) return (
    <div className="p-8 text-center space-y-4">
      <p className="text-sm text-destructive">{loadError}</p>
      <Button variant="outline" onClick={() => loadData()} className="hover:bg-background hover:text-foreground active:bg-background active:text-foreground">Retry</Button>
    </div>
  )

  return (
    <main className="min-h-screen bg-[linear-gradient(160deg,#F4FBF7_0%,#EAF5EF_100%)] pb-28 text-[#173D2F]">
      <header className="relative isolate mx-auto overflow-hidden rounded-b-[24px] border-b border-[#064B35] text-white shadow-[0_10px_28px_rgba(5,84,59,.15)]">
        <img src="/uploads/pinter.jpg" alt="" aria-hidden="true" className="absolute inset-0 -z-20 size-full object-cover object-[center_42%]" />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-[#034632]/95 via-[#006044]/85 to-[#08764F]/75" />
        <div className="mx-auto flex w-full max-w-[760px] items-center gap-3 px-4 py-4 sm:px-6 sm:py-5">
          <Link href="/dashboard/contributions" aria-label="Back to contributions" className="grid size-12 shrink-0 place-items-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur-sm transition hover:bg-white/10 hover:text-white active:bg-white/10 active:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
            <ArrowLeft aria-hidden="true" className="size-5" />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-white/80">Worship Team Cyahafi <span className="px-1">•</span> Contribution</p>
            <h1 className="mt-0.5 truncate text-2xl font-extrabold tracking-tight sm:text-[28px]">{event?.name}</h1>
            <p className="mt-1 text-sm text-white/85">Total collected: <span className="font-extrabold text-white">RWF {totalPaid.toLocaleString()}</span></p>
          </div>
          {canEdit && !event?.locked && (
            isEditingMode ? (
              <Button onClick={handleGlobalSave} disabled={saving} className="h-12 shrink-0 rounded-full bg-white px-4 font-bold text-[#08764F] shadow-sm hover:bg-white hover:text-[#08764F] active:bg-white active:text-[#08764F] sm:px-5">
                {saving ? <Loader2 aria-hidden="true" className="mr-2 size-5 animate-spin" /> : <Wallet aria-hidden="true" className="mr-2 size-5" />}
                {saving ? 'Saving...' : 'Save'}
              </Button>
            ) : (
              <Button onClick={() => setIsEditingMode(true)} className="h-12 shrink-0 rounded-full bg-white px-4 font-bold text-[#08764F] shadow-sm hover:bg-white hover:text-[#08764F] active:bg-white active:text-[#08764F] sm:px-5">
                <Pencil aria-hidden="true" className="mr-2 size-5" />
                Edit
              </Button>
            )
          )}
        </div>
      </header>

      <div className="mx-auto max-w-[760px] space-y-5 px-4 py-4 sm:px-6 sm:py-5">
        <section className="flex min-h-[72px] items-center gap-4 rounded-2xl border border-[#DDEBE3] bg-white/90 px-4 py-3 shadow-[0_4px_16px_rgba(24,86,61,.05)]">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <CalendarDays aria-hidden="true" className="size-7 shrink-0 text-[#078653]" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#173D2F]">{event?.date ? new Date(event.date).toLocaleDateString() : 'Date not set'}</p>
              <p className="text-xs text-[#788BA4]">Collection date</p>
            </div>
          </div>
          <span aria-hidden="true" className="h-10 w-px shrink-0 bg-[#DDEBE3]" />
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Users aria-hidden="true" className="size-7 shrink-0 text-[#078653]" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#173D2F]">{members.length} members</p>
              <p className="text-xs text-[#788BA4]">Total members</p>
            </div>
          </div>
        </section>

        {userRole === 'Leader' && !isAssignedLeader && (
          <div role="status" className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm text-[#694B15]">
            <ShieldAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-amber-700" />
            <p><span className="font-bold">View only.</span> You are not assigned to this contribution event. Ask an Admin to assign you before editing or marking payments.</p>
          </div>
        )}

        {userRole !== 'Admin' && userRole !== 'Leader' && (
          <div role="status" className="rounded-2xl border border-[#DFEAE2] bg-white px-4 py-3 text-sm text-[#5E7166]">
            This contribution list is read-only. An Admin or the assigned Leader can update payment records.
          </div>
        )}

        {event?.locked && (
          <div role="status" className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-[#694B15]">
            <Lock aria-hidden="true" className="size-4 shrink-0" /> This event is locked; contribution records cannot be changed.
          </div>
        )}

        <section className="space-y-4">
          <div>
            <h2 className="text-[23px] font-extrabold tracking-tight text-[#123F3B]">Contribution members</h2>
            <p className="mt-0.5 text-sm text-[#718DA0]">Review payment status and contribution amounts.</p>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-[#547888]" />
              <Input value={memberSearch} onChange={e => setMemberSearch(e.target.value)} aria-label="Search contribution members" placeholder="Search by name, phone, or type..." style={{ backgroundColor: '#FFFFFF' }} className="h-[50px] rounded-full border-[#D8E9E7] bg-white pl-12 text-sm placeholder:text-[#7D9BA9] focus-visible:border-[#16845A] focus-visible:ring-[#16845A]/25" />
            </div>
            <div className="relative shrink-0 rounded-full bg-white p-1 shadow-sm">
              <Button
                type="button"
                variant="outline"
                aria-expanded={filterMenuOpen}
                aria-haspopup="menu"
                onClick={() => setFilterMenuOpen(open => !open)}
                style={{ backgroundColor: '#08784F', color: '#FFFFFF' }}
                className="h-[42px] gap-2 rounded-full border-transparent px-3.5 font-bold shadow-none hover:bg-[#08784F] hover:text-white active:bg-[#08784F] active:text-white sm:px-5"
              >
                <Filter aria-hidden="true" className="size-5 text-white" />
                <span>Filter</span>
                <ChevronDown aria-hidden="true" className={`size-4 text-white transition-transform ${filterMenuOpen ? 'rotate-180' : ''}`} />
              </Button>
              {filterMenuOpen && (
                <div role="menu" aria-label="Payment status filters" className="absolute right-0 top-full z-20 mt-2 w-44 rounded-xl border border-[#DDEBE5] bg-white p-1.5 shadow-lg">
                  {(['all', 'paid', 'pending'] as const).map(option => (
                    <button
                      key={option}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setFilter(option)
                        setFilterMenuOpen(false)
                      }}
                      className={`flex min-h-10 w-full items-center justify-between rounded-lg px-3 text-left text-sm font-semibold capitalize ${filter === option ? 'bg-[#E4F3E8] text-[#08764F] hover:bg-[#E4F3E8] hover:text-[#08764F] active:bg-[#E4F3E8] active:text-[#08764F]' : 'bg-white text-[#49675C] hover:bg-white hover:text-[#49675C] active:bg-white active:text-[#49675C]'}`}
                    >
                      {option === 'all' ? 'All members' : option}
                      {filter === option && <CircleCheck aria-hidden="true" className="size-4" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <Tabs value={filter} onValueChange={(val) => {
            if (val === 'all' || val === 'paid' || val === 'pending') setFilter(val)
          }} className="w-full">
            <TabsList className="grid h-11 w-full max-w-none grid-cols-3 rounded-full border border-[#E5EEE7] bg-white p-1">
              <TabsTrigger value="all" style={filter === 'all' ? { backgroundColor: '#08784F', color: '#FFFFFF' } : { backgroundColor: '#FFFFFF', color: '#173D2F' }} className="rounded-full text-xs font-semibold data-[state=active]:shadow-sm">All ({members.length})</TabsTrigger>
              <TabsTrigger value="paid" style={filter === 'paid' ? { backgroundColor: '#08784F', color: '#FFFFFF' } : { backgroundColor: '#FFFFFF', color: '#173D2F' }} className="rounded-full text-xs font-semibold data-[state=active]:shadow-sm">Paid ({members.filter(member => statusMap[member.id] === true).length})</TabsTrigger>
              <TabsTrigger value="pending" style={filter === 'pending' ? { backgroundColor: '#08784F', color: '#FFFFFF' } : { backgroundColor: '#FFFFFF', color: '#173D2F' }} className="rounded-full text-xs font-semibold data-[state=active]:shadow-sm">Pending ({members.filter(member => statusMap[member.id] === false).length})</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="grid gap-2">
            {filteredMembers.map((m, index) => {
              const currentAmount = rows[m.id]?.amount || ''
              const isChecked = !!statusMap[m.id]
              const hasAmount = Number(currentAmount) > 0
              const canChangePayment = isEditingMode && canEdit && !event?.locked

              return (
                <article key={m.id} className={`grid grid-cols-[minmax(0,1fr)_76px_86px] items-center gap-1 rounded-2xl border bg-white px-2 py-2 shadow-[0_3px_12px_rgba(23,61,47,.035)] transition-colors min-[390px]:grid-cols-[minmax(0,1fr)_92px_96px] min-[390px]:gap-1.5 min-[390px]:px-2.5 sm:grid-cols-[minmax(0,1fr)_170px_132px] sm:gap-0 sm:px-4 sm:py-2.5 ${isChecked ? 'border-[#D7EDE2]' : 'border-[#DFEAE2]'}`}>
                  <div className="flex min-w-0 items-center gap-1.5 sm:gap-3 sm:pr-4">
                    <div aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-[#17694A] text-xs font-extrabold text-white min-[390px]:size-9 sm:size-11 sm:text-sm">{index + 1}</div>
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 flex-col items-start gap-0.5 sm:gap-1">
                        <h3 className="w-full truncate text-[11px] font-bold leading-tight text-[#123F3B] min-[390px]:text-xs sm:text-sm">{m.fullName}</h3>
                        {m.memberType && <Badge variant="secondary" title={m.memberType} className="h-4 max-w-full truncate rounded-lg bg-[#E2F4ED] px-1.5 text-[8px] font-bold uppercase leading-none text-[#08764F] min-[390px]:text-[9px] sm:h-5 sm:px-2 sm:text-[10px]">{m.memberType}</Badge>}
                      </div>
                      <p className="mt-0.5 flex min-w-0 items-center gap-1 text-[9px] leading-tight text-[#718DA0] sm:gap-1.5 sm:text-xs">
                        <Phone aria-hidden="true" className="size-3 shrink-0" />
                        <span className="truncate">{m.phone || 'No phone yet'}</span>
                      </p>
                    </div>
                  </div>

                  <label className="flex min-w-0 flex-col justify-center gap-0.5 border-l border-[#EEF3EF] pl-1.5 text-[8px] font-medium normal-case leading-tight tracking-normal text-[#5C8A9B] min-[390px]:pl-2 min-[390px]:text-[9px] sm:gap-1 sm:px-4 sm:py-1 sm:text-[10px]">
                    <span className="truncate">Amount (RWF)</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      value={currentAmount}
                      disabled={!canChangePayment}
                      onChange={(e) => {
                        const val = e.target.value
                        setRows(prev => ({ ...prev, [m.id]: { amount: val } }))
                        if (Number(val) <= 0) setStatusMap(prev => ({ ...prev, [m.id]: false }))
                      }}
                      className={`h-8 w-full min-w-0 rounded-lg border px-1.5 text-xs font-medium tabular-nums tracking-normal outline-none transition focus-visible:ring-2 focus-visible:ring-[#16845A]/30 min-[390px]:px-2 min-[390px]:text-sm sm:h-10 sm:rounded-xl sm:px-2.5 ${!canChangePayment ? 'border-[#D7E9EB] bg-white text-[#173D2F]' : 'border-[#D7E9EB] bg-white text-[#173D2F] focus:border-[#16845A]'}`}
                    />
                  </label>

                  <div className="flex min-w-0 items-center border-l border-[#EEF3EF] pl-1 sm:px-3 sm:py-1">
                    <button
                      type="button"
                      aria-label={`Mark ${m.fullName} as ${isChecked ? 'pending' : 'paid'}`}
                      aria-pressed={isChecked}
                      disabled={!canChangePayment || !hasAmount}
                      onClick={() => setStatusMap(prev => ({ ...prev, [m.id]: !prev[m.id] }))}
                      className={`flex h-8 min-w-[80px] w-full items-center justify-center gap-1 whitespace-nowrap rounded-full px-2 text-[9px] font-bold normal-case tracking-normal transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16845A] focus-visible:ring-offset-1 min-[390px]:h-9 min-[390px]:gap-1.5 min-[390px]:px-2.5 min-[390px]:text-[10px] sm:h-10 sm:gap-2 sm:px-3 sm:text-xs ${isChecked ? 'bg-[#E2F4ED] text-[#08764F] hover:bg-[#E2F4ED] hover:text-[#08764F] active:bg-[#E2F4ED] active:text-[#08764F]' : 'bg-[#FFF2D9] text-[#B76B00] hover:bg-[#FFF2D9] hover:text-[#B76B00] active:bg-[#FFF2D9] active:text-[#B76B00]'} ${canChangePayment && hasAmount ? 'cursor-pointer' : 'cursor-not-allowed opacity-90'}`}
                      title={hasAmount ? (isChecked ? 'Mark as pending' : 'Mark as paid') : 'Enter a positive amount first'}
                    >
                      {isChecked ? <CircleCheck aria-hidden="true" className="size-3.5 shrink-0 fill-[#08764F] text-white min-[390px]:size-4 sm:size-5" /> : <Clock3 aria-hidden="true" className="size-3.5 shrink-0 min-[390px]:size-4 sm:size-5" />}
                      {isChecked ? 'Paid' : 'Pending'}
                      <ChevronDown aria-hidden="true" className="hidden size-3 shrink-0 text-current min-[390px]:block sm:size-4" />
                    </button>
                  </div>
                </article>
              )
            })}
            {filteredMembers.length === 0 && (
              <div className="rounded-2xl border border-dashed border-[#CFDED3] bg-white px-5 py-12 text-center">
                <Users aria-hidden="true" className="mx-auto size-8 text-[#91A398]" />
                <p className="mt-3 font-semibold text-[#49675C]">No members found</p>
                <p className="mt-1 text-sm text-[#829188]">Try changing your search or payment filter.</p>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  )
}