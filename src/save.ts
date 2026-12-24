import { del, get, set } from 'idb-keyval';
import {
  deserializeStateWithMeta,
  serializeState,
  type GameState,
  type SerializedGameState,
} from './state';

const SAVE_KEY_V4 = 'corponaut_save_v4';
const SAVE_KEY_V3 = 'corponaut_save_v3';
const SAVE_KEY_V2 = 'corponaut_save_v2';
const SAVE_KEY_V1 = 'corponaut_save_v1';
const FALLBACK_LS_KEY_V4 = 'corponaut_save_v4_fallback';
const FALLBACK_LS_KEY_V3 = 'corponaut_save_v3_fallback';
const FALLBACK_LS_KEY_V2 = 'corponaut_save_v2_fallback';
const FALLBACK_LS_KEY_V1 = 'corponaut_save_v1_fallback';

export interface LoadGameResult {
  state: GameState;
  migratedFromVersion: number | null;
}

export async function saveGame(state: GameState): Promise<boolean> {
  state.lastSavedAt = Date.now();
  const payload = serializeState(state);

  try {
    await set(SAVE_KEY_V4, payload);
    return true;
  } catch {
    try {
      window.localStorage.setItem(FALLBACK_LS_KEY_V4, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }
}

export async function loadGameWithMeta(): Promise<LoadGameResult | null> {
  // Primary IndexedDB lookup: v4 -> v3 -> v2 -> v1 (legacy saves preserved untouched!)
  for (const [key, fallbackVer] of [
    [SAVE_KEY_V4, null],
    [SAVE_KEY_V3, 3],
    [SAVE_KEY_V2, 2],
    [SAVE_KEY_V1, 1],
  ] as const) {
    try {
      const stored = await get<SerializedGameState | undefined>(key);
      if (stored) {
        const parsed = deserializeStateWithMeta(stored);
        if (parsed) {
          const migratedFrom = parsed.migratedFromVersion ?? fallbackVer;
          if (migratedFrom !== null) {
            void set(SAVE_KEY_V4, serializeState(parsed.state)).catch(() => {});
          }
          return { state: parsed.state, migratedFromVersion: migratedFrom };
        }
      }
    } catch {
      // Fall through
    }
  }

  // Fallback localStorage: v4 -> v3 -> v2 -> v1
  for (const [lsKey, fallbackVer] of [
    [FALLBACK_LS_KEY_V4, null],
    [FALLBACK_LS_KEY_V3, 3],
    [FALLBACK_LS_KEY_V2, 2],
    [FALLBACK_LS_KEY_V1, 1],
  ] as const) {
    try {
      const raw = window.localStorage.getItem(lsKey);
      if (raw) {
        const parsedJson: unknown = JSON.parse(raw);
        const parsed = deserializeStateWithMeta(parsedJson);
        if (parsed) {
          const migratedFrom = parsed.migratedFromVersion ?? fallbackVer;
          if (migratedFrom !== null) {
            try {
              window.localStorage.setItem(FALLBACK_LS_KEY_V4, JSON.stringify(serializeState(parsed.state)));
            } catch {
              // ignore
            }
          }
          return { state: parsed.state, migratedFromVersion: migratedFrom };
        }
      }
    } catch {
      // continue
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
  for (const key of [SAVE_KEY_V4, SAVE_KEY_V3, SAVE_KEY_V2, SAVE_KEY_V1]) {
    try {
      await del(key);
    } catch {
      ok = false;
    }
  }
  for (const lsKey of [FALLBACK_LS_KEY_V4, FALLBACK_LS_KEY_V3, FALLBACK_LS_KEY_V2, FALLBACK_LS_KEY_V1]) {
    try {
      window.localStorage.removeItem(lsKey);
    } catch {
      // ignore
    }
  }
  return ok;
}
