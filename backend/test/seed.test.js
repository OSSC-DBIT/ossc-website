import { expect, it } from 'vitest';
import { adminAgent, app, request } from './helpers.js';
import { seedFacultyLeads } from '../src/db.js';
import { Member } from '../src/models/Member.js';

const faculty = async () => (await request(app).get('/api/members')).body.items.map((m) => [m.name, m.role, m.group]);

it('adds the faculty leads once, and never restores a deleted one', async () => {
  await seedFacultyLeads();
  expect(await faculty()).toEqual([['Dr Dheeraj D', 'Convener', 'faculty'], ['Mr Bharath A', 'Coordinator', 'faculty']]);
  const admin = await adminAgent();
  const { _id } = await Member.findOne({ name: 'Mr Bharath A' });
  await admin.delete(`/api/members/${_id}`);
  await seedFacultyLeads();
  expect(await faculty()).toHaveLength(1);
});

it('leaves faculty entered by hand alone', async () => {
  await Member.create({ name: 'Prof X', group: 'faculty' });
  await seedFacultyLeads();
  expect(await faculty()).toEqual([['Prof X', '', 'faculty']]);
});

it('moves an imported core member instead of listing them twice', async () => {
  await Member.create({ name: 'Bharatha375', role: 'Core member', group: 'core', github: 'bharatha375', avatar: '/uploads/b.png' });
  await seedFacultyLeads();
  const items = await Member.find({ github: /^bharatha375$/i }).lean();
  expect(items).toHaveLength(1);
  expect(items[0]).toMatchObject({ name: 'Mr Bharath A', role: 'Coordinator', group: 'faculty', avatar: '/uploads/b.png', published: true });
});
