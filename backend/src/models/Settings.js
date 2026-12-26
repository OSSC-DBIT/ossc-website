import mongoose from 'mongoose';

// Default site content, taken from the club's existing site (C:\Projects\linux-club).
// Everything here is editable from Admin > Site content.
export const DEFAULT_SETTINGS = {
  name: 'OpenSource Students Club',
  shortName: 'OSSC',
  tagline: 'Engineering Beyond the Classroom',
  college: 'Don Bosco Institute of Technology, Bangalore',
  department: 'Department of Computer Science and Engineering',
  heroTitle: 'Engineering beyond the classroom',
  heroSubtitle:
    'A student-run open source community at DBIT. DSA, open source projects, Linux and AI, with real pull requests instead of slides.',
  about:
    'A student-run technical club under the Department of Computer Science and Engineering. We practise DSA, build open source projects and get our code merged upstream.',
  mission:
    'Build a place where students learn by doing: Ubuntu-first engineering, Git from week two, club projects in a public GitHub org, then upstream work like Hacktoberfest and mentored GSoC proposals.',
  vision:
    'A community where beginners can start without hesitation and experienced members still find new challenges.',
  location: 'Lab A-306 or Lab A-228',
  hours: '4:00 PM - 6:00 PM on working days',
  email: '',
  links: {
    github: 'https://github.com/OSSC-DBIT',
    discord: 'https://discord.gg/AC276UE4NF',
    linkedin: 'https://www.linkedin.com/company/lossc-dbit/',
    whatsapp: 'https://chat.whatsapp.com/IF6XtTwx8ZBD52uUIs5Xjz',
    instagram: '',
    youtube: '',
  },
  recruitment: {
    open: false,
    closesAt: '',
    closedMessage: 'Applications are closed right now. Follow the Discord for the next recruitment drive.',
    drive: '',
    kind: 'members',
    positions: [],
  },
  // The core team drive. It can be open at the same time as the members drive; an empty name
  // means there is none.
  coreRecruitment: {
    open: false,
    closesAt: '',
    closedMessage: 'Core team applications are closed right now.',
    drive: '',
    kind: 'core',
    positions: [],
  },
  stats: [
    { value: '5', label: 'Tracks' },
    { value: '10', label: 'Core-team mentors' },
    { value: '20-25', label: 'Members per drive' },
  ],
  domains: [
    {
      title: 'DSA',
      description: 'A defined syllabus, peer mentoring and internal contests. Solve in any language.',
      tags: ['Problem solving', 'Contests', 'LeetCode', 'Codeforces'],
    },
    {
      title: 'Open source projects',
      description: 'Club projects in a public GitHub org, then upstream work: Hacktoberfest and mentored GSoC proposals.',
      tags: ['Git', 'GitHub', 'Hacktoberfest', 'GSoC'],
    },
    {
      title: 'AI and agents',
      description: 'Python for AI, open models, LLM APIs and building agents with tools, retrieval and memory.',
      tags: ['Python', 'LLM APIs', 'Agents', 'Open models'],
    },
    {
      title: 'Web and app development',
      description: 'Frontend, backend and mobile apps, shipped and deployed.',
      tags: ['React', 'Node', 'APIs', 'Deployment'],
    },
    {
      title: 'Linux and systems',
      description: 'Ubuntu, the shell, networking, containers and CI/CD.',
      tags: ['Ubuntu', 'Shell', 'Docker', 'CI/CD'],
    },
  ],
  highlights: [
    {
      title: 'DSA',
      description:
        'Problem sets on a defined syllabus, peer and senior mentoring, and internal contests. Solve in any language.',
    },
    {
      title: 'Open source in public',
      description:
        'Git from week two, club projects in a public GitHub org, then upstream work: Hacktoberfest and mentored GSoC proposals.',
    },
    {
      title: 'Fair monthly evaluation',
      description:
        'Published scoring on attendance, tasks, Git activity and initiative, with written feedback and appeal to faculty.',
    },
    {
      title: 'Hackathon teams',
      description:
        'Trained teams for inter-college and national hackathons. High monthly scorers get priority and project ownership.',
    },
    {
      title: 'Ubuntu-first engineering',
      description:
        'Ubuntu is the working environment: native, dual-boot or WSL. Shell, permissions, processes and SSH are checked hands-on in the first month.',
    },
    {
      title: 'Room for juniors',
      description:
        'A Linux and Git baseline comes first. 1st to 3rd sem start from programming fundamentals, so nobody is left behind.',
    },
  ],
  faqs: [
    {
      q: 'Who can join?',
      a: 'Any DBIT student, from every branch and 1st to 4th year.',
    },
    {
      q: 'Do I need a laptop with Linux?',
      a: 'Bring a laptop if you have one. Ubuntu is the working environment and the team helps you set it up natively, as a dual-boot or through WSL in the first week.',
    },
    {
      q: 'How are members evaluated?',
      a: 'Every month, on attendance, tasks, technical progress, Git activity, initiative and collaboration, with written feedback and appeal to faculty.',
    },
  ],
  // Added by admins in Site content; empty until the club records its first ones.
  achievements: [],
};

const settingsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'site' },
    // Validated by zod at the API boundary; stored as one document.
    data: { type: mongoose.Schema.Types.Mixed, default: () => structuredClone(DEFAULT_SETTINGS) },
  },
  { timestamps: true, minimize: false },
);

export const Settings = mongoose.models.Settings || mongoose.model('Settings', settingsSchema);

/** One drive of each kind. Older databases had a single drive, which could be either kind. */
function recruitmentSlots(defaults, data) {
  let members = data.recruitment || {};
  let core = data.coreRecruitment || {};
  if (members.kind === 'core' && !core.drive) {
    core = members;
    members = {};
  }
  return {
    recruitment: { ...defaults.recruitment, ...members, kind: 'members', positions: [] },
    coreRecruitment: { ...defaults.coreRecruitment, ...core, kind: 'core' },
  };
}

export async function getSiteSettings() {
  const doc = await Settings.findOne({ key: 'site' }).lean();
  const defaults = structuredClone(DEFAULT_SETTINGS);
  const data = doc?.data || {};
  // Merge so newly added default keys appear for older databases.
  return {
    ...defaults,
    ...data,
    links: { ...defaults.links, ...(data.links || {}) },
    ...recruitmentSlots(defaults, data),
  };
}
