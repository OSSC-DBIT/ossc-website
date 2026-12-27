import { JOIN_STEPS } from '@/lib/join';

/** From application to confirmed member, in order. */
export function JoinSteps() {
  return (
    <ol className="border-t border-border">
      {JOIN_STEPS.map((s, i) => (
        <li key={s.title} className="grid grid-cols-[4.75rem_minmax(0,1fr)] items-baseline gap-x-5 gap-y-1 border-b border-border py-5 sm:grid-cols-[6rem_minmax(0,1fr)_minmax(0,1.7fr)] sm:gap-x-8">
          {/* Progress in dots: one more is lit at each step. */}
          <span aria-hidden="true" className="flex gap-1">
            {JOIN_STEPS.map((_, d) => (
              <span key={d} className={d <= i ? 'size-2.5 rounded-full bg-brand' : 'size-2.5 scale-50 rounded-full bg-line-strong'} />
            ))}
          </span>
          <h3 className="text-xl font-semibold">{s.title}</h3>
          <p className="col-start-2 leading-relaxed text-pretty text-muted-foreground sm:col-start-3">{s.body}</p>
        </li>
      ))}
    </ol>
  );
}
