"use client"

import { UsersRound } from "lucide-react"
import { useEffect, useState } from "react"

function MemberRowSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex min-h-[76px] items-center gap-3 border-b border-[#E8EEE9] px-3 last:border-0"
    >
      <span className="members-skeleton-block h-11 w-11 shrink-0 rounded-full" />
      <span className="min-w-0 flex-1 space-y-2">
        <span className="members-skeleton-block block h-3.5 w-2/5 rounded-full" />
        <span className="members-skeleton-block block h-3 w-3/5 rounded-full" />
      </span>
      <span className="members-skeleton-block h-6 w-[74px] shrink-0 rounded-lg" />
    </div>
  )
}

export function MembersLoading() {
  const [showSkeletons, setShowSkeletons] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setShowSkeletons(true), 750)
    return () => window.clearTimeout(timer)
  }, [])

  return (
    <div className="members-loading-enter space-y-4 py-3">
      <section
        role="status"
        aria-live="polite"
        className="flex min-h-[220px] flex-col items-center justify-center rounded-[22px] bg-[#F2F8F3] px-5 py-7 text-center"
      >
        <span className="relative mb-4 grid size-[76px] place-items-center">
          <span
            aria-hidden="true"
            className="members-loading-ring absolute inset-0 rounded-full border-[2px] border-[#CFE4D5] border-t-[#16845A]"
          />
          <span className="members-loading-icon grid size-[54px] place-items-center rounded-full bg-[#E1F0E6] text-[#17694A]">
            <UsersRound aria-hidden="true" className="size-7" strokeWidth={1.8} />
          </span>
        </span>
        <h2 className="text-base font-extrabold tracking-tight text-[#103D33]">
          Loading members...
        </h2>
        <p className="mt-1.5 max-w-xs text-sm leading-5 text-[#687C73]">
          Please wait while we fetch the latest member information.
        </p>
      </section>

      <div
        aria-hidden="true"
        className="min-h-[228px] overflow-hidden rounded-[20px] bg-white shadow-[0_2px_10px_rgba(15,42,30,.045)]"
      >
        {showSkeletons && (
          <div className="members-skeleton-enter">
            <MemberRowSkeleton />
            <MemberRowSkeleton />
            <MemberRowSkeleton />
          </div>
        )}
      </div>
    </div>
  )
}
