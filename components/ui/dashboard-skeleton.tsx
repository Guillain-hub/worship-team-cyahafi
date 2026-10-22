type DashboardSkeletonProps = {
  className?: string
  message?: string
  cards?: number
  rows?: number
}

function SkeletonBlock({ className = "" }: { className?: string }) {
  return <span aria-hidden="true" className={`dashboard-skeleton-block ${className}`} />
}

export function SkeletonRows({
  rows = 3,
  className = "",
}: {
  rows?: number
  className?: string
}) {
  return (
    <div className={`overflow-hidden rounded-[20px] bg-white ${className}`}>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex min-h-[68px] items-center gap-3 border-b border-[#EDF2EE] px-3 last:border-0">
          <SkeletonBlock className="size-10 shrink-0 rounded-full" />
          <span className="min-w-0 flex-1 space-y-2">
            <SkeletonBlock className="block h-3.5 w-2/5 rounded-full" />
            <SkeletonBlock className="block h-3 w-3/5 rounded-full" />
          </span>
          <SkeletonBlock className="h-7 w-[68px] shrink-0 rounded-lg" />
        </div>
      ))}
    </div>
  )
}

export function DashboardSkeleton({
  className = "",
  message = "Loading page content",
  cards = 3,
  rows = 3,
}: DashboardSkeletonProps) {
  return (
    <section
      role="status"
      aria-live="polite"
      aria-label={message}
      className={`dashboard-skeleton-enter space-y-4 py-3 ${className}`}
    >
      <span className="sr-only">{message}</span>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {Array.from({ length: cards }, (_, index) => (
          <div key={index} className="min-h-[92px] rounded-[20px] border border-[#DFEAE1] bg-white p-4 shadow-[0_2px_10px_rgba(15,42,30,.035)]">
            <SkeletonBlock className="mb-3 h-3 w-2/5 rounded-full" />
            <SkeletonBlock className="h-6 w-3/5 rounded-lg" />
          </div>
        ))}
      </div>

      <div className="space-y-3 rounded-[20px] border border-[#DFEAE1] bg-white p-3 shadow-[0_2px_10px_rgba(15,42,30,.035)]">
        <div className="flex items-center justify-between gap-3 px-1 py-1">
          <SkeletonBlock className="h-4 w-32 rounded-full" />
          <SkeletonBlock className="h-9 w-24 rounded-full" />
        </div>
        <SkeletonRows rows={rows} className="rounded-none bg-transparent" />
      </div>
    </section>
  )
}
