import { Application } from '../models/Application.js';
import { Block } from '../models/Block.js';

const uniq = (list) => [...new Set(list.filter(Boolean))];

/** Everything that identifies a person, from their sign-in record and/or applications. */
export function identifiers(applicant, applications = []) {
  const identities = (applicant?.identities ?? []).map((i) => ({ provider: i.provider, providerId: i.providerId }));
  for (const a of applications) {
    if (a.github?.providerId) identities.push({ provider: 'github', providerId: a.github.providerId });
    if (a.linkedin?.providerId) identities.push({ provider: 'linkedin', providerId: a.linkedin.providerId });
  }
  const seen = new Set();
  return {
    emails: uniq([applicant?.primaryEmail, ...(applicant?.emails ?? []), ...applications.map((a) => a.email)]),
    usns: uniq(applications.map((a) => a.usn)),
    phones: uniq(applications.map((a) => a.phone)),
    githubLogins: uniq([...(applicant?.identities ?? []).filter((i) => i.provider === 'github').map((i) => i.login), ...applications.map((a) => a.github?.login)].map((l) => l?.toLowerCase())),
    identities: identities.filter((i) => {
      const key = `${i.provider}:${i.providerId}`;
      return !seen.has(key) && seen.add(key);
    }),
  };
}

/** The first block sharing any identifier with this person, or null. */
export function matchBlock(blocks, ids) {
  const shares = (a, b) => a.some((x) => b.includes(x));
  return (
    blocks.find(
      (b) =>
        shares(b.emails, ids.emails) ||
        shares(b.usns, ids.usns) ||
        shares(b.phones, ids.phones) ||
        shares(b.githubLogins, ids.githubLogins) ||
        b.identities.some((x) => ids.identities.some((y) => x.provider === y.provider && x.providerId === y.providerId)),
    ) ?? null
  );
}

export async function findBlock(ids) {
  const or = [
    ...['emails', 'usns', 'phones', 'githubLogins'].filter((k) => ids[k].length).map((k) => ({ [k]: { $in: ids[k] } })),
    ...ids.identities.map((i) => ({ identities: { $elemMatch: i } })),
  ];
  return or.length ? Block.findOne({ $or: or }).lean() : null;
}

/** Block for a signed-in applicant; `extra` adds the USN and phone being submitted. */
export async function applicantBlock(applicant, extra = {}) {
  const ids = identifiers(applicant, await Application.find({ applicant: applicant._id }).lean());
  if (extra.usn) ids.usns.push(extra.usn);
  if (extra.phone) ids.phones.push(extra.phone);
  return findBlock(ids);
}
