import { DEFAULT_MATCH_SETTINGS, DEFAULT_PLAYER_SETUPS, DEFAULT_SETTINGS } from './constants';
import { AppSettings, GameModeId, MapId } from './types';

const STORAGE_KEY = 'arena_local_multiplayer_settings_v7';

function normalizeMode(mode: unknown): GameModeId {
  return mode === 'LAST_PLAYER_STANDING' ? 'LAST_PLAYER_STANDING' : 'CLASSIC';
}

function normalizeMap(mapId: unknown): MapId | 'random' {
  if (
    mapId === 'classic' ||
    mapId === 'tower' ||
    mapId === 'chaos' ||
    mapId === 'bridge' ||
    mapId === 'mini' ||
    mapId === 'random'
  ) {
    return mapId;
  }
  return 'random';
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SETTINGS);
    const parsed = JSON.parse(raw) as Partial<AppSettings>;

    const playerSetups = DEFAULT_PLAYER_SETUPS.map((def, idx) => {
      const saved = parsed.playerSetups?.[idx];
      if (!saved) return { ...def, bindings: { ...def.bindings } };
      return {
        ...def,
        ...saved,
        bindings: {
          ...def.bindings,
          ...(saved.bindings || {}),
        },
      };
    });

    const mergedMatch = { ...DEFAULT_MATCH_SETTINGS, ...(parsed.match || {}) };
    mergedMatch.mode = normalizeMode(mergedMatch.mode);
    mergedMatch.mapId = normalizeMap(mergedMatch.mapId);
    mergedMatch.gameModeType = mergedMatch.gameModeType === 'solo' ? 'solo' : 'local';
    mergedMatch.cpuDifficulty = (mergedMatch.cpuDifficulty === 'easy' || mergedMatch.cpuDifficulty === 'hard') ? mergedMatch.cpuDifficulty : 'medium';
    mergedMatch.cpuCount = Math.max(1, Math.min(3, Number(mergedMatch.cpuCount) || 1));
    mergedMatch.maxCratesOnMap = Math.max(2, Math.min(6, Number(mergedMatch.maxCratesOnMap) || 5));
    mergedMatch.durationSeconds = Math.max(20, Math.min(240, Number(mergedMatch.durationSeconds) || 180));

    return {
      audio: { ...DEFAULT_SETTINGS.audio, ...(parsed.audio || {}) },
      visual: { ...DEFAULT_SETTINGS.visual, ...(parsed.visual || {}) },
      match: mergedMatch,
      playerSetups,
    };
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetSettingsStorage(): AppSettings {
  const fresh = structuredClone(DEFAULT_SETTINGS);
  saveSettings(fresh);
  return fresh;
}
