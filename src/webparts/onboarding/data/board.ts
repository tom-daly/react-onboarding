import type { SPFI } from '../sp';
import type { ListIds } from '../setup/schema';
import type { IBoard, IBoardColumn, ISection, IStarter, ITask, ITick } from './types';
import type { ITaskDraft } from './taskForm';
import type { IStarterDraft, IPersonPick } from './starterForm';
import {
  COLUMN_FIELDS, Row, SECTION_FIELDS, STARTER_FIELDS, STARTER_PEOPLE, TASK_FIELDS, TASK_PEOPLE, TICK_FIELDS,
  TYPE_FIELDS, columnFromRow, idsFrom, sectionFromRow, starterFromRow, taskFromRow, tickFromRow, typeFromRow
} from './rows';
import { orEveryone, rowFromDraft } from './taskForm';
import { IColumnDraft, IOrderChange, ISectionDraft, columnRow, sectionRow } from './setupForms';
import { ITypeDraft, typeRow } from './typeForm';
import { listOf } from './lists';
import { explain, isBadRequest } from '../setup/errors';
import { TOOL_DATA } from '../strings/data';

/*
 * Reading and writing the lists. Each list is read whole: the sections,
 * columns, checklist, everyone being onboarded and every tick fit easily in
 * one go.
 */

/* The most ticks read at once. The newest come first, so an old list that
   outgrows it drops the ticks of people onboarded long ago. */
const MOST_TICKS = 5000;

/**
 * Everything the page shows. A site updated from before employee types, or
 * where adding them stopped part way, loads without them until a site owner
 * puts it right, so nobody loses their checklist meanwhile.
 */
export async function loadBoard(sp: SPFI, ids: ListIds): Promise<IBoard> {
  if (!ids.types) return readBoard(sp, ids, false);
  try {
    return await readBoard(sp, ids, true);
  } catch (e) {
    // Only for a column that isn't there: any other failure must show, not pass for a site with no types.
    if (!isBadRequest(e)) throw e;
    return readBoard(sp, ids, false);
  }
}

async function readBoard(sp: SPFI, ids: ListIds, withTypes: boolean): Promise<IBoard> {
  const taskFields = TASK_FIELDS.filter(f => withTypes || f !== 'TaskTypesId');
  const starterFields = STARTER_FIELDS.filter(f => withTypes || f !== 'StarterTypeId');
  const [sections, columns, types, tasks, starters, ticks] = await Promise.all([
    listOf(sp, ids, 'sections').items.select(...SECTION_FIELDS).top(5000)(),
    listOf(sp, ids, 'columns').items.select(...COLUMN_FIELDS).top(5000)(),
    withTypes ? listOf(sp, ids, 'types').items.select(...TYPE_FIELDS).top(5000)() : Promise.resolve([]),
    listOf(sp, ids, 'tasks').items.select(...taskFields).expand(...TASK_PEOPLE).top(5000)(),
    listOf(sp, ids, 'starters').items.select(...starterFields).expand(...STARTER_PEOPLE).top(5000)(),
    listOf(sp, ids, 'progress').items.select(...TICK_FIELDS).orderBy('Id', false).top(MOST_TICKS)()
  ]);
  return {
    sections: (sections as Row[]).map(sectionFromRow),
    columns: (columns as Row[]).map(columnFromRow),
    types: (types as Row[]).map(typeFromRow),
    hasTypes: withTypes,
    tasks: (tasks as Row[]).map(taskFromRow),
    starters: (starters as Row[]).map(starterFromRow),
    ticks: (ticks as Row[]).map(tickFromRow).filter((t): t is ITick => !!t)
  };
}

/* ------------------------------------------------------------------ ticks */

/**
 * Puts a task in a column for a new starter, at a place in it when `rank` is
 * given. The row keeps the task's name as it is now.
 */
export async function addTick(
  sp: SPFI, ids: ListIds, starter: Pick<IStarter, 'id'>, task: ITask, byId: number, columnId: number, rank?: number
): Promise<ITick> {
  const added = await listOf(sp, ids, 'progress').items.add({
    Title: task.title.slice(0, 255),
    ProgressStarterId: starter.id,
    ProgressTaskId: task.id,
    ProgressColumnId: columnId,
    ...(rank === undefined ? {} : { ProgressRank: rank })
  });
  const id: number = added.Id ?? added.ID;
  return { id, starterId: starter.id, taskId: task.id, byId, columnId, rank };
}

/** Moves a task that already has a row to another column, or another place in one when `rank` is given. */
export async function setTickColumn(
  sp: SPFI, ids: ListIds, tickId: number, columnId: number, rank?: number
): Promise<void> {
  await listOf(sp, ids, 'progress').items.getById(tickId)
    .update({ ProgressColumnId: columnId, ...(rank === undefined ? {} : { ProgressRank: rank }) });
}

export async function removeTick(sp: SPFI, ids: ListIds, tickId: number): Promise<void> {
  await listOf(sp, ids, 'progress').items.getById(tickId).delete();
}

/* ------------------------------------------------------------------ tasks */

/* Every employee type there is right now, by ID. */
const typeIdsNow = async (sp: SPFI, ids: ListIds): Promise<number[]> =>
  (await listOf(sp, ids, 'types').items.select('Id').top(5000)()).map(r => r.Id as number);

/*
 * Stops a save when an employee type it picks has been deleted since the page
 * loaded. A task whose only type has gone would otherwise be for everyone.
 * Gives back every type there is now.
 */
async function checkTypesThere(sp: SPFI, ids: ListIds, typeIds: number[]): Promise<number[]> {
  if (!typeIds.length) return [];
  const there = await typeIdsNow(sp, ids);
  if (typeIds.some(id => there.indexOf(id) < 0)) throw new Error(TOOL_DATA.typeGone);
  return there;
}

/** Saves a task that passed checkTask. Returns its row's ID. */
export async function saveTask(sp: SPFI, ids: ListIds, draft: ITaskDraft): Promise<number> {
  const list = listOf(sp, ids, 'tasks');
  await checkTypesThere(sp, ids, draft.typeIds);
  const ownerIds = await Promise.all(draft.owners.map(o => siteUserId(sp, o)));
  const row = rowFromDraft(draft, ownerIds.filter((id): id is number => id !== undefined));
  // No employee types on this site yet, so no column for them either.
  if (!ids.types) delete row.TaskTypesId;
  if (draft.id !== undefined) {
    await list.items.getById(draft.id).update(row);
    return draft.id;
  }
  const added = await list.items.add(row);
  return added.Id ?? added.ID;
}

/**
 * Gives a task to one more employee type, keeping the types it has now, which
 * may have changed since the page loaded. One that's for everyone stays so.
 */
export async function giveTask(sp: SPFI, ids: ListIds, taskId: number, typeId: number): Promise<void> {
  const all = await checkTypesThere(sp, ids, [typeId]);
  const item = listOf(sp, ids, 'tasks').items.getById(taskId);
  const has = idsFrom(((await item.select('Id', 'TaskTypesId')()) as Row).TaskTypesId)
    .filter(id => all.indexOf(id) > -1);
  if (!has.length || has.indexOf(typeId) > -1) return;
  await item.update({ TaskTypesId: orEveryone(has.concat(typeId), all) });
}

export async function deleteTask(sp: SPFI, ids: ListIds, taskId: number): Promise<void> {
  await listOf(sp, ids, 'tasks').items.getById(taskId).delete();
}

/** Adds each task in turn. Stops at the first that won't go in, saying how many did. */
export async function addTasks(sp: SPFI, ids: ListIds, drafts: ITaskDraft[]): Promise<void> {
  for (let i = 0; i < drafts.length; i++) {
    try {
      await saveTask(sp, ids, drafts[i]);
    } catch (e) {
      throw new Error(TOOL_DATA.someTasksAdded(i, drafts.length, explain(e)));
    }
  }
}

/* ------------------------------------------------- sections and columns */

/** Saves a section that passed checkSection. */
export async function saveSection(sp: SPFI, ids: ListIds, draft: ISectionDraft): Promise<void> {
  const list = listOf(sp, ids, 'sections');
  if (draft.id !== undefined) await list.items.getById(draft.id).update(sectionRow(draft));
  else await list.items.add(sectionRow(draft));
}

/** Takes a section away. Its tasks stay, with no section. */
export async function deleteSection(sp: SPFI, ids: ListIds, section: ISection): Promise<void> {
  await listOf(sp, ids, 'sections').items.getById(section.id).delete();
}

/** Saves a column that passed checkColumn. */
export async function saveColumn(sp: SPFI, ids: ListIds, draft: IColumnDraft): Promise<void> {
  const list = listOf(sp, ids, 'columns');
  if (draft.id !== undefined) await list.items.getById(draft.id).update(columnRow(draft));
  else await list.items.add(columnRow(draft));
}

/**
 * Takes a column away. The tasks in it move to `moveTo` first, or back to the
 * first column when `moveTo` is undefined, so they don't end up nowhere.
 */
export async function deleteColumn(
  sp: SPFI, ids: ListIds, column: IBoardColumn, ticks: ITick[], moveTo: IBoardColumn | undefined
): Promise<void> {
  for (const t of ticks.filter(x => x.columnId === column.id)) {
    if (moveTo) await setTickColumn(sp, ids, t.id, moveTo.id);
    else await removeTick(sp, ids, t.id);
  }
  await listOf(sp, ids, 'columns').items.getById(column.id).delete();
}

/** Saves new order numbers for sections or columns after one moves. */
export async function saveOrders(
  sp: SPFI, ids: ListIds, key: 'sections' | 'columns', changes: IOrderChange[]
): Promise<void> {
  const list = listOf(sp, ids, key);
  const field = key === 'sections' ? 'SectionOrder' : 'ColumnOrder';
  for (const c of changes) await list.items.getById(c.id).update({ [field]: c.order });
}

/* ------------------------------------------------------- employee types */

/** Saves an employee type that passed checkType. */
export async function saveType(sp: SPFI, ids: ListIds, draft: ITypeDraft): Promise<void> {
  const list = listOf(sp, ids, 'types');
  if (draft.id !== undefined) await list.items.getById(draft.id).update(typeRow(draft));
  else await list.items.add(typeRow(draft));
}

/**
 * Takes an employee type away. It comes off every task and new starter that
 * had it first, so nothing is left pointing at a row that's gone. A task that
 * was only for this type is switched off, not handed to everyone.
 */
export async function deleteType(sp: SPFI, ids: ListIds, typeId: number): Promise<void> {
  const tasks = listOf(sp, ids, 'tasks');
  const starters = listOf(sp, ids, 'starters');
  // Read afresh: someone else may have given it to a task or new starter since the page loaded.
  const [there, taskRows, starterRows] = await Promise.all([
    typeIdsNow(sp, ids),
    tasks.items.select('Id', 'TaskTypesId').top(5000)(),
    starters.items.select('Id', 'StarterTypeId').top(5000)()
  ]);
  for (const r of taskRows as Row[]) {
    const had = idsFrom(r.TaskTypesId);
    if (had.indexOf(typeId) < 0) continue;
    // One already gone doesn't count: a task left with only those would be for everyone.
    const rest = had.filter(id => id !== typeId && there.indexOf(id) > -1);
    await tasks.items.getById(r.Id as number)
      .update({ TaskTypesId: rest, ...(rest.length ? {} : { TaskActive: false }) });
  }
  for (const r of (starterRows as Row[]).filter(x => x.StarterTypeId === typeId)) {
    await starters.items.getById(r.Id as number).update({ StarterTypeId: null });
  }
  await listOf(sp, ids, 'types').items.getById(typeId).delete();
}

/* --------------------------------------------------------------- starters */

/* The person's ID on this site, adding them to the site's people if they've never been to it. */
async function siteUserId(sp: SPFI, pick: IPersonPick | undefined): Promise<number | undefined> {
  if (!pick) return undefined;
  if (pick.id !== undefined) return pick.id;
  if (!pick.login) throw new Error(TOOL_DATA.whoIsThis(pick.name));
  const user = await sp.web.ensureUser(pick.login);
  return user.Id;
}

/** Saves a new starter that passed checkStarter. Returns their row's ID. */
export async function saveStarter(sp: SPFI, ids: ListIds, draft: IStarterDraft): Promise<number> {
  const list = listOf(sp, ids, 'starters');
  await checkTypesThere(sp, ids, draft.typeId === undefined ? [] : [draft.typeId]);
  const [personId, managerId] = await Promise.all([siteUserId(sp, draft.person), siteUserId(sp, draft.manager)]);
  const row = {
    Title: draft.person ? draft.person.name.slice(0, 255) : '',
    StarterPersonId: personId ?? null,
    StarterManagerId: managerId ?? null,
    ...(ids.types ? { StarterTypeId: draft.typeId ?? null } : {}),
    StartDate: draft.startDate.trim(),
    StarterArchived: draft.archived
  };
  if (draft.id !== undefined) {
    await list.items.getById(draft.id).update(row);
    return draft.id;
  }
  const added = await list.items.add(row);
  return added.Id ?? added.ID;
}

/** Takes a new starter off the onboarding page, or puts them back. Their ticks stay. */
export async function setArchived(sp: SPFI, ids: ListIds, starterId: number, archived: boolean): Promise<void> {
  await listOf(sp, ids, 'starters').items.getById(starterId).update({ StarterArchived: archived });
}
