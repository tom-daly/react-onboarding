import * as React from 'react';
import {
  DefaultButton, Dialog, DialogFooter, DialogType, MessageBar, MessageBarType, PrimaryButton, TextField
} from '@fluentui/react';
import styles from './Pages.module.scss';
import type { SPFI } from '../sp';
import type { ListIds } from '../setup/schema';
import type { IBoard } from '../data/types';
import { ITypeDraft, blankType, checkType, draftFromType } from '../data/typeForm';
import { typesOf } from '../data/checklist';
import { deleteType, saveType } from '../data/board';
import { explain } from '../setup/errors';
import { COMMON } from '../strings/common';
import { CHECKLIST } from '../strings/checklist';
import { TYPE_FORM } from '../strings/types';
import type { INotice } from './notice';
import BackLink from './BackLink';

export interface ITypeEditorProps {
  sp: SPFI;
  ids: ListIds;
  board: IBoard;
  /** The employee type to change. Undefined to add a new one. */
  typeId?: number;
  onSaved: (text: string) => void;
  /**
   * Deleting ended without the form to say so, or stopped part way: load
   * everything again, and show the note when there is one.
   */
  onDeleteEnded: (note?: INotice) => void;
  onCancel: () => void;
}

/* Adding an employee type, or renaming or deleting one. */
const TypeEditor: React.FC<ITypeEditorProps> = ({ sp, ids, board, typeId, onSaved, onDeleteEnded, onCancel }) => {
  const existing = typeId === undefined ? undefined : board.types.filter(t => t.id === typeId)[0];
  const [draft, setDraft] = React.useState<ITypeDraft>(() => (existing ? draftFromType(existing) : blankType()));
  const [busy, setBusy] = React.useState<'saving' | 'deleting' | undefined>();
  const [error, setError] = React.useState<string | undefined>();
  const [confirming, setConfirming] = React.useState(false);
  const alive = React.useRef(true);

  React.useEffect(() => () => { alive.current = false; }, []);

  // What deleting it would touch, for the question beforehand.
  const theirs = existing ? board.tasks.filter(t => typesOf(t, board.types).some(x => x.id === existing.id)) : [];
  const onlyTasks = theirs.filter(t => typesOf(t, board.types).length === 1).length;
  const starters = existing ? board.starters.filter(s => s.typeId === existing.id).length : 0;

  const save = async (): Promise<void> => {
    const problem = checkType(draft, board.types);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy('saving');
    setError(undefined);
    try {
      await saveType(sp, ids, draft);
      const name = draft.name.trim();
      if (alive.current) onSaved(existing ? TYPE_FORM.saved(name) : TYPE_FORM.added(name));
    } catch (e) {
      if (alive.current) {
        setError(TYPE_FORM.saveFailed(explain(e)));
        setBusy(undefined);
      }
    }
  };

  const remove = async (): Promise<void> => {
    if (!existing) return;
    setConfirming(false);
    setBusy('deleting');
    setError(undefined);
    try {
      await deleteType(sp, ids, existing.id);
      const text = TYPE_FORM.deleted(existing.name);
      if (alive.current) onSaved(text);
      else onDeleteEnded({ type: MessageBarType.success, text });
    } catch (e) {
      const text = TYPE_FORM.deleteFailed(explain(e));
      if (alive.current) {
        setError(text);
        setBusy(undefined);
        onDeleteEnded();
      } else {
        onDeleteEnded({ type: MessageBarType.error, text });
      }
    }
  };

  return (
    <div className={styles.page}>
      <BackLink text={CHECKLIST.back} onClick={onCancel} />
      <h2>{existing ? TYPE_FORM.editTitle : TYPE_FORM.addTitle}</h2>

      <form
        className={styles.form}
        onSubmit={e => {
          e.preventDefault();
          save().catch(() => undefined);
        }}
      >
        <TextField
          label={TYPE_FORM.name} description={TYPE_FORM.nameHint} required autoFocus={!existing}
          value={draft.name} maxLength={255} disabled={!!busy}
          onChange={(e, v) => {
            setDraft(d => ({ ...d, name: v || '' }));
            setError(undefined);
          }}
        />

        {error && <MessageBar messageBarType={MessageBarType.error} isMultiline>{error}</MessageBar>}

        <div className={styles.actions}>
          <PrimaryButton type="submit" text={busy === 'saving' ? COMMON.saving : COMMON.save} disabled={!!busy} />
          <DefaultButton text={COMMON.cancel} onClick={onCancel} disabled={!!busy} />
          {existing && (
            <DefaultButton
              iconProps={{ iconName: 'Delete' }} text={busy === 'deleting' ? COMMON.deleting : COMMON.delete}
              disabled={!!busy} onClick={() => setConfirming(true)}
            />
          )}
        </div>
      </form>

      <Dialog
        hidden={!confirming}
        onDismiss={() => setConfirming(false)}
        dialogContentProps={{
          type: DialogType.normal, title: TYPE_FORM.confirmTitle,
          subText: TYPE_FORM.confirmBody(onlyTasks, theirs.length - onlyTasks, starters)
        }}
      >
        <DialogFooter>
          <PrimaryButton text={TYPE_FORM.confirmDelete} onClick={() => { remove().catch(() => undefined); }} />
          <DefaultButton text={COMMON.cancel} onClick={() => setConfirming(false)} />
        </DialogFooter>
      </Dialog>
    </div>
  );
};

export default TypeEditor;
