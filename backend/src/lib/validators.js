import { z } from 'zod';

// http(s) URL or a site-relative path such as /uploads/x.png. Blocks javascript: and data: URLs.
export const safeUrl = z
  .string()
  .trim()
  .max(2048)
  .refine((v) => v === '' || /^https?:\/\/[^\s]+$/i.test(v) || /^\/(?!\/)[^\s]*$/.test(v), {
    message: 'Must be an http(s) URL or a path starting with /',
  });

export const httpUrl = z
  .string()
  .trim()
  .max(2048)
  .refine((v) => v === '' || /^https?:\/\/[^\s]+$/i.test(v), { message: 'Must be an http(s) URL' });

const text = (max) => z.string().trim().max(max);
const tags = z.array(text(40)).max(20);

const dateLike = z.union([z.string(), z.date()]).pipe(z.coerce.date());

export const eventInput = z.object({
  title: text(160).min(1),
  // Empty means "generate from the title".
  slug: z
    .union([
      z.literal(''),
      text(160).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Lowercase letters, numbers and hyphens only'),
    ])
    .optional(),
  summary: text(400).default(''),
  description: text(20000).default(''),
  date: dateLike,
  endDate: dateLike.nullable().optional(),
  location: text(200).default(''),
  mode: z.enum(['offline', 'online', 'hybrid']).default('offline'),
  category: text(60).default(''),
  coverImage: safeUrl.default(''),
  registrationUrl: httpUrl.default(''),
  tags: tags.default([]),
  featured: z.boolean().default(false),
  published: z.boolean().default(true),
});

// Accepts a bare username or a pasted profile link (github.com/name, https://github.com/name/).
const githubHandle = z.preprocess(
  (v) =>
    typeof v === 'string'
      ? v
          .trim()
          .replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, '')
          .replace(/^@/, '')
          .replace(/[/?#].*$/, '')
      : v,
  z
    .string()
    .max(39)
    .refine((v) => v === '' || /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(v), {
      message: 'Enter a GitHub username or profile link, e.g. github.com/octocat',
    }),
);

// LinkedIn profile link; "linkedin.com/in/name" without https:// is accepted and completed.
const linkedinUrl = z.preprocess(
  (v) => (typeof v === 'string' && /^(?:www\.)?linkedin\.com\//i.test(v.trim()) ? `https://${v.trim()}` : v),
  httpUrl.refine((v) => v === '' || /^https?:\/\/([a-z]{2,3}\.)?(www\.)?linkedin\.com\//i.test(v), {
    message: 'Enter a LinkedIn profile link, e.g. https://www.linkedin.com/in/name',
  }),
);

export const memberInput = z.object({
  name: text(100).min(1),
  role: text(100).default(''),
  group: z.enum(['faculty', 'core', 'mentor', 'member', 'alumni']).default('member'),
  domain: text(80).default(''),
  batch: text(40).default(''),
  bio: text(600).default(''),
  avatar: safeUrl.default(''),
  github: githubHandle.default(''),
  linkedin: linkedinUrl.default(''),
  website: httpUrl.default(''),
  order: z.coerce.number().int().min(-10000).max(10000).default(0),
  published: z.boolean().default(true),
});

export const projectInput = z.object({
  name: text(120).min(1),
  description: text(1000).default(''),
  repo: z
    .string()
    .trim()
    .max(140)
    .refine((v) => v === '' || /^[\w.-]+\/[\w.-]+$/.test(v), { message: 'Use owner/name, e.g. OSSC-DBIT/website' })
    .default(''),
  homepage: httpUrl.default(''),
  image: safeUrl.default(''),
  tags: tags.default([]),
  maintainers: z.array(githubHandle).max(20).default([]),
  status: z.enum(['active', 'maintained', 'archived']).default('active'),
  featured: z.boolean().default(false),
  order: z.coerce.number().int().min(-10000).max(10000).default(0),
  published: z.boolean().default(true),
});

const recruitment = z.object({
  open: z.boolean(),
  // ISO date-time or empty for "no deadline".
  closesAt: z
    .string()
    .trim()
    .max(40)
    .refine((v) => v === '' || !Number.isNaN(new Date(v).getTime()), { message: 'Invalid date' }),
  closedMessage: text(400),
  // Name of the current drive. A decision locks an applicant only within its own drive.
  drive: text(60).default(''),
  kind: z.enum(['members', 'core']).default('members'),
  positions: z.array(text(60)).max(20).default([]),
});

export const settingsInput = z.object({
  name: text(120).min(1),
  shortName: text(20).min(1),
  tagline: text(200),
  college: text(200),
  department: text(200),
  heroTitle: text(200),
  heroSubtitle: text(600),
  about: text(3000),
  mission: text(3000),
  vision: text(3000),
  location: text(200),
  hours: text(200),
  email: z.union([z.literal(''), z.email().max(160)]),
  links: z.object({
    github: httpUrl,
    discord: httpUrl,
    linkedin: httpUrl,
    whatsapp: httpUrl,
    instagram: httpUrl,
    youtube: httpUrl,
  }),
  recruitment,
  // Missing when the page was open since before core drives had their own window.
  coreRecruitment: recruitment.optional(),
  stats: z.array(z.object({ value: text(20).min(1), label: text(60).min(1) })).max(8),
  domains: z
    .array(z.object({ title: text(100).min(1), description: text(800), tags }))
    .max(12),
  highlights: z.array(z.object({ title: text(100).min(1), description: text(600) })).max(12),
  faqs: z.array(z.object({ q: text(200).min(1), a: text(1500).min(1) })).max(30),
  // Club achievements shown on the home page (hackathon wins, GSoC selections, talks...).
  achievements: z
    .array(
      z.object({
        title: text(140).min(1),
        description: text(400).default(''),
        date: text(40).default(''),
        link: httpUrl.default(''),
      }),
    )
    .max(24)
    .default([]),
});

export const loginInput = z.object({
  email: z.email().max(160),
  password: z.string().min(1).max(200),
});

export const passwordInput = z.object({
  // Empty only for an admin who has no password yet.
  currentPassword: z.string().max(200).default(''),
  newPassword: z.string().min(10, 'Use at least 10 characters').max(200),
});

export const adminInput = z.object({
  name: text(80).min(1),
  email: z.email().max(160),
  // Empty: they sign in with Google, GitHub or LinkedIn.
  password: z.union([z.literal(''), z.string().min(10, 'Use at least 10 characters').max(200)]).default(''),
});
