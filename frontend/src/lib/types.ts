export interface Links {
  github: string;
  discord: string;
  linkedin: string;
  whatsapp: string;
  instagram: string;
  youtube: string;
}

export interface SiteSettings {
  name: string;
  shortName: string;
  tagline: string;
  college: string;
  department: string;
  heroTitle: string;
  heroSubtitle: string;
  about: string;
  mission: string;
  vision: string;
  location: string;
  hours: string;
  email: string;
  links: Links;
  recruitment: Recruitment;
  /** The core team drive; `drive` is empty when there is none. */
  coreRecruitment: Recruitment;
  stats: { value: string; label: string }[];
  domains: { title: string; description: string; tags: string[] }[];
  highlights: { title: string; description: string }[];
  faqs: { q: string; a: string }[];
  achievements: { title: string; description: string; date: string; link: string }[];
}

export interface EventItem {
  _id: string;
  title: string;
  slug: string;
  summary: string;
  description: string;
  date: string;
  endDate?: string | null;
  location: string;
  mode: 'offline' | 'online' | 'hybrid';
  category: string;
  coverImage: string;
  registrationUrl: string;
  tags: string[];
  featured: boolean;
  published: boolean;
}

export type MemberGroup = 'faculty' | 'core' | 'mentor' | 'member' | 'alumni';

export interface Member {
  _id: string;
  name: string;
  role: string;
  group: MemberGroup;
  domain: string;
  batch: string;
  bio: string;
  avatar: string;
  github: string;
  linkedin: string;
  website: string;
  order: number;
  published: boolean;
}

export interface RepoInfo {
  name: string;
  fullName: string;
  description: string;
  url: string;
  homepage: string;
  language: string;
  topics: string[];
  stars: number;
  forks: number;
  openIssues: number;
  archived: boolean;
  fork: boolean;
  pushedAt: string;
  license: string;
}

export interface Project {
  _id: string;
  name: string;
  description: string;
  repo: string;
  homepage: string;
  image: string;
  tags: string[];
  maintainers: string[];
  status: 'active' | 'maintained' | 'archived';
  featured: boolean;
  order: number;
  published: boolean;
  github?: RepoInfo | null;
}

export interface Contributor {
  login: string;
  avatarUrl: string;
  url: string;
  contributions: number;
  repos: number;
}

export interface ContributionOrg {
  login: string;
  name: string;
  avatarUrl: string;
  url: string;
  description: string;
  type: 'Organization' | 'User';
  followers: number;
  prCount: number;
  contributorCount: number;
  contributors: string[];
  repoCount: number;
  lastMergedAt: string | null;
}

export interface ContributionPerson {
  login: string;
  name: string;
  avatarUrl: string;
  prCount: number;
  orgCount: number;
  organizations: { owner: string; prCount: number }[];
  recent: { repo: string; owner: string; number: number; title: string; url: string; mergedAt: string }[];
  monthly: number[];
  syncedAt: string | null;
}

export interface ContributionsOverview {
  totals: { prs: number; orgs: number; contributors: number; members: number };
  organizations: ContributionOrg[];
  contributors: ContributionPerson[];
  monthly: { month: string; prs: number }[];
  weekly: { week: string; prs: number }[];
  recent: { repo: string; owner: string; number: number; title: string; url: string; mergedAt: string; login: string; name: string; avatarUrl: string }[];
  syncedAt: string | null;
}

export interface GithubOverview {
  org: { login: string; name: string; description: string; avatarUrl: string; url: string };
  repos: RepoInfo[];
  contributors: Contributor[];
  totals: { repos: number; stars: number; forks: number; contributors: number; contributions: number };
  fetchedAt: string;
  stale?: boolean;
  authenticated: boolean;
}

/** 'members': joining the club. 'core': applying for the core team. */
export type DriveKind = 'members' | 'core';

export interface Recruitment {
  open: boolean;
  closesAt: string;
  closedMessage: string;
  drive: string;
  kind: DriveKind;
  positions: string[];
}

/** 'shortlisted' is shown as "Accepted" (may write the test), 'accepted' as "Selected" (in the club). */
export type ApplicationStatus = 'pending' | 'under_review' | 'shortlisted' | 'accepted' | 'rejected';

export interface Application {
  _id: string;
  email: string;
  fullName: string;
  year: string;
  entryType: 'regular' | 'lateral';
  section: string;
  usn: string;
  course: string;
  phone: string;
  github?: { providerId: string; login: string; url: string; email: string };
  linkedin?: { providerId: string; name: string; email: string };
  languages: string[];
  extraLinks: { label: string; url: string }[];
  about: string;
  consent?: { acceptedAt: string; version: string };
  status: ApplicationStatus;
  decidedAt?: string;
  decidedBy?: string;
  drive?: string;
  kind?: DriveKind;
  /** Core team drives only. */
  position?: string;
  experience?: string;
  /** Admin list only. */
  blocked?: boolean;
  /** Admin responses only. */
  history?: { status: ApplicationStatus; reason?: string; testDate?: string; testTime?: string; testVenue?: string; by: string; at: string }[];
  notification?: { status: 'sending' | 'sent' | 'failed' | 'not_configured' | 'skipped'; error?: string; at: string };
  /** Applicant responses only: whether the decision email went out. */
  emailed?: boolean;
  /** Applicant responses only: the screening test they are invited to. */
  test?: { date: string; time: string; venue: string };
  createdAt: string;
  updatedAt: string;
}

export type OAuthProvider = 'google' | 'github' | 'linkedin';

export interface LinkedIdentity {
  provider: OAuthProvider;
  email: string;
  name: string;
  login: string;
  profileUrl: string;
  linkedAt: string;
}

export interface ApplicantSession {
  id: string;
  email: string;
  name: string;
  identities: LinkedIdentity[];
  /** The drive `application` and `locked` are about. */
  kind: DriveKind;
  /** Current drives this person has applied in. */
  applied: DriveKind[];
  application: Application | null;
  /** Set when a decision blocks submitting in the current drive. */
  locked: 'shortlisted' | 'accepted' | 'rejected' | null;
  /** Applications in earlier drives. */
  past: { _id: string; drive: string; status: ApplicationStatus; createdAt: string }[];
  /** An admin has blocked this person from applying. */
  blocked: boolean;
}

export interface BlockEntry {
  _id: string;
  name: string;
  reason: string;
  emails: string[];
  usns: string[];
  phones: string[];
  githubLogins: string[];
  by: string;
  createdAt: string;
}

export interface ApplyDrive {
  kind: DriveKind;
  positions: string[];
  window: { open: boolean; closesAt: string | null; message: string };
}

export interface ApplyOptions {
  /** The members drive, and the core team one when there is one. */
  drives: ApplyDrive[];
  providers: OAuthProvider[];
  profileProviders: OAuthProvider[];
  policyVersion: string;
  years: string[];
  courses: string[];
  extraLabels: string[];
  languages: string[];
  noLanguage: string;
  maxLanguages: number;
  usn: { collegeCode: string; branchCodes: Record<string, string[]> };
  whatsapp: string;
  discord: string;
}

export interface AuditEntry {
  _id: string;
  at: string;
  adminEmail: string;
  method: string;
  path: string;
}

export interface Admin {
  _id: string;
  name: string;
  email: string;
  passwordless?: boolean;
  identities: { provider: OAuthProvider; email?: string; login?: string }[];
  lastLoginAt?: string;
  createdAt: string;
}
