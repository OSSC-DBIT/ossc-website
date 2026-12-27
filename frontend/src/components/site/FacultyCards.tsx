import { safeHref } from '@/lib/utils';
import type { TeamMember } from '@/lib/team';
import { Portrait } from './Portrait';

/** Faculty leads: larger than any other person on the site, on the club's aubergine. */
export function FacultyCards({ people }: { people: TeamMember[] }) {
  return (
    <ul className="grid gap-5 lg:grid-cols-2">
      {people.map((m) => {
        const href = safeHref(m.linkedin) || safeHref(m.website) || (m.github ? `https://github.com/${m.github}` : undefined);
        const card = 'group dusk flex h-full items-center gap-5 rounded-3xl border border-border p-4 sm:gap-8 sm:p-5';
        const body = (
          <>
            <Portrait name={m.name} photo={safeHref(m.avatar)} github={m.github} className="size-32 shrink-0 rounded-2xl sm:size-52" />
            <span className="min-w-0">
              <span className="block text-base font-semibold text-amber sm:text-lg">{m.role || 'Faculty lead'}</span>
              <span className="display mt-1.5 block text-2xl leading-[1.05] text-balance sm:text-[2.1rem]">{m.name}</span>
              {m.bio && <span className="mt-3 line-clamp-3 block leading-relaxed text-muted-foreground max-sm:hidden">{m.bio}</span>}
            </span>
          </>
        );
        return (
          <li key={m._id}>
            {href ? (
              <a href={href} target="_blank" rel="noreferrer" className={`${card} transition-colors hover:border-brand`}>
                {body}
              </a>
            ) : (
              <div className={card}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
