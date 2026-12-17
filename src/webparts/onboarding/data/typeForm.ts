/*
 * Adding or changing an employee type: the form's contents, and what stops it
 * saving. Plain logic, nothing that talks to the site.
 */
import type { IEmployeeType } from './types';
import { sameName } from './text';
import { TYPE_CHECKS } from '../strings/types';

export interface ITypeDraft {
  /** Its row. Undefined for a new type. */
  id?: number;
  name: string;
}

export const blankType = (): ITypeDraft => ({ name: '' });

export const draftFromType = (t: IEmployeeType): ITypeDraft => ({ id: t.id, name: t.name });

/** Why the form can't save as it is, or undefined if it can. */
export function checkType(draft: ITypeDraft, types: IEmployeeType[]): string | undefined {
  const name = draft.name.trim();
  if (!name) return TYPE_CHECKS.nameIt;
  if (name.length > 255) return TYPE_CHECKS.nameTooLong;
  if (types.some(t => t.id !== draft.id && sameName(t.name, name))) return TYPE_CHECKS.taken(name);
  return undefined;
}

/** The row to save, from a form that passed checkType. */
export const typeRow = (d: ITypeDraft): Record<string, unknown> => ({ Title: d.name.trim() });
