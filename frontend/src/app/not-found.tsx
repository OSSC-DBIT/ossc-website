import type { Metadata } from 'next';
import { SiteLink } from '@/components/site/SiteLink';
import { HalftoneField } from '@/components/site/HalftoneField';

export const metadata: Metadata = { title: 'Page not found', description: 'That page does not exist, or it was moved.' };

export default function NotFound() {
  return (
    <div data-field className="relative isolate flex min-h-dvh items-center overflow-hidden">
      <HalftoneField text="404" />
      <div className="container-x py-20">
        <div data-stage aria-hidden="true" className="h-[36vw] max-h-72 w-full max-w-2xl" />
        <h1 className="display mt-12 text-5xl text-cream sm:text-6xl">Page not found</h1>
        <p className="mt-4 text-lg text-muted-foreground">That page does not exist, or it was moved.</p>
        <SiteLink href="/" className="btn-primary mt-8 px-7 py-3.5 text-lg">
          Go to the home page
        </SiteLink>
      </div>
    </div>
  );
}
