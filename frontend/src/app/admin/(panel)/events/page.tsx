'use client';

import { ResourceManager, type FieldDef } from '@/components/admin/ResourceManager';
import { formatDateTime, isUpcoming } from '@/lib/utils';

const FIELDS: FieldDef[] = [
  { name: 'title', label: 'Title *', type: 'text', wide: true },
  { name: 'summary', label: 'Summary', type: 'text', wide: true, hint: 'One line shown on event cards.' },
  { name: 'date', label: 'Starts *', type: 'datetime' },
  { name: 'endDate', label: 'Ends', type: 'datetime' },
  { name: 'location', label: 'Location', type: 'text', placeholder: 'Lab A-306' },
  {
    name: 'mode',
    label: 'Mode',
    type: 'select',
    options: [
      { value: 'offline', label: 'Offline' },
      { value: 'online', label: 'Online' },
      { value: 'hybrid', label: 'Hybrid' },
    ],
  },
  { name: 'category', label: 'Category', type: 'text', placeholder: 'Workshop, Talk, Contest...' },
  { name: 'registrationUrl', label: 'Registration link', type: 'url', placeholder: 'https://' },
  { name: 'description', label: 'Description', type: 'textarea', rows: 8, hint: 'Plain text; line breaks are kept.' },
  { name: 'coverImage', label: 'Cover image', type: 'image' },
  { name: 'tags', label: 'Tags', type: 'tags' },
  { name: 'slug', label: 'URL slug', type: 'text', hint: 'Optional. Generated from the title when empty.' },
  { name: 'featured', label: 'Featured', type: 'toggle' },
  { name: 'published', label: 'Published', type: 'toggle' },
];

export default function EventsAdmin() {
  return (
    <ResourceManager
      title="Events"
      intro="Workshops, talks and contests shown on the Events page."
      endpoint="/events"
      singular="Event"
      fields={FIELDS}
      defaults={{ title: '', summary: '', date: '', endDate: '', location: '', mode: 'offline', category: '', registrationUrl: '', description: '', coverImage: '', tags: [], slug: '', featured: false, published: true }}
      searchKeys={['title', 'location', 'category']}
      renderRow={(e) => (
        <div>
          <p className="truncate font-medium">{String(e.title)}</p>
          <p className="text-xs text-faint">
            {formatDateTime(String(e.date))} {e.location ? `- ${String(e.location)}` : ''}{' '}
            <span className={isUpcoming({ date: String(e.date), endDate: e.endDate as string }) ? 'text-brand' : ''}>
              ({isUpcoming({ date: String(e.date), endDate: e.endDate as string }) ? 'upcoming' : 'past'})
            </span>
          </p>
        </div>
      )}
    />
  );
}
