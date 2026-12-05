'use client';

export function SkeletonBox({ className = '' }: { className?: string }) {
  return <div className={`skeleton-shimmer rounded-lg ${className}`} aria-hidden="true" />;
}

export function TableSkeleton({ rows = 6, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div className="w-full overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
        <SkeletonBox className="h-4 w-48" />
      </div>
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div key={rIdx} className="grid gap-3 px-4 py-3.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {Array.from({ length: cols }).map((__, cIdx) => (
              <SkeletonBox key={cIdx} className="h-4 w-full" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function StatCardsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-xl border border-slate-200 bg-white p-4">
          <SkeletonBox className="mb-3 h-3.5 w-24" />
          <SkeletonBox className="mb-2 h-8 w-16" />
          <SkeletonBox className="h-3 w-32" />
        </div>
      ))}
    </div>
  );
}

export function SplitScreenSkeleton() {
  return (
    <div className="grid h-[calc(100vh-140px)] grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-3">
        <SkeletonBox className="h-9 w-full" />
        {Array.from({ length: 7 }).map((_, i) => (
          <SkeletonBox key={i} className="h-14 w-full" />
        ))}
      </div>
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-5">
        <div className="flex gap-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <SkeletonBox key={i} className="h-8 flex-1" />
          ))}
        </div>
        <SkeletonBox className="h-[460px] w-full" />
      </div>
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-4">
        <SkeletonBox className="h-6 w-44" />
        <SkeletonBox className="h-36 w-full" />
        <SkeletonBox className="h-44 w-full" />
        <SkeletonBox className="h-12 w-full" />
      </div>
    </div>
  );
}
