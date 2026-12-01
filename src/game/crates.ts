import { EQUIPMENT_LEVELS, PHYSICS } from './constants';
import {
  ArenaMap,
  CrateEntity,
  EquipmentLevel,
  PlayerEntity,
} from './types';

let nextCrateId = 1;

function rectOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

export function findValidCratePosition(
  map: ArenaMap,
  existingCrates: CrateEntity[],
  players: PlayerEntity[]
): { x: number; y: number } | null {
  const size = PHYSICS.CRATE_SIZE;
  const surfaces = map.platforms
    .filter((p) => (p.kind === 'floor' || p.kind === 'platform') && p.w >= size + 24)
    .map((s) => {
      const minX = Math.max(32, s.x + 12);
      const maxX = Math.min(map.width - 32 - size, s.x + s.w - size - 12);
      return { surface: s, minX, maxX, span: Math.max(0, maxX - minX) };
    })
    .filter((entry) => entry.span > 4);

  if (surfaces.length === 0) return null;

  // Weight slightly by sqrt(span) so both wide floors and upper platforms get fair random coverage
  const weights = surfaces.map((s) => Math.sqrt(s.span));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);

  const pickSurface = () => {
    let r = Math.random() * totalWeight;
    for (let i = 0; i < surfaces.length; i++) {
      r -= weights[i];
      if (r <= 0) return surfaces[i];
    }
    return surfaces[surfaces.length - 1];
  };

  // Comfortable spacing: generally spread apart across the map, not clustered together
  const preferredMinDist = Math.max(150, map.width * 0.21);
  const fallbackMinDist = Math.max(95, map.width * 0.13);

  const tryFind = (minCrateDist: number, attempts: number): { x: number; y: number } | null => {
    for (let attempt = 0; attempt < attempts; attempt++) {
      const entry = pickSurface();
      const x = entry.minX + Math.random() * entry.span;
      const y = entry.surface.y - size - 6;

      const hitsSolid = map.platforms.some((p) =>
        rectOverlap(x - 4, y - 4, size + 8, size + 8, p.x, p.y, p.w, p.h)
      );
      if (hitsSolid) continue;

      const cx = x + size / 2;
      const cy = y + size / 2;

      const tooCloseToCrate = existingCrates.some((c) => {
        const dx = cx - (c.x + c.size / 2);
        const dy = cy - (c.y + c.size / 2);
        return Math.hypot(dx, dy) < minCrateDist;
      });
      if (tooCloseToCrate) continue;

      const insidePlayer = players.some(
        (p) =>
          p.alive &&
          rectOverlap(x - 12, y - 12, size + 24, size + 24, p.x, p.y, p.width, p.height)
      );
      if (insidePlayer) continue;

      return { x, y };
    }
    return null;
  };

  return tryFind(preferredMinDist, 90) ?? tryFind(fallbackMinDist, 70) ?? tryFind(size * 1.6, 50);
}

export function spawnEquipmentCrate(
  map: ArenaMap,
  existingCrates: CrateEntity[],
  players: PlayerEntity[]
): CrateEntity | null {
  const pos = findValidCratePosition(map, existingCrates, players);
  if (!pos) return null;

  return {
    id: nextCrateId++,
    x: pos.x,
    y: pos.y,
    size: PHYSICS.CRATE_SIZE,
    spawnAnim: 0,
    bobPhase: Math.random() * Math.PI * 2,
    lifetime: PHYSICS.CRATE_LIFETIME,
    maxLifetime: PHYSICS.CRATE_LIFETIME,
    collected: false,
  };
}

export function applyCrateEquipmentUpgrade(
  player: PlayerEntity,
  decayIntervalSeconds: number
): {
  newLevel: EquipmentLevel;
  leveledUp: boolean;
  label: string;
  subtext: string;
  color: string;
} {
  const prevLevel = player.equipmentLevel;
  const nextLevel = (prevLevel < 7 ? prevLevel + 1 : 7) as EquipmentLevel;
  const leveledUp = nextLevel > prevLevel;
  const equip = EQUIPMENT_LEVELS[nextLevel];

  player.equipmentLevel = nextLevel;
  player.decayTimer = decayIntervalSeconds;
  player.decayWarningActive = false;

  if (leveledUp) {
    player.charges = equip.maxCharges;
    player.isRecharging = false;
    player.rechargeTimer = 0;
    player.burstRemaining = 0;
    player.burstTimer = 0;
    player.fireCooldown = Math.min(player.fireCooldown, 0.1);
  } else {
    // At Level 5: refresh timer & restore full charges
    player.charges = equip.maxCharges;
    player.isRecharging = false;
    player.rechargeTimer = 0;
  }

  return {
    newLevel: nextLevel,
    leveledUp,
    label: leveledUp ? `LEVEL ${nextLevel} · ${equip.shortName.toUpperCase()}` : 'MAX LEVEL REFRESHED',
    subtext: leveledUp ? equip.behaviorLabel : `Timer Reset (${decayIntervalSeconds}s)`,
    color: equip.color,
  };
}

export function setPlayerEquipmentLevel(
  player: PlayerEntity,
  level: EquipmentLevel,
  decayIntervalSeconds: number
): void {
  const equip = EQUIPMENT_LEVELS[level];
  player.equipmentLevel = level;
  player.decayTimer = level > 1 ? decayIntervalSeconds : 0;
  player.decayWarningActive = false;
  player.charges = equip.maxCharges;
  player.isRecharging = false;
  player.rechargeTimer = 0;
  player.burstRemaining = 0;
  player.burstTimer = 0;
  player.fireCooldown = Math.min(player.fireCooldown, 0.15);
}
