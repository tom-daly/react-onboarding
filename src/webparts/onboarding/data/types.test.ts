import { checklistFor, isFor, jobsFor, typesOf } from './checklist';
import { checkType } from './typeForm';
import { taskFromRow, starterFromRow } from './rows';
import { blankTask, orEveryone, rowFromDraft } from './taskForm';
import { LEE, ONSITE, REMOTE, TASKS, TYPES, board, megan } from './__fixtures__/board';
import type { ITask } from './types';

const ship: ITask = { ...TASKS[0], id: 20, title: 'Ship a laptop', owners: [LEE], typeIds: [REMOTE.id] };
const vpn: ITask = { ...TASKS[0], id: 21, title: 'Set up the VPN', typeIds: [REMOTE.id] };
const badge: ITask = { ...TASKS[0], id: 22, title: 'Collect your badge', typeIds: [ONSITE.id] };
const typed = board([], { tasks: TASKS.concat(ship, vpn, badge) });

const titles = (typeId: number | undefined, whose: 'own' | 'all' = 'all'): string[] =>
  checklistFor(megan({ typeId }), typed, '2026-10-05', whose).groups
    .reduce<string[]>((out, g) => out.concat(g.items.map(i => i.task.title)), []);

describe('employee types', () => {
  it('give each new starter the tasks for their type and the tasks for everyone', () => {
    expect(titles(REMOTE.id)).toEqual(expect.arrayContaining(['Read the handbook', 'Ship a laptop', 'Set up the VPN']));
    expect(titles(REMOTE.id)).not.toContain('Collect your badge');
    expect(titles(ONSITE.id)).toContain('Collect your badge');
    expect(titles(ONSITE.id)).not.toContain('Set up the VPN');
  });

  it('give someone with no type only the tasks for everyone', () => {
    expect(titles(undefined)).toHaveLength(4);
  });

  it('keep jobs others do off their own board, and only make jobs for the right types', () => {
    expect(titles(REMOTE.id, 'own')).not.toContain('Ship a laptop');
    expect(jobsFor(LEE.id, typed, [megan({ typeId: REMOTE.id })], '2026-10-05')).toHaveLength(1);
    expect(jobsFor(LEE.id, typed, [megan({ typeId: ONSITE.id })], '2026-10-05')).toHaveLength(0);
  });

  it('ignore a type that is no longer there', () => {
    expect(typesOf({ ...vpn, typeIds: [999, REMOTE.id] }, TYPES)).toEqual([REMOTE]);
    expect(isFor({ ...vpn, typeIds: [999] }, undefined, TYPES)).toBe(true);
  });

  it('are read from the rows and saved back', () => {
    expect(taskFromRow({ Id: 1, Title: 'A', TaskTypesId: [71, 72] }).typeIds).toEqual([71, 72]);
    expect(taskFromRow({ Id: 1, Title: 'A', TaskTypesId: { results: [71] } }).typeIds).toEqual([71]);
    expect(taskFromRow({ Id: 1, Title: 'A' }).typeIds).toEqual([]);
    expect(starterFromRow({ Id: 1, Title: 'A', StarterTypeId: 71 }).typeId).toBe(71);
    expect(rowFromDraft({ ...blankTask([]), title: 'A', typeIds: [71] }, []).TaskTypesId).toEqual([71]);
  });

  it('mean everyone once a task has them all, so types added later get it, unless there is only one', () => {
    expect(orEveryone([72, 71], [71, 72])).toEqual([]);
    expect(orEveryone([71], [71, 72])).toEqual([71]);
    expect(orEveryone([71], [71])).toEqual([71]);
  });

  it('need a name no other type has', () => {
    expect(checkType({ name: ' ' }, TYPES)).toBeDefined();
    expect(checkType({ name: 'remote' }, TYPES)).toContain('remote');
    expect(checkType({ id: REMOTE.id, name: 'Remote' }, TYPES)).toBeUndefined();
    expect(checkType({ name: 'Contractor' }, TYPES)).toBeUndefined();
  });
});
