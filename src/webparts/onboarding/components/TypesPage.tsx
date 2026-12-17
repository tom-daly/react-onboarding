import * as React from 'react';
import { IconButton, PrimaryButton, css } from '@fluentui/react';
import styles from './Pages.module.scss';
import type { IBoard, IEmployeeType } from '../data/types';
import { typesInOrder, typesOf } from '../data/checklist';
import { TYPES } from '../strings/types';

export interface ITypesPageProps {
  board: IBoard;
  /** Opens the form: undefined to add an employee type. */
  onEdit: (type?: IEmployeeType) => void;
  /** Opens the Tasks page showing what this type gets. */
  onSeeTasks: (type: IEmployeeType) => void;
}

/* The kinds of new starter a task can be for, for the Onboarding Team to change. */
const TypesPage: React.FC<ITypesPageProps> = ({ board, onEdit, onSeeTasks }) => {
  const types = typesInOrder(board.types);
  const onlyTasks = (type: IEmployeeType): number => board.tasks.filter(t => {
    const only = typesOf(t, types);
    return only.length === 1 && only[0].id === type.id;
  }).length;
  const starters = (type: IEmployeeType): number =>
    board.starters.filter(s => !s.archived && s.typeId === type.id).length;

  return (
    <div className={styles.page}>
      <div className={styles.head}>
        <div>
          <h2>{TYPES.title}</h2>
          <p className={styles.intro}>{TYPES.intro}</p>
        </div>
        <PrimaryButton iconProps={{ iconName: 'Add' }} text={TYPES.add} onClick={() => onEdit()} />
      </div>
      {types.length === 0 ? <p className={styles.small}>{TYPES.none}</p> : (
        <ul className={css(styles.taskList, styles.typeList)}>
          {types.map(t => (
            <li key={t.id} className={styles.taskRow}>
              <span className={styles.taskText}>
                <span className={styles.name}>{t.name}</span>
                <span className={styles.hint}>{TYPES.summary(onlyTasks(t), starters(t))}</span>
              </span>
              <IconButton
                iconProps={{ iconName: 'TaskLogo' }} title={TYPES.seeTasks(t.name)} ariaLabel={TYPES.seeTasks(t.name)}
                onClick={() => onSeeTasks(t)}
              />
              <IconButton
                iconProps={{ iconName: 'Edit' }} title={TYPES.edit(t.name)} ariaLabel={TYPES.edit(t.name)}
                onClick={() => onEdit(t)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default TypesPage;
