/*
 * Words for employee types: the kinds of new starter, like Remote, that a
 * task can be for. The Employee types page, the filter on the Tasks page, and
 * the form for adding or changing one.
 */
import { STARTERS, TASKS } from './common';
import { countText } from './plural';

// The Employee types page, and the filter on the Tasks page.
export const TYPES = {
  // The filter over the tasks.
  show: 'Show',
  allTasks: 'Every task',
  // One choice per type, like "What Remote gets (9)".
  whatTypeGets: (type: string, n: number): string => `What ${type} gets (${n})`,
  // Someone with no employee type.
  whatNoTypeGets: (n: number): string => `What someone with no type gets (${n})`,
  // Beside a task that isn't for everyone, like "Only for Remote".
  onlyFor: (types: string): string => `Only for ${types}`,
  // The checkbox beside the filter. Off hides the crossed out tasks.
  showRest: 'Show tasks they don\'t get',
  noneShown: 'They don\'t get any tasks yet.',
  // Under each section while a type is picked, like "3 of 4 tasks".
  countOf: (theirs: number, all: number): string => `${theirs} of ${countText(all, TASKS)}`,
  // Read out for a crossed out task, which the picked type doesn't get.
  notTheirs: '(they don\'t get this one)',
  // The button on a crossed out task, like "Give it to Remote".
  give: (type: string): string => `Give it to ${type}`,
  giveLabel: (task: string, type: string): string => `Give ${task} to ${type}`,
  given: (task: string, type: string): string => `${type} now gets ${task}.`,
  giveFailed: (task: string, reason: string): string => `${task} couldn't be changed. ${reason}`,

  title: 'Employee types',
  intro: 'The kinds of new starter, like Remote or Full-time on-site. A task is for every new starter unless ' +
    'you say which types it\'s for. Each new starter gets the tasks for their type and the tasks for everyone.',
  add: 'Add an employee type',
  none: 'No employee types yet. Every new starter gets every task until you add some.',
  // Under each type, like "3 tasks only for them · 2 new starters".
  summary: (tasks: number, starters: number): string =>
    `${tasks ? countText(tasks, TASKS) : 'No tasks'} only for them · ${starters ? countText(starters, STARTERS) : 'No new starters'}`,
  seeTasks: (name: string): string => `See what ${name} gets`,
  edit: (name: string): string => `Change ${name}`
};

// The form for adding or changing an employee type.
export const TYPE_FORM = {
  addTitle: 'Add an employee type',
  editTitle: 'Change an employee type',
  name: 'Name',
  nameHint: 'Like "Remote" or "Part-time on-site".',
  added: (name: string): string => `${name} added. Open a task to say it's only for them.`,
  saved: (name: string): string => `${name} saved.`,
  deleted: (name: string): string => `${name} deleted.`,
  saveFailed: (reason: string): string => `The employee type couldn't be saved. ${reason}`,
  deleteFailed: (reason: string): string => `The employee type couldn't be deleted. Some of its tasks may ` +
    `already be off, and some new starters may have lost it. Delete it again to finish. ${reason}`,
  confirmTitle: 'Delete this employee type?',
  confirmBody: (onlyTasks: number, sharedTasks: number, starters: number): string => [
    onlyTasks ? `${countText(onlyTasks, TASKS)} only for this type ${onlyTasks === 1 ? 'is' : 'are'} switched off, ` +
      `so nobody else gets ${onlyTasks === 1 ? 'it' : 'them'} by mistake.` : '',
    sharedTasks ? `${countText(sharedTasks, TASKS)} shared with other types ${sharedTasks === 1 ? 'stays' : 'stay'} for those types.` : '',
    starters ? `${countText(starters, STARTERS)} of this type ${starters === 1 ? 'is' : 'are'} left with no type, ` +
      'and only the tasks for everyone.' : '',
    !onlyTasks && !sharedTasks && !starters ? 'No tasks or new starters use it.' : ''
  ].filter(x => !!x).join(' '),
  confirmDelete: 'Delete it'
};

// Why the employee type form can't save yet.
export const TYPE_CHECKS = {
  nameIt: 'Give the employee type a name.',
  nameTooLong: 'Keep the name under 255 characters.',
  taken: (name: string): string => `There's already an employee type called ${name}.`
};
