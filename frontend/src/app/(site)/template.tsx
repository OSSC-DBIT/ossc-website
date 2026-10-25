/**
 * Soft fade/slide between pages. Re-mounts on every navigation (Next.js template).
 * CSS-only on purpose: a JS animation server-renders the page at opacity 0, so content would stay
 * invisible until hydration (slow phones, crawlers, or if a script fails).
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="animate-[rise_0.5s_cubic-bezier(0.2,0.7,0.2,1)_both]">{children}</div>;
}
