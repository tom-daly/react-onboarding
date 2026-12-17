import * as React from 'react';
import {
  Checkbox, DefaultButton, Dropdown, Icon, IconButton, IDropdownOption, PrimaryButton, Spinner, SpinnerSize, css
} from '@fluentui/react';
import styles from './Pages.module.scss';
import type { IBoard, IEmployeeType, ITask } from '../data/types';
import { groupBySection, isFor, typesInOrder, typesOf } from '../data/checklist';
import { toneOf, tones } from './tone';
import { inWords } from '../data/text';
import { TASKS_PAGE } from '../strings/tasks';
import { TYPES } from '../strings/types';

/** Whose tasks stand out: everyone's, or what someone of an employee type gets, by ID, or someone with none. The rest are crossed out. */
export type TypeFilter = 'all' | 'none' | number;

export interface ITasksPageProps {
  board: IBoard;
  filter: TypeFilter;
  onFilter: (filter: TypeFilter) => void;
  /** While a type is picked, the tasks it doesn't get still show, crossed out. */
  showRest: boolean;
  onShowRest: (showRest: boolean) => void;
  /** Opens the form: undefined to add a task. */
  onEdit: (task?: ITask) => void;
  /** Gives a task to one more employee type. */
  onGive: (task: ITask, type: IEmployeeType) => void;
  /** A task being given to a type, so its buttons wait: the form would open with its old types. */
  givingId?: number;
  onAddSamples: () => void;
  /** The starter set is going in. */
  addingSamples: boolean;
}

/* The tasks new starters get, by section, for the Onboarding Team to change. */
const TasksPage: React.FC<ITasksPageProps> = ({
  board, filter, onFilter, showRest, onShowRest, onEdit, onGive, givingId, onAddSamples, addingSamples
}) => {
  const { tasks, sections } = board;
  const types = typesInOrder(board.types);

  if (tasks.length === 0) {
    return (
      <div className={styles.page}>
        <div className={styles.empty}>
          <h2 className={styles.emptyTitle}>{TASKS_PAGE.emptyTitle}</h2>
          <p>{TASKS_PAGE.emptyBody}</p>
          {addingSamples ? (
            <Spinner size={SpinnerSize.medium} label={TASKS_PAGE.addingSamples} labelPosition="right" />
          ) : (
            <div className={styles.actions}>
              <PrimaryButton text={TASKS_PAGE.addSamples} onClick={onAddSamples} />
              <DefaultButton text={TASKS_PAGE.add} onClick={() => onEdit()} />
            </div>
          )}
        </div>
      </div>
    );
  }

  // A type taken away while it was picked goes back to every task.
  const picked: TypeFilter = typeof filter === 'number' && !types.some(t => t.id === filter) ? 'all' : filter;
  const getsIt = (which: TypeFilter, t: ITask): boolean =>
    which === 'all' || isFor(t, which === 'none' ? undefined : which, types);
  // Tasks switched off still show, marked Off, but aren't counted as something anyone gets.
  const howMany = (which: TypeFilter): number => tasks.filter(t => t.active && getsIt(which, t)).length;
  const options: IDropdownOption[] = [{ key: 'all', text: TYPES.allTasks }]
    .concat(types.map(t => ({ key: String(t.id), text: TYPES.whatTypeGets(t.name, howMany(t.id)) })))
    .concat([{ key: 'none', text: TYPES.whatNoTypeGets(howMany('none')) }]);
  const groups = groupBySection(tasks, sections).map(g => {
    const theirs = g.tasks.filter(t => getsIt(picked, t));
    return {
      section: g.section,
      shown: showRest ? g.tasks : theirs,
      count: picked === 'all' ? TASKS_PAGE.count(g.tasks.length)
        : TYPES.countOf(theirs.filter(t => t.active).length, g.tasks.length)
    };
  }).filter(g => g.shown.length > 0);
  const pickedType = types.filter(t => t.id === picked)[0];

  return (
    <div className={styles.page}>
      <div className={styles.head}>
        <div>
          <h2>{TASKS_PAGE.title}</h2>
          <p className={styles.intro}>{TASKS_PAGE.intro}</p>
        </div>
        <PrimaryButton iconProps={{ iconName: 'Add' }} text={TASKS_PAGE.add} onClick={() => onEdit()} />
      </div>

      {types.length > 0 && (
        <div className={styles.filters}>
          <Dropdown
            className={styles.typeFilter} label={TYPES.show} options={options} selectedKey={String(picked)}
            onChange={(e, o) => {
              if (o) onFilter(o.key === 'all' || o.key === 'none' ? o.key : Number(o.key));
            }}
          />
          {picked !== 'all' && (
            <Checkbox
              className={styles.showRest} label={TYPES.showRest} checked={showRest}
              onChange={(e, on) => onShowRest(!!on)}
            />
          )}
        </div>
      )}
      {groups.length === 0 && <p className={styles.small}>{TYPES.noneShown}</p>}

      {groups.map(g => (
        <section key={g.section ? g.section.id : '-'} className={css(styles.when, toneOf(g.section))}>
          <h3>
            <span className={tones.pill}>{g.section ? g.section.name : TASKS_PAGE.noSection}</span>
            <span className={styles.small}>{g.count}</span>
          </h3>
          <ul className={styles.taskList}>
            {g.shown.map(t => (
              <li
                key={t.id}
                className={css(styles.taskRow, !t.active && styles.taskOff, !getsIt(picked, t) && styles.taskNotTheirs)}
              >
                <span className={styles.taskOrder}>{t.order}</span>
                <span className={styles.taskText}>
                  <span className={styles.name}>{t.title}</span>
                  {!getsIt(picked, t) && <span className={styles.srOnly}> {TYPES.notTheirs}</span>}
                  {!t.active && <span className={styles.tag} title={TASKS_PAGE.inactiveHint}>{TASKS_PAGE.inactive}</span>}
                  {t.link && (
                    <Icon
                      iconName="Link" className={styles.tag} title={TASKS_PAGE.hasLink} aria-label={TASKS_PAGE.hasLink}
                    />
                  )}
                  {t.owners.length > 0 && (
                    <span className={styles.hint}>{TASKS_PAGE.ownedBy(inWords(t.owners.map(o => o.name)))}</span>
                  )}
                  {typesOf(t, types).length > 0 && (
                    <span className={styles.hint}>{TYPES.onlyFor(inWords(typesOf(t, types).map(x => x.name)))}</span>
                  )}
                  {t.details && <span className={styles.hint}>{t.details}</span>}
                </span>
                {pickedType && t.active && !getsIt(picked, t) && (
                  <DefaultButton
                    text={TYPES.give(pickedType.name)} ariaLabel={TYPES.giveLabel(t.title, pickedType.name)}
                    disabled={givingId !== undefined} onClick={() => onGive(t, pickedType)}
                  />
                )}
                <IconButton
                  iconProps={{ iconName: 'Edit' }} title={TASKS_PAGE.editLabel(t.title)}
                  ariaLabel={TASKS_PAGE.editLabel(t.title)} disabled={givingId === t.id} onClick={() => onEdit(t)}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
};

export default TasksPage;
