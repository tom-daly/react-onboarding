import type { SPFI } from '../sp';
import { deleteType, giveTask, loadBoard, saveTask } from './board';
import { blankTask } from './taskForm';

type FakeRow = Record<string, unknown> & { Id: number };

const IDS = {
  sections: 'sections', columns: 'columns', types: 'types', tasks: 'tasks', starters: 'starters', progress: 'progress'
};

/* Just enough of a site: rows by list, remembering every change. `noColumn` is a column reads are refused for. */
function site(rows: Record<string, FakeRow[]>, noColumn?: string): { sp: SPFI; log: unknown[][] } {
  const log: unknown[][] = [];
  const items = (list: string): unknown => {
    const query = (fields: string[]): unknown => {
      const run = async (): Promise<FakeRow[]> => {
        if (noColumn && fields.indexOf(noColumn) > -1) throw Object.assign(new Error('No such column'), { status: 400 });
        return rows[list] || [];
      };
      return Object.assign(run, { top: () => query(fields), expand: () => query(fields), orderBy: () => query(fields) });
    };
    return {
      select: (...fields: string[]) => query(fields),
      add: async (row: unknown) => { log.push(['add', list, row]); return { Id: 99 }; },
      getById: (id: number) => ({
        select: () => async () => (rows[list] || []).filter(r => r.Id === id)[0],
        update: async (row: unknown) => { log.push(['update', list, id, row]); },
        delete: async () => { log.push(['delete', list, id]); }
      })
    };
  };
  const sp = { web: { lists: { getById: (id: string) => ({ items: items(id) }) } } };
  return { sp: sp as unknown as SPFI, log };
}

describe('deleteType', () => {
  it('works from the lists as they are now: switches off tasks only for it, and keeps the rest for their other types', async () => {
    const { sp, log } = site({
      types: [{ Id: 71 }, { Id: 72 }],
      tasks: [{ Id: 1, TaskTypesId: [71] }, { Id: 2, TaskTypesId: [71, 72] }, { Id: 3, TaskTypesId: [72] }, { Id: 4 }],
      starters: [{ Id: 10, StarterTypeId: 71 }, { Id: 11, StarterTypeId: 72 }]
    });
    await deleteType(sp, IDS, 71);
    expect(log).toEqual([
      ['update', 'tasks', 1, { TaskTypesId: [], TaskActive: false }],
      ['update', 'tasks', 2, { TaskTypesId: [72] }],
      ['update', 'starters', 10, { StarterTypeId: null }],
      ['delete', 'types', 71]
    ]);
  });
});

describe('deleteType, with a type already gone by hand', () => {
  it('still switches off a task left with no type that exists', async () => {
    const { sp, log } = site({ types: [{ Id: 71 }], tasks: [{ Id: 1, TaskTypesId: [71, 999] }] });
    await deleteType(sp, IDS, 71);
    expect(log[0]).toEqual(['update', 'tasks', 1, { TaskTypesId: [], TaskActive: false }]);
  });
});

describe('saveTask', () => {
  const draft = { ...blankTask([]), title: 'Set up the VPN', typeIds: [71] };

  it('stops when a picked employee type has been deleted meanwhile, rather than giving the task to everyone', async () => {
    const { sp, log } = site({ types: [{ Id: 72 }] });
    await expect(saveTask(sp, IDS, draft)).rejects.toThrow('has been deleted');
    expect(log).toEqual([]);
  });

  it('saves when the type is still there', async () => {
    const { sp, log } = site({ types: [{ Id: 71 }] });
    await saveTask(sp, IDS, draft);
    expect(log[0][2]).toMatchObject({ TaskTypesId: [71] });
  });

  it('never turns a task for every type left into one for everyone while saving something else', async () => {
    const { sp, log } = site({ types: [{ Id: 71 }, { Id: 72 }] });
    await saveTask(sp, IDS, { ...draft, typeIds: [71, 72] });
    expect(log[0][2]).toMatchObject({ TaskTypesId: [71, 72] });
  });

  it('leaves the column out on a site that has no employee types list yet', async () => {
    const { sp, log } = site({});
    await saveTask(sp, { ...IDS, types: undefined }, { ...draft, typeIds: [] });
    expect(log[0][2]).not.toHaveProperty('TaskTypesId');
  });
});

describe('giveTask', () => {
  const types = [{ Id: 71 }, { Id: 72 }, { Id: 73 }];

  it('makes it for everyone once every type has it', async () => {
    const { sp, log } = site({ types, tasks: [{ Id: 1, TaskTypesId: [71, 73] }] });
    await giveTask(sp, IDS, 1, 72);
    expect(log).toEqual([['update', 'tasks', 1, { TaskTypesId: [] }]]);
  });

  it('adds the type to the ones the task has now', async () => {
    const { sp, log } = site({ types, tasks: [{ Id: 1, TaskTypesId: [71] }] });
    await giveTask(sp, IDS, 1, 72);
    expect(log).toEqual([['update', 'tasks', 1, { TaskTypesId: [71, 72] }]]);
  });

  it('leaves a task that has since been given to everyone as it is, rather than limiting it', async () => {
    const { sp, log } = site({ types, tasks: [{ Id: 1, TaskTypesId: [] }] });
    await giveTask(sp, IDS, 1, 72);
    expect(log).toEqual([]);
  });

  it('stops when the type has been deleted meanwhile', async () => {
    const { sp, log } = site({ types: [{ Id: 71 }], tasks: [{ Id: 1, TaskTypesId: [71] }] });
    await expect(giveTask(sp, IDS, 1, 72)).rejects.toThrow('has been deleted');
    expect(log).toEqual([]);
  });
});

describe('loadBoard', () => {
  const rows = { types: [{ Id: 71, Title: 'Remote' }], tasks: [{ Id: 1, Title: 'A', TaskTypesId: [71] }] };

  it('reads the employee types', async () => {
    expect((await loadBoard(site(rows).sp, IDS)).types).toEqual([{ id: 71, name: 'Remote' }]);
  });

  it('carries on without employee types when their list or column isn\'t there yet', async () => {
    expect((await loadBoard(site({ tasks: rows.tasks }, 'TaskTypesId').sp, { ...IDS, types: undefined })).tasks).toHaveLength(1);
    const part = await loadBoard(site(rows, 'StarterTypeId').sp, IDS);
    expect([part.types, part.hasTypes]).toEqual([[], false]);
  });
});
