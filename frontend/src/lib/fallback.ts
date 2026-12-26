import type { SiteSettings } from './types';

// Used only when the API is unreachable, so the shell still renders. Real content
// comes from the database and is edited in Admin > Site content.
export const FALLBACK_SETTINGS: SiteSettings = {
  name: 'OpenSource Students Club',
  shortName: 'OSSC',
  tagline: 'Engineering Beyond the Classroom',
  college: 'Don Bosco Institute of Technology, Bangalore',
  department: 'Department of Computer Science and Engineering',
  heroTitle: 'Engineering beyond the classroom',
  heroSubtitle: '',
  about: '',
  mission: '',
  vision: '',
  location: '',
  hours: '',
  email: '',
  links: { github: 'https://github.com/OSSC-DBIT', discord: '', linkedin: '', whatsapp: '', instagram: '', youtube: '' },
  recruitment: { open: false, closesAt: '', closedMessage: '', drive: '', kind: 'members', positions: [] },
  coreRecruitment: { open: false, closesAt: '', closedMessage: '', drive: '', kind: 'core', positions: [] },
  stats: [],
  domains: [],
  highlights: [],
  faqs: [],
  achievements: [],
};
