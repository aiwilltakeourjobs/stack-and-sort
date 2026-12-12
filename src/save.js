// The one save, through cg.save/cg.load: SDK.data on CrazyGames, localStorage elsewhere.
import cg from '@cg';
import { migrate, fresh } from './save-schema.js';

export const SAVE_KEY = 'stack-and-sort.save';
let data = null;
let frozen = false;

export function getSave() {
  if (!data) data = migrate(cg.load(SAVE_KEY, null));
  return data;
}

export function persist() {
  if (!frozen) cg.save(SAVE_KEY, data);
}

/** Dev-only capture modes: play with the save in memory and never write it back. */
export const freezeSave = () => (frozen = true);

export function resetSave() {
  data = fresh();
  persist();
}
