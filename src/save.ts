import { del, get, set } from 'idb-keyval';
import {
  deserializeStateWithMeta,
  serializeState,
  type GameState,
  type SerializedGameState,
} from './state';

const SAVE_KEY_V2 = 'corponaut_save_v2';
const SAVE_KEY_V1 = 'corponaut_save_v1';
const FALLBACK_LS_KEY_V2 = 'corponaut_save_v2_fallback';
const FALLBACK_LS_KEY_V1 = 'corponaut_save_v1_fallback';

export interface LoadGameResult {
  state: GameState;
  migratedFromV1: boolean;
}

export async function saveGame(state: GameState): Promise<boolean> {
  state.lastSavedAt = Date.now();
  const payload = serializeState(state);

  try {
    await set(SAVE_KEY_V2, payload);
    return true;
  } catch {
    try {
      window.localStorage.setItem(FALLBACK_LS_KEY_V2, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }
}

export async function loadGameWithMeta(): Promise<LoadGameResult | null> {
  // 1. Primary: read Save v2 from IndexedDB
  try {
    const storedV2 = await get<SerializedGameState | undefined>(SAVE_KEY_V2);
    if (storedV2) {
      const parsed = deserializeStateWithMeta(storedV2);
      if (parsed) {
        return { state: parsed.state, migratedFromV1: parsed.migratedFromVersion !== null };
      }
    }
  } catch {
    // Fallback below if IndexedDB is blocked
  }

  // 2. Migrate Save v1 from IndexedDB WITHOUT deleting corponaut_save_v1
  try {
    const storedV1 = await get<SerializedGameState | undefined>(SAVE_KEY_V1);
    if (storedV1) {
      const parsed = deserializeStateWithMeta(storedV1);
      if (parsed) {
        // Persist migrated v2 copy while preserving legacy v1 record untouched
        void set(SAVE_KEY_V2, serializeState(parsed.state)).catch(() => {});
        return { state: parsed.state, migratedFromV1: true };
      }
    }
  } catch {
    // Fallback below
  }

  // 3. Fallback localStorage v2 then v1
  for (const [lsKey, isLegacy] of [
    [FALLBACK_LS_KEY_V2, false],
    [FALLBACK_LS_KEY_V1, true],
  ] as const) {
    try {
      const raw = window.localStorage.getItem(lsKey);
      if (raw) {
        const parsedJson: unknown = JSON.parse(raw);
        const parsed = deserializeStateWithMeta(parsedJson);
        if (parsed) {
          if (isLegacy) {
            try {
              window.localStorage.setItem(FALLBACK_LS_KEY_V2, JSON.stringify(serializeState(parsed.state)));
            } catch {
              // ignore
            }
          }
          return {
            state: parsed.state,
            migratedFromV1: isLegacy || parsed.migratedFromVersion !== null,
          };
        }
      }
    } catch {
      // continue to next fallback
    }
  }

  return null;
}

export async function loadGame(): Promise<GameState | null> {
  const result = await loadGameWithMeta();
  return result ? result.state : null;
}

export async function clearSave(): Promise<boolean> {
  let ok = true;
  for (const key of [SAVE_KEY_V2, SAVE_KEY_V1]) {
    try {
      await del(key);
    } catch {
      ok = false;
    }
  }
  for (const lsKey of [FALLBACK_LS_KEY_V2, FALLBACK_LS_KEY_V1]) {
    try {
      window.localStorage.removeItem(lsKey);
    } catch {
      // ignore
    }
  }
  return ok;
}
