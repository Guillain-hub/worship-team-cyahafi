"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import {
  Activity,
  ArrowRight,
  Bell,
  CalendarDays,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  HandCoins,
  Megaphone,
  Pencil,
  Plus,
  Save,
  Trash2,
  Users,
  Wallet,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"

type DashboardActivity = {
  id: string
  name: string
  date: Date | string | null
  time?: string | null
  attendedNbr?: number
  missedNbr?: number
  excusedNbr?: number
}

type DashboardAnnouncement = {
  id: string
  author?: string | null
  content: string
  time?: string | null
  createdAt?: string | null
}

type DashboardOverviewProps = {
  user: { fullName?: string | null } | null
  roleName?: string | null
  members: unknown[]
  activities: DashboardActivity[]
  upcoming: DashboardActivity[]
  recent: DashboardActivity[]
  avgAttendance: string
  netBalance: number | null
  announcements: DashboardAnnouncement[]
  announcement: string
  onAnnouncementChange: (value: string) => void
  onBroadcast: () => void
  editingId: string | null
  editingContent: string
  onEditingContentChange: (value: string) => void
  onStartEdit: (announcement: DashboardAnnouncement) => void
  onCancelEdit: () => void
  onSaveEdit: (id: string) => void
  onDelete: (id: string) => void
  timeAgo: (value?: string) => string
}

const formatRwf = (amount: number) =>
  new Intl.NumberFormat("en-RW", {
    style: "currency",
    currency: "RWF",
    maximumFractionDigits: 0,
  }).format(amount)

const initialsFor = (name?: string | null) =>
  name
    ?.trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "WT"

const dateFor = (value: Date | string | null | undefined) =>
  value ? new Date(value) : null

export default function DashboardOverview({
  user,
  roleName,
  members,
  activities,
  upcoming,
  recent,
  avgAttendance,
  netBalance,
  announcements,
  announcement,
  onAnnouncementChange,
  onBroadcast,
  editingId,
  editingContent,
  onEditingContentChange,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onDelete,
  timeAgo,
}: DashboardOverviewProps) {
  const [balanceVisible, setBalanceVisible] = useState(false)
  const nextActivity = upcoming[0]
  const nextDate = dateFor(nextActivity?.date)
  const attendanceValue = Number(avgAttendance.replace("%", "")) || 0

  useEffect(() => {
    try {
      setBalanceVisible(
        window.localStorage.getItem("dashboard-balance-visible") === "1",
      )
    } catch (error) {
      console.warn("Unable to read saved balance visibility preference.", error)
    }
  }, [])

  const toggleBalance = () => {
    const nextValue = !balanceVisible
    setBalanceVisible(nextValue)
    try {
      window.localStorage.setItem(
        "dashboard-balance-visible",
        nextValue ? "1" : "0",
      )
    } catch (error) {
      console.warn("Unable to save balance visibility preference.", error)
    }
  }

  const actions = [
    { label: "Add member", href: "/dashboard/members", icon: Users },
    { label: "New event", href: "/dashboard/activities", icon: CalendarDays },
    {
      label: "Contribution",
      href: "/dashboard/contributions",
      icon: HandCoins,
    },
    ...(roleName === "Admin"
      ? [{ label: "Report", href: "/dashboard/reports", icon: FileText }]
      : [{ label: "Announcements", href: "#announcements", icon: Megaphone }]),
  ]

  return (
    <div className="-mx-3 min-h-[calc(100vh-7rem)] bg-gradient-to-b from-[#E3F1E7] via-[#F0F7F1] to-[#EAF4EC] text-[#0F2A1E] sm:-mx-4 md:-mx-6 lg:-mx-8">
      <div className="mx-auto flex min-h-[calc(100vh-7rem)] max-w-[480px] flex-col px-5 pb-[calc(7rem+env(safe-area-inset-bottom))]">
        <header className="flex items-center gap-3 pb-4 pt-[calc(1rem+env(safe-area-inset-top))]">
          <div
            aria-hidden="true"
            className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-[#17694A] text-lg font-extrabold text-white"
          >
            {initialsFor(user?.fullName)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-[#2C3E34]">
              Worship Team Cyahafi
            </p>
            <h1 className="truncate text-2xl font-extrabold">
              Hi, {user?.fullName?.trim().split(/\s+/)[0] || "there"} <span aria-hidden="true">👋</span>
            </h1>
          </div>
          <a
            href="#announcements"
            aria-label="Go to announcements"
            className="relative grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white text-[#16241C] shadow-sm transition hover:bg-[#E4F1E8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F7D4F]"
          >
            <Bell aria-hidden="true" className="h-5 w-5" />
            <span aria-hidden="true" className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#1FA86A]" />
          </a>
        </header>

        <div className="flex flex-col gap-0">
          <section
            aria-label="Treasury balance"
            className="relative isolate flex items-center gap-3 overflow-hidden rounded-[22px] bg-gradient-to-br from-[#1F7A52] to-[#15573C] p-4 text-white shadow-[0_8px_20px_rgba(31,107,67,.22)] after:absolute after:-right-10 after:-top-12 after:z-0 after:h-48 after:w-48 after:rounded-full after:bg-white/[0.07] after:content-['']"
          >
            <img
              src="/uploads/pinter.jpg"
              alt=""
              aria-hidden="true"
              className="absolute inset-0 z-0 h-full w-full object-cover object-center"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 z-0 bg-gradient-to-r from-[#064B35]/85 via-[#064B35]/65 to-[#064B35]/50"
            />
            <Wallet aria-hidden="true" className="relative z-10 h-8 w-8 shrink-0 self-start text-white" />
            <div className="relative z-10 min-w-0 flex-1">
              <p className="text-sm font-semibold opacity-90">Treasury balance</p>
              <p aria-live="polite" className="mt-1 truncate text-[clamp(1.5rem,7vw,2rem)] font-extrabold leading-tight">
                {netBalance === null
                  ? "Loading…"
                  : balanceVisible
                    ? formatRwf(netBalance)
                    : "RWF ••••••"}
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-xs opacity-90">
                {balanceVisible ? (
                  <Eye aria-hidden="true" className="h-4 w-4" />
                ) : (
                  <EyeOff aria-hidden="true" className="h-4 w-4" />
                )}
                Tap to {balanceVisible ? "hide" : "show"} balance
              </p>
            </div>
            <button
              type="button"
              onClick={toggleBalance}
              aria-label={balanceVisible ? "Hide balance" : "Show balance"}
              aria-pressed={balanceVisible}
              className="relative z-10 grid h-12 w-12 shrink-0 place-items-center rounded-full border border-white/50 bg-white/[0.08] text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              {balanceVisible ? (
                <EyeOff aria-hidden="true" className="h-5 w-5" />
              ) : (
                <Eye aria-hidden="true" className="h-5 w-5" />
              )}
            </button>
          </section>

          <section aria-label="Team overview" className="mt-3 grid grid-cols-3 gap-2.5">
            {[
              { label: "Members", value: members.length, icon: Users },
              { label: "Events", value: activities.length, icon: CalendarDays },
              {
                label: "Attendance",
                value: avgAttendance,
                icon: Activity,
              },
            ].map(({ label, value, icon: Icon }) => (
              <div key={label} className="min-w-0 rounded-[20px] bg-white p-3 shadow-[0_2px_10px_rgba(15,42,30,.04)]">
                <div className="grid h-10 w-10 place-items-center rounded-[15px] bg-[#E1F0E6] text-[#1F7A52]">
                  <Icon aria-hidden="true" className="h-5 w-5" />
                </div>
                <p className="mt-2 truncate text-xs font-medium text-[#2C3E34]">{label}</p>
                <p className="truncate text-[26px] font-extrabold leading-tight">{value}</p>
              </div>
            ))}
          </section>

          <section aria-label="Quick actions">
            <div className="mb-2 mt-5 flex items-center justify-between px-0.5">
              <h2 className="text-lg font-extrabold">Quick Actions</h2>
              <Link
                href="/dashboard/members"
                className="inline-flex items-center gap-1 text-sm font-semibold text-[#1F7A52] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F7D4F]"
              >
                See all <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </Link>
            </div>
            <nav aria-label="Quick action links" className="grid grid-cols-4 gap-2">
              {actions.map(({ label, href, icon: Icon }) => (
                <Link
                  key={label}
                  href={href}
                  className="flex min-h-[98px] min-w-0 flex-col items-center justify-center gap-2 rounded-[19px] bg-white px-1 py-3 text-center text-xs font-semibold text-[#0F2A1E] shadow-[0_2px_10px_rgba(15,42,30,.04)] transition hover:bg-[#F8FBF8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F7D4F]"
                >
                  <span className="grid h-12 w-12 place-items-center rounded-full bg-[#E1F0E6] text-[#1F7A52]">
                    <Icon aria-hidden="true" className="h-6 w-6" />
                  </span>
                  <span className="line-clamp-2">{label}</span>
                </Link>
              ))}
            </nav>
          </section>

          <section
            aria-label="Next event"
          >
            <div className="mb-2 mt-5 flex items-center justify-between px-0.5">
              <h2 className="text-lg font-extrabold">Next event</h2>
              <Link
                href="/dashboard/activities"
                className="inline-flex items-center gap-1 text-sm font-semibold text-[#1F7A52] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F7D4F]"
              >
                View all <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </Link>
            </div>
            <div className="flex items-center gap-3 rounded-[20px] bg-white p-3.5 shadow-[0_2px_10px_rgba(15,42,30,.04)]">
              {nextDate ? (
                <div className="flex h-[74px] w-[62px] shrink-0 flex-col items-center justify-center rounded-[17px] bg-[#17694A] text-white">
                  <span className="text-[11px] font-semibold uppercase">
                    {nextDate.toLocaleDateString("en", { weekday: "short" })}
                  </span>
                  <span className="text-[28px] font-extrabold leading-none">{nextDate.getDate()}</span>
                  <span className="text-[10px] font-semibold uppercase">
                    {nextDate.toLocaleDateString("en", { month: "short" })}
                  </span>
                </div>
              ) : (
                <div className="grid h-[74px] w-[62px] shrink-0 place-items-center rounded-[17px] bg-[#E1F0E6] text-[#1F7A52]">
                  <CalendarDays aria-hidden="true" className="h-6 w-6" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-base font-extrabold">
                  {nextActivity?.name || "No upcoming events"}
                </h3>
                <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-[#5F6F66]">
                  <CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0 text-[#1F7A52]" />
                  {nextDate
                    ? `${nextDate.toLocaleDateString("en", {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                      })} · ${nextActivity?.time || "Time to be announced"}`
                    : "Your next event will appear here"}
                </p>
              </div>
              <Link
                href="/dashboard/activities"
                className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-[#1F7A52] px-3 text-xs font-bold text-[#17694A] transition hover:bg-[#E4F1E8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F7D4F]"
              >
                Details
              </Link>
            </div>
          </section>

          <section aria-label="Recent activity">
            <div className="mb-2 mt-5 flex items-center justify-between px-0.5">
              <h2 className="text-lg font-extrabold">Recent activity</h2>
              <Link
                href="/dashboard/activities"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#1F6B43] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F7D4F]"
              >
                See all <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
              </Link>
            </div>
            {recent.length === 0 ? (
              <p className="rounded-2xl bg-white p-4 text-sm text-[#4A5850] shadow-sm">
                No recent activities.
              </p>
            ) : (
              <ul className="m-0 list-none rounded-3xl bg-white px-4 shadow-sm">
                {recent.map((item) => {
                  const itemDate = dateFor(item.date)
                  return (
                    <li
                      key={item.id}
                      className="flex min-h-16 items-center gap-3 border-b border-[#E6EAE3] last:border-0"
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-[#E4F1E8] text-[#1F6B43]">
                        <CheckCircle2 aria-hidden="true" className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold">{item.name}</p>
                        <p className="text-xs text-[#4A5850]">
                          {itemDate?.toLocaleDateString("en", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          }) || "Date unavailable"}
                          {typeof item.attendedNbr === "number"
                            ? ` · ${item.attendedNbr} present`
                            : ""}
                        </p>
                      </div>
                      <Link
                        href={`/dashboard/activities/${item.id}/attendance`}
                        aria-label={`View attendance for ${item.name}`}
                        className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-[#1F6B43] transition hover:bg-[#E4F1E8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F7D4F]"
                      >
                        <ArrowRight aria-hidden="true" className="h-5 w-5" />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <section
            id="announcements"
            aria-labelledby="announcements-heading"
            className="scroll-mt-28 mt-7"
          >
            <div className="mb-3 flex items-center gap-3 px-0.5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-[#DDEFE3] text-[#17694A]">
                <Megaphone aria-hidden="true" className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 id="announcements-heading" className="text-lg font-extrabold leading-tight">
                  Announcements
                </h2>
                <p className="mt-0.5 text-xs text-[#5F6F66]">
                  Important updates for your team
                </p>
              </div>
              {announcements.length > 0 && (
                <span className="rounded-full bg-white px-2.5 py-1 text-xs font-bold text-[#17694A] shadow-sm">
                  {announcements.length}
                </span>
              )}
            </div>
            <div className="space-y-3">
              <div className="rounded-[20px] border border-[#DCE9DF] bg-white p-4 shadow-[0_3px_14px_rgba(15,42,30,.05)]">
                <div className="mb-3 flex items-center gap-2">
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-[#F0F7F1] text-[#17694A]">
                    <Pencil aria-hidden="true" className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#173B2B]">Share an update</p>
                    <p className="text-[11px] text-[#6B7B72]">Keep your team in the loop</p>
                  </div>
                </div>
                <Textarea
                  value={announcement}
                  onChange={(event) => onAnnouncementChange(event.target.value)}
                  placeholder="What would you like the team to know?"
                  aria-label="Write an announcement"
                  className="min-h-24 resize-y rounded-xl border-[#E3EAE4] bg-[#F8FAF8] px-3 py-3 text-sm leading-relaxed text-[#16241C] placeholder:text-[#87938B] focus-visible:bg-white focus-visible:ring-[#2F7D4F]"
                />
                <div className="mt-3 flex items-center justify-between gap-3">
                  <p className="flex min-w-0 items-center gap-1.5 text-[11px] text-[#6B7B72]">
                    <Users aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                    Team announcement
                  </p>
                  <Button
                    type="button"
                    onClick={onBroadcast}
                    disabled={!announcement.trim()}
                    className="min-h-10 shrink-0 rounded-xl bg-[#17694A] px-4 font-bold text-white shadow-sm transition-colors hover:bg-[#1F7A52] disabled:bg-[#A7B9AC] disabled:text-white"
                  >
                    <Plus aria-hidden="true" className="mr-1.5 h-4 w-4" />
                    Post update
                  </Button>
                </div>
              </div>

              <div className="flex items-center justify-between px-0.5 pt-1">
                <h3 className="text-sm font-bold text-[#173B2B]">Latest updates</h3>
                {announcements.length > 0 && (
                  <span className="text-[11px] font-medium text-[#718077]">
                    Showing {Math.min(announcements.length, 5)} of {announcements.length}
                  </span>
                )}
              </div>

              <div className="space-y-2.5">
                {announcements.length === 0 ? (
                  <div className="rounded-[20px] border border-dashed border-[#C8D9CD] bg-white/70 px-5 py-7 text-center">
                    <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-[#EAF4EC] text-[#41815F]">
                      <Megaphone aria-hidden="true" className="h-5 w-5" />
                    </span>
                    <p className="mt-3 text-sm font-bold text-[#254536]">No updates yet</p>
                    <p className="mt-1 text-xs text-[#718077]">
                      New team announcements will appear here.
                    </p>
                  </div>
                ) : (
                  announcements.slice(0, 5).map((item) => (
                    <article
                      key={item.id}
                      className="rounded-[20px] border border-[#E3EBE5] bg-white p-4 shadow-[0_2px_10px_rgba(15,42,30,.04)] transition-shadow hover:shadow-[0_5px_16px_rgba(15,42,30,.08)]"
                    >
                      {editingId === String(item.id) ? (
                        <>
                          <Textarea
                            value={editingContent}
                            onChange={(event) =>
                              onEditingContentChange(event.target.value)
                            }
                            aria-label="Edit announcement"
                            className="min-h-20 resize-y border-[#D5DED6] bg-white text-[#16241C]"
                          />
                          <div className="mt-2 flex justify-end gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={onCancelEdit}
                              className="min-h-10 border-[#D5DED6] text-[#16241C]"
                            >
                              <X aria-hidden="true" className="mr-1 h-4 w-4" />
                              Cancel
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => onSaveEdit(String(item.id))}
                              className="min-h-10 bg-[#1F6B43] text-white hover:bg-[#2F7D4F]"
                            >
                              <Save aria-hidden="true" className="mr-1 h-4 w-4" />
                              Save
                            </Button>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="flex items-start gap-3">
                            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#E6F2E9] text-xs font-extrabold text-[#17694A]">
                              {initialsFor(item.author || "System")}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                                <p className="text-sm font-bold text-[#173B2B]">
                                  {item.author || "System"}
                                </p>
                                <span className="text-[11px] font-medium text-[#718077]">
                                  {timeAgo(item.time || item.createdAt || undefined)}
                                </span>
                              </div>
                              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#35483D]">
                                {item.content}
                              </p>
                            </div>
                          </div>
                          <div className="mt-3 flex justify-end gap-1 border-t border-[#EDF1EE] pt-2">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => onStartEdit(item)}
                              aria-label="Edit announcement"
                              className="min-h-10 text-[#1F6B43] hover:bg-[#E4F1E8]"
                            >
                              <Pencil aria-hidden="true" className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => onDelete(String(item.id))}
                              aria-label="Delete announcement"
                              className="min-h-10 text-red-700 hover:bg-red-50"
                            >
                              <Trash2 aria-hidden="true" className="h-4 w-4" />
                            </Button>
                          </div>
                        </>
                      )}
                    </article>
                  ))
                )}
              </div>
            </div>
          </section>

          <footer className="flex items-center justify-center gap-1 pb-2 text-[11px] text-[#4A5850]">
            <Wallet aria-hidden="true" className="h-3.5 w-3.5" />
            <span>{roleName || "Team"} dashboard</span>
          </footer>
        </div>
      </div>
    </div>
  )
}
