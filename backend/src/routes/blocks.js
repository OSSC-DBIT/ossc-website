import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { isValidEmail, isValidPhone, normalizeEmail, normalizePhone } from '../lib/application.js';
import { normalizeUsn } from '../lib/usn.js';
import { HttpError, parse } from '../lib/util.js';
import { Applicant } from '../models/Applicant.js';
import { Application } from '../models/Application.js';
import { Block } from '../models/Block.js';
import { findBlock, identifiers } from '../services/blocks.js';

export const blocksRouter = Router();
blocksRouter.use(requireAuth);

blocksRouter.get('/', async (_req, res) => {
  res.json({ items: await Block.find().sort({ createdAt: -1 }).lean() });
});

const id = z.string().refine((v) => mongoose.isValidObjectId(v), 'Invalid id');
const text = (max) => z.string().trim().max(max).default('');
const blockInput = z.object({
  reason: text(500),
  // Either someone in the system...
  applicationId: id.optional(),
  applicantId: id.optional(),
  // ...or typed in.
  name: text(100),
  email: text(254).transform(normalizeEmail).refine((v) => !v || isValidEmail(v), 'Enter a valid email'),
  usn: text(30).transform(normalizeUsn),
  phone: text(30).refine((v) => !v || isValidPhone(normalizePhone(v)), 'Enter a valid 10-digit mobile number').transform((v) => (v ? normalizePhone(v) : '')),
  github: text(100).transform((v) => v.replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, '').replace(/^@/, '').replace(/\/.*$/, '').toLowerCase()),
});

/** Blocks a person by application, by sign-in, or by typed-in details. */
blocksRouter.post('/', async (req, res) => {
  const input = parse(blockInput, req.body);
  let { name } = input;
  let ids = {
    emails: input.email ? [input.email] : [],
    usns: input.usn ? [input.usn] : [],
    phones: input.phone ? [input.phone] : [],
    githubLogins: input.github ? [input.github] : [],
    identities: [],
  };
  if (input.applicationId || input.applicantId) {
    const application = input.applicationId ? await Application.findById(input.applicationId).lean() : null;
    if (input.applicationId && !application) throw new HttpError(404, 'Application not found');
    const applicantId = application?.applicant ?? input.applicantId;
    const [applicant, applications] = await Promise.all([Applicant.findById(applicantId).lean(), Application.find({ applicant: applicantId }).sort({ createdAt: -1 }).lean()]);
    if (!applicant && !applications.length) throw new HttpError(404, 'Person not found');
    ids = identifiers(applicant, applications);
    name = applications[0]?.fullName || applicant?.name || '';
  }
  if (!Object.values(ids).some((v) => v.length)) throw new HttpError(400, 'Enter an email, USN, phone or GitHub username to block');
  if (await findBlock(ids)) throw new HttpError(409, 'This person is already blocked');
  res.status(201).json({ item: await Block.create({ ...ids, name, reason: input.reason, by: req.admin.email }) });
});

blocksRouter.delete('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Not found');
  if (!(await Block.findByIdAndDelete(req.params.id))) throw new HttpError(404, 'Not found');
  res.status(204).end();
});
