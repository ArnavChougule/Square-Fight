import { soundEngine } from './audio';
import {
  EQUIPMENT_LEVELS,
  PLAYER_COLORS,
  PHYSICS,
} from './constants';
import {
  applyCrateEquipmentUpgrade,
  setPlayerEquipmentLevel,
  spawnEquipmentCrate,
} from './crates';
import { InputManager } from './input';
import { ARENA_MAPS, MAP_LIST } from './maps';
import { renderArenaFrame } from './renderer';
import {
  AppSettings,
  ArenaEventState,
  ArenaEventType,
  ArenaMap,
  ArenaPortalPair,
  ArenaTransformation,
  CrateEntity,
  EquipmentLevel,
  FloatingText,
  HudSnapshot,
  ImpactRing,
  MatchResult,
  Particle,
  PlayerEntity,
  Projectile,
  SpawnPoint,
} from './types';

let nextProjectileId = 1;
let nextNotificationId = 1;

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

interface CpuBotState {
  decisionTimer: number;
  jumpTimer: number;
  jumpCooldown: number;
  strafeDir: 1 | -1;
  strafeTimer: number;
  dodgeCooldown: number;
  wantsWormhole: boolean;
  stuckTimer: number;
  lastX: number;
  lastY: number;
}

export class ArenaGameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private input: InputManager;
  private settings: AppSettings;
  private map: ArenaMap;

  private players: PlayerEntity[] = [];
  private peakLevels: Map<number, EquipmentLevel> = new Map();
  private cpuStateMap: Map<number, CpuBotState> = new Map();
  private projectiles: Projectile[] = [];
  private crates: CrateEntity[] = [];
  private particles: Particle[] = [];
  private impactRings: ImpactRing[] = [];
  private floatingTexts: FloatingText[] = [];

  private activeEvent: ArenaEventState | null = null;
  private eventTimer = 30;
  private lastEventWindow = -1;
  private lastEventType: ArenaEventType | null = null;
  private portalPair: ArenaPortalPair | null = null;
  private portalTimer = 20;
  private portalCooldowns = new Map<number, number>();
  private activeTransformation: ArenaTransformation | null = null;
  private transformationTimer = 30;

  private timeElapsed = 0;
  private crateSpawnTimer = 0.7;
  private desiredCrateCount = 3;
  private shakeMagnitude = 0;
  private paused = false;
  private matchEnded = false;
  private destroyed = false;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private hudSyncAccumulator = 0;
  private recentNotification: { text: string; color: string; id: number; timer: number } | null =
    null;

  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onMatchEnd: (result: MatchResult) => void;

  constructor(
    canvas: HTMLCanvasElement,
    settings: AppSettings,
    input: InputManager,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onMatchEnd: (result: MatchResult) => void
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.settings = settings;
    this.input = input;

    if (settings.match.mapId === 'random') {
      this.map = MAP_LIST[Math.floor(Math.random() * MAP_LIST.length)];
    } else {
      this.map = ARENA_MAPS[settings.match.mapId] || ARENA_MAPS.classic;
    }

    this.onHudUpdate = onHudUpdate;
    this.onMatchEnd = onMatchEnd;

    this.initMatchState();
  }

  private initMatchState(): void {
    const { match, playerSetups } = this.settings;
    const isSolo = match.gameModeType === 'solo';
    const cpuCount = isSolo ? Math.min(3, Math.max(1, match.cpuCount ?? 1)) : 0;
    const activeCount = isSolo ? (1 + cpuCount) : Math.min(4, Math.max(2, match.playerCount));
    const baseEquip = EQUIPMENT_LEVELS[1];

    this.players = [];
    this.peakLevels.clear();
    this.cpuStateMap.clear();

    const usedColorIds = new Set<string>();

    for (let i = 0; i < activeCount; i++) {
      const setup = playerSetups[i];
      const isCpu = isSolo && i >= 1;
      const cpuDifficulty = isCpu ? (match.cpuDifficulty || 'medium') : undefined;
      const preferred =
        !isCpu && setup?.colorId
          ? PLAYER_COLORS.find((c) => c.id === setup.colorId)
          : undefined;
      const colorDef =
        (preferred && !usedColorIds.has(preferred.id) ? preferred : undefined) ||
        PLAYER_COLORS.find((c) => !usedColorIds.has(c.id)) ||
        PLAYER_COLORS[i % PLAYER_COLORS.length];
      usedColorIds.add(colorDef.id);
      const spawn = this.map.spawns[i % this.map.spawns.length];
      const isLastStanding =
        match.mode === 'LAST_PLAYER_STANDING' || !match.respawnEnabled;
      const maxLives = isLastStanding ? Math.max(1, match.livesPerPlayer || 3) : 0;

      this.peakLevels.set(setup.id, 1);

      const diffLabel = cpuDifficulty ? cpuDifficulty.charAt(0).toUpperCase() + cpuDifficulty.slice(1) : '';
      const defaultName = isCpu ? `Bot ${i} (${diffLabel})` : `P${setup.id}`;
      const playerName = setup.name && setup.name !== `P${setup.id}` ? setup.name : defaultName;

      this.players.push({
        id: setup.id,
        name: playerName,
        color: colorDef.hex,
        lightHex: colorDef.lightHex,
        darkHex: colorDef.darkHex,
        isCpu,
        cpuDifficulty,
        x: spawn.x,
        y: spawn.y,
        width: PHYSICS.PLAYER_WIDTH,
        height: PHYSICS.PLAYER_HEIGHT,
        vx: 0,
        vy: 0,
        facing: spawn.facing,
        onGround: false,
        coyoteTimer: 0,
        jumpBufferTimer: 0,
        dropThroughTimer: 0,
        health: match.startingHealth,
        maxHealth: match.startingHealth,
        lives: maxLives,
        maxLives,
        alive: true,
        respawnTimer: 0,
        spawnProtectionTimer: PHYSICS.SPAWN_PROTECTION,
        equipmentLevel: 1,
        decayTimer: 0,
        decayWarningActive: false,
        charges: baseEquip.maxCharges,
        isRecharging: false,
        rechargeTimer: 0,
        fireCooldown: 0,
        burstRemaining: 0,
        burstTimer: 0,
        muzzleFlashTimer: 0,
        hurtFlashTimer: 0,
        equipAnimPhase: i * 1.4,
        squashX: 1,
        squashY: 1,
        runCycle: 0,
        animState: 'idle',
        score: 0,
        kills: 0,
        deaths: 0,
        cratesCollected: 0,
        lastHitByPlayerId: null,
        lastHitTimer: 0,
      });
    }

    this.projectiles = [];
    this.crates = [];
    this.particles = [];
    this.impactRings = [];
    this.floatingTexts = [];
    this.timeElapsed = 0;
    this.desiredCrateCount = this.rollDesiredCrateCount(true);
    this.crateSpawnTimer = 0.7; // First crate appears shortly after start; others follow one by one
    this.shakeMagnitude = 0;
    this.matchEnded = false;
    this.recentNotification = null;

    this.emitHudSnapshot();
  }

  public getMap(): ArenaMap {
    return this.map;
  }

  public getInput(): InputManager {
    return this.input;
  }

  public updateSettings(settings: AppSettings): void {
    this.settings = settings;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.input.setGameplayActive(!paused && !this.matchEnded);
    if (!paused) {
      this.lastTimestamp = performance.now();
    }
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.destroyed = false;
    this.paused = false;
    this.input.setGameplayActive(true);
    soundEngine.playMatchStart();
    soundEngine.startMusic();
    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public destroy(): void {
    this.destroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.input.setGameplayActive(false);
    soundEngine.stopMusic();
    this.projectiles = [];
    this.crates = [];
    this.particles = [];
    this.impactRings = [];
    this.floatingTexts = [];
  }

  private loop = (timestamp: number): void => {
    if (this.destroyed) return;

    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    const dt = Math.min(Math.max(rawDt, 0), 0.04);

    if (!this.paused && !this.matchEnded) {
      this.step(dt);
    }

    this.render();
    this.input.endFrame();

    this.rafId = requestAnimationFrame(this.loop);
  };

  private step(dt: number): void {
    this.timeElapsed += dt;
    this.updateDynamicArena(dt);

    if (this.shakeMagnitude > 0) {
      this.shakeMagnitude = Math.max(0, this.shakeMagnitude - dt * 28);
    }

    if (this.recentNotification) {
      this.recentNotification.timer -= dt;
      if (this.recentNotification.timer <= 0) {
        this.recentNotification = null;
      }
    }

    for (const player of this.players) {
      if (player.isCpu) {
        this.updateCpuPlayer(player, dt);
      } else {
        this.updatePlayer(player, dt);
      }
    }

    this.updateProjectiles(dt);
    this.updateCrates(dt);
    this.updateEffects(dt);
    this.checkMatchEnd();

    this.hudSyncAccumulator += dt;
    if (this.hudSyncAccumulator >= 0.05 || this.matchEnded) {
      this.hudSyncAccumulator = 0;
      this.emitHudSnapshot();
    }
  }

  private updateCpuPlayer(p: PlayerEntity, dt: number): void {
    const diff = p.cpuDifficulty || 'medium';
    let state = this.cpuStateMap.get(p.id);
    if (!state) {
      state = {
        decisionTimer: 0,
        jumpTimer: 0,
        jumpCooldown: 0,
        strafeDir: (p.facing === 1 ? 1 : -1) as 1 | -1,
        strafeTimer: 0.8,
        dodgeCooldown: 0,
        wantsWormhole: false,
        stuckTimer: 0,
        lastX: p.x,
        lastY: p.y,
      };
      this.cpuStateMap.set(p.id, state);
    }

    state.decisionTimer = Math.max(0, state.decisionTimer - dt);
    state.jumpTimer = Math.max(0, state.jumpTimer - dt);
    state.jumpCooldown = Math.max(0, state.jumpCooldown - dt);
    state.dodgeCooldown = Math.max(0, state.dodgeCooldown - dt);
    state.strafeTimer = Math.max(0, state.strafeTimer - dt);

    this.updateEquipmentDecay(p, dt);

    if (!p.alive) {
      if (this.canPlayerRespawn(p)) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          this.respawnPlayer(p);
        }
      }
      return;
    }

    p.equipAnimPhase += dt * (2.5 + p.equipmentLevel * 0.9);
    if (p.spawnProtectionTimer > 0) p.spawnProtectionTimer = Math.max(0, p.spawnProtectionTimer - dt);
    if (p.fireCooldown > 0) p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    if (p.muzzleFlashTimer > 0) p.muzzleFlashTimer = Math.max(0, p.muzzleFlashTimer - dt);
    if (p.hurtFlashTimer > 0) p.hurtFlashTimer = Math.max(0, p.hurtFlashTimer - dt);
    if (p.dropThroughTimer > 0) p.dropThroughTimer = Math.max(0, p.dropThroughTimer - dt);
    if (p.lastHitTimer > 0) {
      p.lastHitTimer -= dt;
      if (p.lastHitTimer <= 0) p.lastHitByPlayerId = null;
    }

    const equip = EQUIPMENT_LEVELS[p.equipmentLevel];
    if (p.isRecharging) {
      p.rechargeTimer -= dt;
      if (p.rechargeTimer <= 0) {
        p.isRecharging = false;
        p.rechargeTimer = 0;
        p.charges = equip.maxCharges;
        soundEngine.playRechargeComplete();
        this.spawnFloatingText(p.x + p.width / 2, p.y - 10, 'CHARGED', undefined, equip.color);
      }
    }

    if (p.burstRemaining > 0) {
      p.burstTimer -= dt;
      if (p.burstTimer <= 0) {
        p.burstRemaining -= 1;
        p.burstTimer = equip.burstInterval;
        this.emitEquipmentShot(p, equip);
      }
    }

    // Unstick detection: real humans jump immediately if moving into an obstacle or wall
    const moved = Math.hypot(p.x - state.lastX, p.y - state.lastY);
    if (moved < 1.8 * dt * 60 && p.onGround) {
      state.stuckTimer += dt;
      if (state.stuckTimer > 0.12) {
        if (state.jumpCooldown <= 0) {
          p.vy = PHYSICS.JUMP_VELOCITY;
          p.onGround = false;
          p.coyoteTimer = 0;
          state.jumpCooldown = 0.26;
          soundEngine.playJump();
          this.spawnParticles(p.x + p.width / 2, p.y + p.height, 4, '#94A3B8', 80, 'square');
        }
        state.stuckTimer = 0;
      }
    } else {
      state.stuckTimer = Math.max(0, state.stuckTimer - dt);
    }
    state.lastX = p.x;
    state.lastY = p.y;

    // Detect closest active opponent
    const aliveOpponents = this.players.filter((pl) => pl.id !== p.id && pl.alive);
    let opponent: PlayerEntity | null = null;
    let closestOppDist = Infinity;
    for (const pl of aliveOpponents) {
      const d = Math.hypot(pl.x - p.x, pl.y - p.y);
      if (d < closestOppDist) {
        closestOppDist = d;
        opponent = pl;
      }
    }

    // Detect closest available crate
    const nearestCrate = this.crates.reduce((best: CrateEntity | null, c) => {
      if (c.collected) return best;
      const dist = Math.hypot(c.x - p.x, c.y - p.y);
      if (!best || dist < Math.hypot(best.x - p.x, best.y - p.y)) return c;
      return best;
    }, null);

    // Wormhole Strategy:
    // If the map has a wormhole (Classic map), humans use it to warp to the top!
    const wh = this.map.wormhole;
    const whMid = wh ? (wh.xStart + wh.xEnd) / 2 : 560;

    // Periodic decision check
    if (state.decisionTimer <= 0) {
      state.decisionTimer = diff === 'hard' ? 0.05 : diff === 'medium' ? 0.18 : 0.65;

      if (wh && diff !== 'easy') {
        const targetIsHigh = (opponent && opponent.y < 350) || (nearestCrate && nearestCrate.y < 350);
        const nearBottom = p.y > 440;
        const flankRoll = Math.random() < (diff === 'hard' ? 0.55 : 0.25);
        if (nearBottom && (targetIsHigh || flankRoll)) {
          state.wantsWormhole = true;
        }
      }
    }

    // Pick navigation target
    let targetX = p.x + p.width / 2;
    let targetY = p.y + p.height / 2;

    const cratePriority = diff === 'hard' ? (p.equipmentLevel < 7 ? 0.95 : 0.65) : diff === 'medium' ? 0.55 : 0.15;
    if (state.wantsWormhole && wh) {
      targetX = whMid;
      targetY = this.map.height; // dive into bottom gap!
    } else if (nearestCrate && (p.equipmentLevel < 4 || !opponent || Math.random() < cratePriority)) {
      targetX = nearestCrate.x + nearestCrate.size / 2;
      targetY = nearestCrate.y + nearestCrate.size / 2;
    } else if (opponent) {
      targetX = opponent.x + opponent.width / 2;
      targetY = opponent.y + opponent.height / 2;
    }

    // Dodging incoming enemy projectiles (Easy never dodges; Hard reacts fast)
    if (state.dodgeCooldown <= 0 && diff !== 'easy') {
      const dodgeRadius = diff === 'hard' ? 240 : 140;
      for (const proj of this.projectiles) {
        if (proj.ownerId !== p.id) {
          const pCenterX = p.x + p.width / 2;
          const pCenterY = p.y + p.height / 2;
          const pDist = Math.hypot(proj.x - pCenterX, proj.y - pCenterY);
          const headingToward =
            diff === 'medium' ||
            (proj.vx * (pCenterX - proj.x) + proj.vy * (pCenterY - proj.y)) > 0;
          if (pDist < dodgeRadius && headingToward) {
            if (p.onGround && state.jumpCooldown <= 0) {
              p.vy = PHYSICS.JUMP_VELOCITY;
              p.onGround = false;
              p.coyoteTimer = 0;
              state.jumpCooldown = diff === 'hard' ? 0.20 : 0.35;
              state.dodgeCooldown = diff === 'hard' ? 0.20 : 0.65;
              soundEngine.playJump();
              this.spawnParticles(pCenterX, p.y + p.height, 4, '#94A3B8', 80, 'square');
              break;
            }
          }
        }
      }
    }

    // Horizontal steering & Human combat strafing
    const dx = targetX - (p.x + p.width / 2);
    let dir = 0;

    const combatRange = diff === 'hard' ? 420 : diff === 'medium' ? 280 : 180;
    const inCombatRange = opponent && closestOppDist < combatRange && !state.wantsWormhole;
    if (inCombatRange) {
      if (state.strafeTimer <= 0) {
        state.strafeDir = state.strafeDir === 1 ? -1 : 1;
        state.strafeTimer = diff === 'hard'
          ? 0.25 + Math.random() * 0.4
          : diff === 'medium'
          ? 0.45 + Math.random() * 0.7
          : 0.8 + Math.random() * 0.8;
      }
      dir = diff === 'easy' ? 0 : state.strafeDir;
      // Tactical hop while strafe-shooting (Easy never hops; Hard jump-shots)
      const hopChance = diff === 'hard' ? 0.16 : diff === 'medium' ? 0.04 : 0;
      if (hopChance > 0 && p.onGround && state.jumpCooldown <= 0 && Math.random() < hopChance) {
        p.vy = PHYSICS.JUMP_VELOCITY * 0.88;
        p.onGround = false;
        p.coyoteTimer = 0;
        state.jumpCooldown = diff === 'hard' ? 0.28 : 0.45;
        soundEngine.playJump();
      }
    } else {
      if (dx > 10) dir = 1;
      else if (dx < -10) dir = -1;
      else dir = diff === 'easy' ? 0 : state.strafeDir;
    }

    // Aiming / Facing:
    // When opponent is in sight, always face and aim at them!
    if (opponent && closestOppDist < 750) {
      p.facing = opponent.x >= p.x ? 1 : -1;
    } else if (dir !== 0) {
      p.facing = dir > 0 ? 1 : -1;
    }

    // Vertical traversal jumping (climbing platforms)
    if (targetY < p.y - 22 && p.onGround && state.jumpCooldown <= 0) {
      const jumpRoll = Math.random() < (diff === 'easy' ? 0.5 : diff === 'medium' ? 0.8 : 0.95);
      if (jumpRoll) {
        p.vy = PHYSICS.JUMP_VELOCITY;
        p.onGround = false;
        p.coyoteTimer = 0;
        state.jumpCooldown = 0.28;
        soundEngine.playJump();
        this.spawnParticles(p.x + p.width / 2, p.y + p.height, 5, '#94A3B8', 90, 'square');
      }
    }

    // Jumping over ledges if wall or platform obstacle ahead
    if (dir !== 0 && p.onGround && state.jumpCooldown <= 0) {
      for (const plat of this.map.platforms) {
        if (plat.kind === 'platform' || plat.kind === 'floor') {
          const checkX = p.x + p.width / 2 + dir * 30;
          const checkY = p.y + p.height / 2;
          if (checkX >= plat.x && checkX <= plat.x + plat.w && checkY >= plat.y && checkY <= plat.y + plat.h) {
            p.vy = PHYSICS.JUMP_VELOCITY;
            p.onGround = false;
            p.coyoteTimer = 0;
            state.jumpCooldown = 0.32;
            soundEngine.playJump();
            break;
          }
        }
      }
    }

    // Movement speed & physics acceleration
    const speedMult = diff === 'easy' ? 0.45 : diff === 'medium' ? 0.96 : 1.16;
    const maxSpeed = PHYSICS.MAX_MOVE_SPEED * speedMult;
    const accel = p.onGround ? PHYSICS.MOVE_ACCEL : PHYSICS.AIR_ACCEL;
    const decel = p.onGround ? PHYSICS.MOVE_DECEL : PHYSICS.AIR_DECEL;

    if (dir !== 0) {
      const targetVx = dir * maxSpeed;
      if (p.vx < targetVx) p.vx = Math.min(targetVx, p.vx + accel * dt);
      else if (p.vx > targetVx) p.vx = Math.max(targetVx, p.vx - accel * dt);
    } else {
      if (p.vx > 0) p.vx = Math.max(0, p.vx - decel * dt);
      else if (p.vx < 0) p.vx = Math.min(0, p.vx + decel * dt);
    }

    // Gravity
    p.vy = Math.min(PHYSICS.MAX_FALL_SPEED, p.vy + PHYSICS.GRAVITY * dt);

    // Platform collision X
    p.x += p.vx * dt;
    for (const plat of this.map.platforms) {
      if (rectOverlap(p.x, p.y, p.width, p.height, plat.x, plat.y, plat.w, plat.h)) {
        if (p.vx > 0) {
          p.x = plat.x - p.width;
          p.vx = 0;
        } else if (p.vx < 0) {
          p.x = plat.x + plat.w;
          p.vx = 0;
        }
      }
    }

    // Platform collision Y
    const wasOnGround = p.onGround;
    p.y += p.vy * dt;
    p.onGround = false;

    for (const plat of this.map.platforms) {
      if (rectOverlap(p.x, p.y, p.width, p.height, plat.x, plat.y, plat.w, plat.h)) {
        if (p.vy > 0) {
          p.y = plat.y - p.height;
          if (!wasOnGround && p.vy > 180) {
            p.squashX = 1.24;
            p.squashY = 0.78;
            soundEngine.playLand();
          }
          p.vy = 0;
          p.onGround = true;
          p.coyoteTimer = PHYSICS.COYOTE_TIME;
        } else if (p.vy < 0) {
          p.y = plat.y + plat.h;
          p.vy = 0;
        }
      }
    }

    // Keep within horizontal boundaries
    p.x = Math.max(24, Math.min(this.map.width - 24 - p.width, p.x));

    // Wormhole collision & fall-through!
    const centerX = p.x + p.width / 2;
    const inWormholeX = !!wh && centerX >= wh.xStart && centerX <= wh.xEnd;

    if (wh && inWormholeX) {
      if (p.y >= this.map.height - 10) {
        // FALL THROUGH THE WORMHOLE!
        const entryX = p.x + p.width / 2;
        const clampedX = Math.max(
          wh.xStart + 6,
          Math.min(wh.xEnd - p.width - 6, p.x)
        );
        p.x = clampedX;
        p.y = 4;
        p.vy = Math.min(Math.max(p.vy, 280), 540);
        p.onGround = false;
        p.squashX = 0.78;
        p.squashY = 1.24;
        state.wantsWormhole = false; // Successfully warped through!

        const exitX = p.x + p.width / 2;
        soundEngine.playWormhole();
        this.spawnParticles(entryX, this.map.height - 12, 10, '#38BDF8', 140, 'circle');
        this.spawnParticles(exitX, 16, 12, '#A78BFA', 150, 'circle');
        this.impactRings.push(
          {
            x: entryX,
            y: this.map.height - 10,
            radius: 4,
            maxRadius: 28,
            color: '#38BDF8',
            life: 0.22,
            maxLife: 0.22,
          },
          {
            x: exitX,
            y: 16,
            radius: 4,
            maxRadius: 30,
            color: '#A78BFA',
            life: 0.24,
            maxLife: 0.24,
          }
        );
      } else if (p.y < 0) {
        p.y = 0;
        if (p.vy < 0) p.vy = 0;
      }
    } else {
      p.y = Math.max(24, Math.min(this.map.height - 24 - p.height, p.y));
    }

    // Firing logic against opponent
    if (opponent) {
      const oppDx = (opponent.x + opponent.width / 2) - (p.x + p.width / 2);
      const oppDy = (opponent.y + opponent.height / 2) - (p.y + p.height / 2);
      const isFacingOpp = (oppDx >= 0 && p.facing === 1) || (oppDx < 0 && p.facing === -1);
      const losTolerance = diff === 'hard' ? 120 : diff === 'medium' ? 80 : 32;
      const inLineOfSight = Math.abs(oppDy) < losTolerance || (diff !== 'easy' && Math.abs(p.vy) > 80 && Math.abs(oppDy) < losTolerance + 55);
      const range = diff === 'easy' ? 320 : diff === 'medium' ? 720 : 1100;
      const fireChance = diff === 'easy' ? 0.15 : diff === 'medium' ? 0.85 : 1.0;

      if (closestOppDist < range && isFacingOpp && inLineOfSight) {
        if (p.fireCooldown <= 0 && !p.isRecharging && p.burstRemaining <= 0 && Math.random() < fireChance) {
          this.triggerEquipmentFire(p);
          if (diff === 'easy') {
            p.fireCooldown += 1.4;
          }
        }
      }
    }

    // Squash & stretch recovery
    p.squashX += (1 - p.squashX) * Math.min(1, dt * 16);
    p.squashY += (1 - p.squashY) * Math.min(1, dt * 16);

    // Animation states
    if (p.hurtFlashTimer > 0.04) {
      p.animState = 'hurt';
    } else if (p.muzzleFlashTimer > 0) {
      p.animState = 'shoot';
    } else if (!p.onGround) {
      p.animState = p.vy < 0 ? 'jump' : 'fall';
    } else if (Math.abs(p.vx) > 25) {
      p.animState = 'run';
      p.runCycle += dt * (Math.abs(p.vx) * 0.045);
    } else {
      p.animState = 'idle';
      p.runCycle += dt * 3;
    }
  }

  private updatePlayer(p: PlayerEntity, dt: number): void {
    const setup = this.settings.playerSetups[p.id - 1];
    const bindings = setup.bindings;

    // Independent progression decay runs whenever player > Level 1
    this.updateEquipmentDecay(p, dt);

    if (!p.alive) {
      if (this.canPlayerRespawn(p)) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          this.respawnPlayer(p);
        }
      }
      return;
    }

    p.equipAnimPhase += dt * (2.5 + p.equipmentLevel * 0.9);
    if (p.spawnProtectionTimer > 0) p.spawnProtectionTimer = Math.max(0, p.spawnProtectionTimer - dt);
    if (p.fireCooldown > 0) p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    if (p.muzzleFlashTimer > 0) p.muzzleFlashTimer = Math.max(0, p.muzzleFlashTimer - dt);
    if (p.hurtFlashTimer > 0) p.hurtFlashTimer = Math.max(0, p.hurtFlashTimer - dt);
    if (p.dropThroughTimer > 0) p.dropThroughTimer = Math.max(0, p.dropThroughTimer - dt);
    if (p.lastHitTimer > 0) {
      p.lastHitTimer -= dt;
      if (p.lastHitTimer <= 0) p.lastHitByPlayerId = null;
    }

    // Recharge timer for limited-charge equipment
    const equip = EQUIPMENT_LEVELS[p.equipmentLevel];
    if (p.isRecharging) {
      p.rechargeTimer -= dt;
      if (p.rechargeTimer <= 0) {
        p.isRecharging = false;
        p.rechargeTimer = 0;
        p.charges = equip.maxCharges;
        soundEngine.playRechargeComplete();
        this.spawnFloatingText(p.x + p.width / 2, p.y - 10, 'CHARGED', undefined, equip.color);
      }
    }

    // Continue active firing bursts (e.g. Level 2 Twin Repeater)
    if (p.burstRemaining > 0) {
      p.burstTimer -= dt;
      if (p.burstTimer <= 0) {
        p.burstRemaining -= 1;
        p.burstTimer = equip.burstInterval;
        this.emitEquipmentShot(p, equip);
      }
    }

    // Horizontal movement
    const moveLeft = this.input.isDown(bindings.left);
    const moveRight = this.input.isDown(bindings.right);
    const dir = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);
    if (dir !== 0) p.facing = dir > 0 ? 1 : -1;

    const maxSpeed = PHYSICS.MAX_MOVE_SPEED;
    const accel = p.onGround ? PHYSICS.MOVE_ACCEL : PHYSICS.AIR_ACCEL;
    const decel = p.onGround ? PHYSICS.MOVE_DECEL : PHYSICS.AIR_DECEL;

    if (dir !== 0) {
      const targetVx = dir * maxSpeed;
      if (p.vx < targetVx) p.vx = Math.min(targetVx, p.vx + accel * dt);
      else if (p.vx > targetVx) p.vx = Math.max(targetVx, p.vx - accel * dt);
    } else {
      if (p.vx > 0) p.vx = Math.max(0, p.vx - decel * dt);
      else if (p.vx < 0) p.vx = Math.min(0, p.vx + decel * dt);
    }

    // Coyote & Jump Buffer
    if (p.onGround) {
      p.coyoteTimer = PHYSICS.COYOTE_TIME;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    if (this.input.wasPressed(bindings.jump)) {
      p.jumpBufferTimer = PHYSICS.JUMP_BUFFER;
    } else {
      p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    }

    if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
      p.vy = PHYSICS.JUMP_VELOCITY;
      p.onGround = false;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      p.squashX = 0.78;
      p.squashY = 1.25;
      soundEngine.playJump();
      this.spawnParticles(p.x + p.width / 2, p.y + p.height, 5, '#94A3B8', 90, 'square');
    }

    // Gravity
    p.vy = Math.min(PHYSICS.MAX_FALL_SPEED, p.vy + PHYSICS.GRAVITY * dt);

    // Move & Collide X (all blocks and platforms are solid)
    p.x += p.vx * dt;
    for (const plat of this.map.platforms) {
      if (rectOverlap(p.x, p.y, p.width, p.height, plat.x, plat.y, plat.w, plat.h)) {
        if (p.vx > 0) {
          p.x = plat.x - p.width;
          p.vx = 0;
        } else if (p.vx < 0) {
          p.x = plat.x + plat.w;
          p.vx = 0;
        }
      }
    }

    // Move & Collide Y (solid top landing and underside head-bump)
    const wasOnGround = p.onGround;
    p.y += p.vy * dt;
    p.onGround = false;

    for (const plat of this.map.platforms) {
      if (rectOverlap(p.x, p.y, p.width, p.height, plat.x, plat.y, plat.w, plat.h)) {
        if (p.vy > 0) {
          p.y = plat.y - p.height;
          if (!wasOnGround && p.vy > 180) {
            p.squashX = 1.24;
            p.squashY = 0.78;
            soundEngine.playLand();
          }
          p.vy = 0;
          p.onGround = true;
        } else if (p.vy < 0) {
          p.y = plat.y + plat.h;
          p.vy = 0;
        }
      }
    }

    p.x = Math.max(24, Math.min(this.map.width - 24 - p.width, p.x));

    const wh = this.map.wormhole;
    const centerX = p.x + p.width / 2;
    const inWormholeX = !!wh && centerX >= wh.xStart && centerX <= wh.xEnd;

    if (wh && inWormholeX) {
      if (p.y >= this.map.height - 10) {
        const entryX = p.x + p.width / 2;
        const clampedX = Math.max(
          wh.xStart + 6,
          Math.min(wh.xEnd - p.width - 6, p.x)
        );
        p.x = clampedX;
        p.y = 4;
        p.vy = Math.min(Math.max(p.vy, 260), 540);
        p.onGround = false;
        p.squashX = 0.78;
        p.squashY = 1.24;

        const exitX = p.x + p.width / 2;
        soundEngine.playWormhole();
        this.spawnParticles(entryX, this.map.height - 12, 10, '#38BDF8', 140, 'circle');
        this.spawnParticles(exitX, 16, 12, '#A78BFA', 150, 'circle');
        this.impactRings.push(
          {
            x: entryX,
            y: this.map.height - 10,
            radius: 4,
            maxRadius: 28,
            color: '#38BDF8',
            life: 0.22,
            maxLife: 0.22,
          },
          {
            x: exitX,
            y: 16,
            radius: 4,
            maxRadius: 30,
            color: '#A78BFA',
            life: 0.24,
            maxLife: 0.24,
          }
        );
      } else if (p.y < 0) {
        p.y = 0;
        if (p.vy < 0) p.vy = 0;
      }
    } else {
      p.y = Math.max(24, Math.min(this.map.height - 24 - p.height, p.y));
    }

    // Firing input
    if (this.input.isDown(bindings.shoot) && p.fireCooldown <= 0 && !p.isRecharging && p.burstRemaining <= 0) {
      this.triggerEquipmentFire(p);
    }

    // Squash & stretch recovery
    p.squashX += (1 - p.squashX) * Math.min(1, dt * 16);
    p.squashY += (1 - p.squashY) * Math.min(1, dt * 16);

    if (p.hurtFlashTimer > 0.04) {
      p.animState = 'hurt';
    } else if (p.muzzleFlashTimer > 0) {
      p.animState = 'shoot';
    } else if (!p.onGround) {
      p.animState = p.vy < 0 ? 'jump' : 'fall';
    } else if (Math.abs(p.vx) > 25) {
      p.animState = 'run';
      p.runCycle += dt * (Math.abs(p.vx) * 0.045);
    } else {
      p.animState = 'idle';
      p.runCycle += dt * 3;
    }
  }

  private updateEquipmentDecay(p: PlayerEntity, dt: number): void {
    if (p.equipmentLevel <= 1) {
      p.decayTimer = 0;
      p.decayWarningActive = false;
      return;
    }

    p.decayTimer -= dt;
    p.decayWarningActive = p.decayTimer <= this.settings.match.decayWarningSeconds;

    if (p.decayTimer <= 0) {
      const nextLevel = Math.max(1, p.equipmentLevel - 1) as EquipmentLevel;
      setPlayerEquipmentLevel(p, nextLevel, this.settings.match.decayIntervalSeconds);
      const equip = EQUIPMENT_LEVELS[nextLevel];

      soundEngine.playDowngrade();
      if (p.alive) {
        this.spawnFloatingText(
          p.x + p.width / 2,
          p.y - 14,
          `DOWNGRADED → LVL ${nextLevel}`,
          equip.shortName,
          '#F87171'
        );
        this.spawnParticles(p.x + p.width / 2, p.y + p.height / 2, 10, '#F87171', 120, 'square');
      }
      this.pushNotification(
        `${p.name} decayed to Level ${nextLevel} (${equip.shortName})`,
        '#F87171'
      );
    }
  }

  private triggerEquipmentFire(p: PlayerEntity): void {
    const equip = EQUIPMENT_LEVELS[p.equipmentLevel];

    if (equip.maxCharges > 0) {
      if (p.charges <= 0) {
        p.isRecharging = true;
        p.rechargeTimer = equip.rechargeDuration;
        return;
      }
      p.charges -= 1;
      if (p.charges <= 0) {
        p.isRecharging = true;
        p.rechargeTimer = equip.rechargeDuration;
      }
    }

    p.fireCooldown = equip.cooldown;
    this.emitEquipmentShot(p, equip);

    if (equip.burstCount > 1) {
      p.burstRemaining = equip.burstCount - 1;
      p.burstTimer = equip.burstInterval;
    }
  }

  private emitEquipmentShot(p: PlayerEntity, equip: (typeof EQUIPMENT_LEVELS)[EquipmentLevel]): void {
    p.muzzleFlashTimer = 0.09;
    p.squashX = 0.88;
    p.squashY = 1.12;
    p.vx -= p.facing * equip.recoil;

    const muzzleOffset = 3 + equip.level;
    const muzzleX = p.x + p.width / 2 + p.facing * (p.width / 2 + muzzleOffset);
    const muzzleY = p.y + p.height * 0.48;

    soundEngine.playShoot(equip.level);
    this.spawnParticles(
      muzzleX,
      muzzleY,
      4 + equip.level,
      equip.color,
      120 + equip.level * 20,
      equip.projectileShape === 'triangle'
        ? 'triangle'
        : equip.projectileShape === 'diamond'
        ? 'diamond'
        : 'circle'
    );

    for (let i = 0; i < equip.pelletCount; i++) {
      const spreadOffset =
        equip.pelletCount === 1
          ? (Math.random() - 0.5) * equip.spreadAngle
          : (i / (equip.pelletCount - 1) - 0.5) * equip.spreadAngle;

      const baseAngle = p.facing === 1 ? 0 : Math.PI;
      const angle = baseAngle + spreadOffset;

      this.projectiles.push({
        id: nextProjectileId++,
        ownerId: p.id,
        level: equip.level,
        shape: equip.projectileShape,
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(angle) * equip.projectileSpeed,
        vy: Math.sin(angle) * equip.projectileSpeed,
        angle,
        spin: equip.level >= 3 ? (p.facing === 1 ? 9 : -9) : 0,
        radius: equip.projectileRadius,
        damage: equip.damage,
        knockback: equip.knockback,
        lifetime: equip.projectileLifetime,
        maxLifetime: equip.projectileLifetime,
        color: equip.color,
        glowColor: equip.glowColor,
        impactRing: equip.impactRing,
      });
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      const moveDt = Math.min(dt, Math.max(0, proj.lifetime));
      const startX = proj.x;
      const startY = proj.y;
      const dx = proj.vx * moveDt;
      const dy = proj.vy * moveDt;

      proj.angle += proj.spin * moveDt;
      proj.lifetime -= dt;

      const dist = Math.hypot(dx, dy);
      const steps = Math.max(1, Math.ceil(dist / 4));
      const playerHitRadius =
        proj.shape === 'diamond'
          ? proj.radius * 1.65
          : proj.shape === 'star'
          ? proj.radius * 1.55
          : proj.shape === 'triangle'
          ? proj.radius * 1.4
          : proj.shape === 'orb'
          ? proj.radius * 1.35
          : proj.radius * 1.15;
      const wallHitRadius = proj.radius * 0.8;

      let resolved = false;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const curX = startX + dx * t;
        const curY = startY + dy * t;
        proj.x = curX;
        proj.y = curY;

        if (
          curX < -20 ||
          curX > this.map.width + 20 ||
          curY < -12 ||
          curY > this.map.height + 12
        ) {
          this.projectiles.splice(i, 1);
          resolved = true;
          break;
        }

        // Check players before walls along each sub-step so standing enemies aren't shielded by floors/walls behind them
        let hitPlayer = false;
        for (const target of this.players) {
          if (!target.alive || target.id === proj.ownerId || target.spawnProtectionTimer > 0) {
            continue;
          }
          if (
            rectOverlap(
              curX - playerHitRadius,
              curY - playerHitRadius,
              playerHitRadius * 2,
              playerHitRadius * 2,
              target.x,
              target.y,
              target.width,
              target.height
            )
          ) {
            const kbDir = proj.vx >= 0 ? 1 : -1;
            this.applyDamage(target, proj.ownerId, proj.damage, kbDir * proj.knockback, -105, proj.level);
            this.spawnImpactEffect(proj, true);
            hitPlayer = true;
            break;
          }
        }

        if (hitPlayer) {
          this.projectiles.splice(i, 1);
          resolved = true;
          break;
        }

        let hitWall = false;
        for (const plat of this.map.platforms) {
          if (
            rectOverlap(
              curX - wallHitRadius,
              curY - wallHitRadius,
              wallHitRadius * 2,
              wallHitRadius * 2,
              plat.x,
              plat.y,
              plat.w,
              plat.h
            )
          ) {
            if ((proj.shape === 'triangle' || proj.level === 7) && plat.kind === 'wall') {
              proj.vx = -proj.vx;
              proj.x = proj.vx > 0 ? plat.x + plat.w + wallHitRadius + 1 : plat.x - wallHitRadius - 1;
              soundEngine.playImpact(false, proj.level);
              this.spawnParticles(proj.x, proj.y, 4, proj.color, 90, 'triangle');
              resolved = true;
              break;
            }
            hitWall = true;
            break;
          }
        }

        if (resolved) break;

        if (hitWall) {
          soundEngine.playImpact(false, proj.level);
          this.spawnImpactEffect(proj, false);
          this.projectiles.splice(i, 1);
          resolved = true;
          break;
        }
      }

      if (!resolved && proj.lifetime <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (!resolved && proj.level >= 4 && Math.random() < 0.45) {
        this.spawnParticles(proj.x, proj.y, 1, proj.color, 45, 'circle');
      }
    }
  }

  private spawnImpactEffect(proj: Projectile, hitPlayer: boolean): void {
    const pShape =
      proj.shape === 'triangle' ? 'triangle' : proj.shape === 'diamond' ? 'diamond' : 'circle';
    const count = hitPlayer ? 8 + proj.level * 2 : 4 + proj.level;
    this.spawnParticles(proj.x, proj.y, count, proj.color, 130 + proj.level * 22, pShape);

    if (proj.impactRing) {
      this.impactRings.push({
        x: proj.x,
        y: proj.y,
        radius: 4,
        maxRadius: 18 + proj.level * 5,
        color: proj.color,
        life: 0.2,
        maxLife: 0.2,
      });
    }

    if (proj.level >= 4) {
      this.addShake(hitPlayer ? 5.5 : 3.5);
    }
  }

  private applyDamage(
    target: PlayerEntity,
    attackerId: number,
    amount: number,
    kbX: number,
    kbY: number,
    level: EquipmentLevel
  ): void {
    target.health = Math.max(0, target.health - amount);
    target.hurtFlashTimer = 0.14;
    soundEngine.playImpact(true, level);

    target.vx += kbX;
    target.vy += kbY;
    target.squashX = 0.8;
    target.squashY = 1.22;

    target.lastHitByPlayerId = attackerId;
    target.lastHitTimer = 4.0;

    this.addShake(Math.min(6, amount * 0.14));

    if (target.health <= 0) {
      this.eliminatePlayer(target, attackerId);
    }
  }

  private eliminatePlayer(victim: PlayerEntity, killerId: number | null): void {
    victim.alive = false;
    victim.deaths += 1;
    victim.burstRemaining = 0;
    victim.animState = 'eliminated';

    const isLastStanding =
      this.settings.match.mode === 'LAST_PLAYER_STANDING' || !this.settings.match.respawnEnabled;

    if (isLastStanding && victim.lives > 0) {
      victim.lives = Math.max(0, victim.lives - 1);
    }

    if (this.canPlayerRespawn(victim)) {
      victim.respawnTimer = this.settings.match.respawnDelaySeconds;
    }

    const killer = killerId ? this.players.find((p) => p.id === killerId) : null;
    if (killer && killer.id !== victim.id) {
      killer.kills += 1;
      killer.score += 1;
      this.pushNotification(
        isLastStanding
          ? `${killer.name} broke ${victim.name}'s heart (${victim.lives} left)`
          : `${killer.name} eliminated ${victim.name}`,
        killer.color
      );
    } else {
      this.pushNotification(`${victim.name} was eliminated`, victim.color);
    }

    soundEngine.playElimination();
    this.addShake(8.5);
    this.spawnParticles(
      victim.x + victim.width / 2,
      victim.y + victim.height / 2,
      24,
      isLastStanding ? '#F43F5E' : victim.color,
      260,
      isLastStanding ? 'diamond' : 'square'
    );
    this.spawnFloatingText(
      victim.x + victim.width / 2,
      victim.y,
      isLastStanding ? (victim.lives > 0 ? 'HEART BROKEN' : 'NO HEARTS LEFT') : 'ELIMINATED',
      isLastStanding
        ? `${victim.lives} / ${victim.maxLives} hearts`
        : killer
        ? `by ${killer.name}`
        : undefined,
      isLastStanding ? '#F43F5E' : victim.color
    );
  }

  private canPlayerRespawn(p: PlayerEntity): boolean {
    if (this.settings.match.mode !== 'LAST_PLAYER_STANDING' && this.settings.match.respawnEnabled) {
      return true;
    }
    return p.lives > 0;
  }

  private respawnPlayer(p: PlayerEntity): void {
    const bestSpawn = this.pickSafestSpawn();
    const equip = EQUIPMENT_LEVELS[p.equipmentLevel];
    p.x = bestSpawn.x;
    p.y = bestSpawn.y;
    p.vx = 0;
    p.vy = 0;
    p.facing = bestSpawn.facing;
    p.health = p.maxHealth;
    p.alive = true;
    p.spawnProtectionTimer = PHYSICS.SPAWN_PROTECTION;
    p.fireCooldown = 0.15;
    p.burstRemaining = 0;
    p.isRecharging = false;
    p.charges = equip.maxCharges;
    p.hurtFlashTimer = 0;
    p.squashX = 0.72;
    p.squashY = 1.32;
    p.lastHitByPlayerId = null;
    p.animState = 'idle';

    soundEngine.playRespawn();
    this.spawnParticles(p.x + p.width / 2, p.y + p.height / 2, 12, p.color, 160, 'circle');
  }

  private pickSafestSpawn(): SpawnPoint {
    const aliveEnemies = this.players.filter((p) => p.alive);
    if (aliveEnemies.length === 0) {
      return this.map.spawns[Math.floor(Math.random() * this.map.spawns.length)];
    }

    let bestSpawn = this.map.spawns[0];
    let bestMinDist = -1;

    for (const sp of this.map.spawns) {
      let minDist = Infinity;
      for (const enemy of aliveEnemies) {
        const d = Math.hypot(sp.x - enemy.x, sp.y - enemy.y);
        if (d < minDist) minDist = d;
      }
      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        bestSpawn = sp;
      }
    }
    return bestSpawn;
  }

  private rollDesiredCrateCount(openingRamp = false): number {
    const cap = Math.max(2, Math.min(6, this.settings.match.maxCratesOnMap));
    const pool = openingRamp ? [3, 3, 4, 4, 5] : [2, 3, 3, 3, 4, 4, 5];
    const picked = pool[Math.floor(Math.random() * pool.length)];
    return Math.min(cap, picked);
  }

  private updateCrates(dt: number): void {
    const { crateSpawnInterval, decayIntervalSeconds } = this.settings.match;

    for (let i = this.crates.length - 1; i >= 0; i--) {
      const c = this.crates[i];
      c.spawnAnim = Math.min(1, c.spawnAnim + dt * 4.5);
      c.bobPhase += dt * 3.2;
      c.lifetime -= dt;

      if (c.lifetime <= 0 || c.collected) {
        this.crates.splice(i, 1);
        this.desiredCrateCount = this.rollDesiredCrateCount(false);
        continue;
      }

      const crateCx = c.x + c.size / 2;
      const crateCy = c.y + c.size / 2;

      for (const p of this.players) {
        if (!p.alive || c.collected) continue;
        if (rectOverlap(p.x, p.y, p.width, p.height, c.x, c.y, c.size, c.size)) {
          c.collected = true;
          p.cratesCollected += 1;

          const feedback = applyCrateEquipmentUpgrade(p, decayIntervalSeconds);
          const prevPeak = this.peakLevels.get(p.id) || 1;
          if (feedback.newLevel > prevPeak) {
            this.peakLevels.set(p.id, feedback.newLevel);
          }

          soundEngine.playUpgrade(feedback.newLevel);
          this.spawnParticles(crateCx, crateCy, 18, feedback.color, 210, 'diamond');
          this.impactRings.push({
            x: crateCx,
            y: crateCy,
            radius: 6,
            maxRadius: 38,
            color: feedback.color,
            life: 0.25,
            maxLife: 0.25,
          });
          this.spawnFloatingText(
            crateCx,
            c.y - 8,
            feedback.label,
            feedback.subtext,
            feedback.color
          );
          this.pushNotification(`${p.name}: ${feedback.label}`, feedback.color);
          this.crates.splice(i, 1);
          this.desiredCrateCount = this.rollDesiredCrateCount(false);
          break;
        }
      }
    }

    // Spawn crates strictly one at a time on staggered intervals toward a random 2-5 target
    this.crateSpawnTimer -= dt;
    if (this.crateSpawnTimer <= 0) {
      if (this.crates.length < this.desiredCrateCount) {
        const crate = spawnEquipmentCrate(this.map, this.crates, this.players);
        if (crate) {
          this.crates.push(crate);
          soundEngine.playCrateSpawn();
          this.spawnParticles(
            crate.x + crate.size / 2,
            crate.y + crate.size / 2,
            8,
            '#FACC15',
            90,
            'diamond'
          );
        }
        this.crateSpawnTimer =
          this.crates.length < 3
            ? 1.5 + Math.random() * 1.4
            : Math.max(2.2, crateSpawnInterval * (0.7 + Math.random() * 0.6));
      } else {
        this.desiredCrateCount = this.rollDesiredCrateCount(false);
        this.crateSpawnTimer = Math.max(2.5, crateSpawnInterval * (0.75 + Math.random() * 0.5));
      }
    }
  }

  private updateEffects(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += pt.gravity * dt;
      pt.rotation += pt.rotSpeed * dt;
      pt.life -= dt;
      pt.alpha = Math.max(0, pt.life / pt.maxLife);
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
      }
    }

    for (let i = this.impactRings.length - 1; i >= 0; i--) {
      const ring = this.impactRings[i];
      ring.life -= dt;
      const progress = 1 - Math.max(0, ring.life / ring.maxLife);
      ring.radius = 4 + (ring.maxRadius - 4) * progress;
      if (ring.life <= 0) {
        this.impactRings.splice(i, 1);
      }
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y += ft.vy * dt;
      ft.life -= dt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  private checkMatchEnd(): void {
    const { mode, durationSeconds, scoreLimit, respawnEnabled } = this.settings.match;
    const timeExpired = durationSeconds > 0 && this.timeElapsed >= durationSeconds;

    if (mode === 'LAST_PLAYER_STANDING' || !respawnEnabled) {
      const remaining = this.players.filter((p) => p.alive || p.lives > 0);
      if (remaining.length <= 1 || timeExpired) {
        this.finishMatch();
      }
      return;
    }

    const someoneHitLimit = scoreLimit > 0 && this.players.some((p) => p.score >= scoreLimit);
    if (someoneHitLimit || timeExpired) {
      this.finishMatch();
    }
  }

  private finishMatch(): void {
    if (this.matchEnded) return;
    this.matchEnded = true;
    this.input.setGameplayActive(false);
    soundEngine.stopMusic();
    soundEngine.playVictory();

    const { mode } = this.settings.match;
    const isLastStanding =
      mode === 'LAST_PLAYER_STANDING' || !this.settings.match.respawnEnabled;

    const sorted = [...this.players].sort((a, b) => {
      if (isLastStanding) {
        const aSurviving = a.alive || a.lives > 0 ? 1 : 0;
        const bSurviving = b.alive || b.lives > 0 ? 1 : 0;
        if (bSurviving !== aSurviving) return bSurviving - aSurviving;
        if (b.lives !== a.lives) return b.lives - a.lives;
      }
      if (b.score !== a.score) return b.score - a.score;
      if (b.kills !== a.kills) return b.kills - a.kills;
      return a.deaths - b.deaths;
    });

    const isTied = (a: PlayerEntity, b: PlayerEntity): boolean => {
      if (isLastStanding) {
        const aSurv = a.alive || a.lives > 0 ? 1 : 0;
        const bSurv = b.alive || b.lives > 0 ? 1 : 0;
        return aSurv === bSurv && a.lives === b.lives && a.score === b.score;
      }
      return a.score === b.score;
    };

    const top = sorted[0];
    const second = sorted[1];
    const survivingCount = isLastStanding
      ? this.players.filter((p) => p.alive || p.lives > 0).length
      : 0;

    let winnerType: MatchResult['winnerType'] = 'player';
    let winnerPlayerId: number | null = top.id;
    let winnerLabel = `${top.name} Wins`;
    let winnerColor = top.color;

    const drawTriggered = isLastStanding
      ? survivingCount === 0 || (survivingCount > 1 && !!second && isTied(top, second))
      : !!second && isTied(top, second);

    if (drawTriggered) {
      winnerType = 'draw';
      winnerPlayerId = null;
      winnerLabel = 'Draw';
      winnerColor = '#94A3B8';
    }

    const ranks: number[] = [];
    for (let i = 0; i < sorted.length; i++) {
      if (i > 0 && isTied(sorted[i], sorted[i - 1])) {
        ranks.push(ranks[i - 1]);
      } else {
        ranks.push(i + 1);
      }
    }

    const result: MatchResult = {
      mode,
      mapId: this.map.id,
      durationSeconds: Math.round(this.timeElapsed),
      winnerType,
      winnerPlayerId,
      winnerLabel,
      winnerColor,
      standings: sorted.map((p, idx) => ({
        rank: ranks[idx],
        id: p.id,
        name: p.name,
        color: p.color,
        score: p.score,
        kills: p.kills,
        deaths: p.deaths,
        cratesCollected: p.cratesCollected,
        peakLevel: this.peakLevels.get(p.id) || p.equipmentLevel,
      })),
    };

    this.emitHudSnapshot();
    this.onMatchEnd(result);
  }

  private addShake(amount: number): void {
    if (!this.settings.visual.screenShake) return;
    this.shakeMagnitude = Math.min(11, Math.max(this.shakeMagnitude, amount));
  }

  private spawnParticles(
    x: number,
    y: number,
    count: number,
    color: string,
    speed: number,
    shape: Particle['shape']
  ): void {
    if (!this.settings.visual.particleEffects) return;
    const maxParticles =
      this.settings.visual.graphicsQuality === 'low'
        ? 60
        : this.settings.visual.graphicsQuality === 'medium'
        ? 120
        : 220;
    if (this.particles.length >= maxParticles) return;
    const qualityMult =
      this.settings.visual.graphicsQuality === 'low'
        ? 0.4
        : this.settings.visual.graphicsQuality === 'medium'
        ? 0.75
        : 1.0;
    const total = Math.max(1, Math.round(count * qualityMult));
    for (let i = 0; i < total; i++) {
      const angle = Math.random() * Math.PI * 2;
      const mag = (0.3 + Math.random() * 0.7) * speed;
      const life = 0.22 + Math.random() * 0.32;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag - 35,
        size: 3 + Math.random() * 3.5,
        color,
        alpha: 1,
        life,
        maxLife: life,
        gravity: 320,
        shape,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 12,
      });
    }
  }

  private spawnFloatingText(
    x: number,
    y: number,
    text: string,
    subtext: string | undefined,
    color: string
  ): void {
    this.floatingTexts.push({
      x,
      y,
      vy: -44,
      text,
      subtext,
      color,
      life: 1.3,
      maxLife: 1.3,
    });
  }

  private pushNotification(text: string, color: string): void {
    this.recentNotification = {
      text,
      color,
      id: nextNotificationId++,
      timer: 2.6,
    };
  }

  private updateDynamicArena(dt: number): void {
    // 0. Map-specific interactive feature
    if (this.map.specialFeature === 'bounce_pad') {
      const padX = this.map.width / 2 - 40;
      const padY = this.map.height - 34;
      for (const p of this.players) {
        if (!p.alive) continue;
        if (
          p.x + p.width > padX &&
          p.x < padX + 80 &&
          p.y + p.height >= padY &&
          p.y <= padY + 14 &&
          p.vy >= -40
        ) {
          p.vy = PHYSICS.JUMP_VELOCITY * 1.25;
          p.onGround = false;
          soundEngine.playJump();
          this.spawnParticles(p.x + p.width / 2, padY, 6, '#10B981', 120, 'square');
        }
      }
    } else if (this.map.specialFeature === 'arena_switch') {
      const swX = this.map.width / 2 - 22;
      const swY = this.map.height - 34;
      for (const p of this.players) {
        if (!p.alive || this.portalCooldowns.has(p.id)) continue;
        if (
          p.x + p.width > swX &&
          p.x < swX + 44 &&
          p.y + p.height >= swY &&
          p.y <= swY + 12
        ) {
          p.vy = PHYSICS.JUMP_VELOCITY * 1.1;
          p.vx += p.facing * 180;
          this.portalCooldowns.set(p.id, 1.5);
          soundEngine.playJump();
          this.spawnParticles(swX + 22, swY, 8, '#F59E0B', 130, 'circle');
        }
      }
    }

    if (this.map.specialFeature === 'moving_platform' && !this.activeTransformation) {
      this.activeTransformation = {
        kind: 'moving_platform',
        label: 'MOVING PLATFORM',
        warningTimer: 0,
        timeRemaining: 9999,
        rect: { x: this.map.width * 0.35, y: this.map.height * 0.52, w: 130, h: 16 },
        moveVx: 95,
        minX: 80,
        maxX: this.map.width - 80,
      };
    } else if (this.map.specialFeature === 'portals' && !this.portalPair) {
      this.portalPair = {
        a: { x: 95, y: this.map.height * 0.5 },
        b: { x: this.map.width - 95, y: this.map.height * 0.5 },
        radius: 22,
        timeRemaining: 9999,
        phase: 0,
      };
    }

    // 1. Update per-player portal cooldowns
    for (const [pid, cd] of this.portalCooldowns.entries()) {
      if (cd - dt <= 0) this.portalCooldowns.delete(pid);
      else this.portalCooldowns.set(pid, cd - dt);
    }

    // 2. Arena Portals
    if (this.portalPair) {
      this.portalPair.phase += dt * 4;
      this.portalPair.timeRemaining -= dt;
      for (const p of this.players) {
        if (!p.alive || this.portalCooldowns.has(p.id)) continue;
        const cx = p.x + p.width / 2;
        const cy = p.y + p.height / 2;
        const distA = Math.hypot(cx - this.portalPair.a.x, cy - this.portalPair.a.y);
        const distB = Math.hypot(cx - this.portalPair.b.x, cy - this.portalPair.b.y);
        let dest: { x: number; y: number } | null = null;
        let src: { x: number; y: number } | null = null;
        if (distA < this.portalPair.radius + 10) {
          src = this.portalPair.a;
          dest = this.portalPair.b;
        } else if (distB < this.portalPair.radius + 10) {
          src = this.portalPair.b;
          dest = this.portalPair.a;
        }
        if (src && dest) {
          p.x = dest.x - p.width / 2;
          p.y = dest.y - p.height / 2;
          p.vx *= 0.6;
          p.vy = Math.min(p.vy, 120);
          this.portalCooldowns.set(p.id, 1.0);
          soundEngine.playWormhole();
          this.spawnParticles(src.x, src.y, 10, '#38BDF8', 140, 'circle');
          this.spawnParticles(dest.x, dest.y, 12, '#A78BFA', 150, 'circle');
          this.impactRings.push(
            { x: src.x, y: src.y, radius: 6, maxRadius: 34, color: '#38BDF8', life: 0.25, maxLife: 0.25 },
            { x: dest.x, y: dest.y, radius: 6, maxRadius: 38, color: '#A78BFA', life: 0.28, maxLife: 0.28 }
          );
        }
      }
      if (this.portalPair.timeRemaining <= 0) {
        this.portalPair = null;
        this.portalTimer = 18 + Math.random() * 6;
      }
    } else {
      this.portalTimer -= dt;
      if (this.portalTimer <= 0) {
        const marginX = 110;
        const w = this.map.width;
        const h = this.map.height;
        const ax = marginX + Math.random() * (w * 0.35 - marginX);
        const bx = w * 0.65 + Math.random() * (w - marginX - w * 0.65);
        const ay = 130 + Math.random() * (h - 240);
        const by = 130 + Math.random() * (h - 240);
        this.portalPair = {
          a: { x: ax, y: ay },
          b: { x: bx, y: by },
          radius: 24,
          timeRemaining: 12,
          phase: 0,
        };
        this.pushNotification('PORTALS OPENED!', '#38BDF8');
      }
    }

    // 3. Random Arena Events
    if (this.activeEvent) {
      if (this.activeEvent.warningTimer > 0) {
        this.activeEvent.warningTimer = Math.max(0, this.activeEvent.warningTimer - dt);
      } else {
        this.activeEvent.timeRemaining -= dt;
        const ev = this.activeEvent;
        for (const p of this.players) {
          if (!p.alive) continue;
          if (ev.type === 'LOW_GRAVITY') {
            p.vy -= PHYSICS.GRAVITY * 0.45 * dt;
          } else if (ev.type === 'SPEED_BURST') {
            p.x += p.vx * 0.35 * dt;
            p.x = Math.max(24, Math.min(this.map.width - 24 - p.width, p.x));
          } else if (ev.type === 'SLIPPERY_ARENA') {
            if (p.onGround && Math.abs(p.vx) > 20) {
              p.x += p.vx * 0.18 * dt;
              p.x = Math.max(24, Math.min(this.map.width - 24 - p.width, p.x));
            }
          } else if (ev.type === 'BOUNCY_ARENA') {
            if (p.onGround && p.vy === 0) {
              p.vy = PHYSICS.JUMP_VELOCITY * 0.88;
              p.onGround = false;
              soundEngine.playJump();
            }
          } else if (ev.type === 'ENERGY_STORM') {
            const cx = p.x + p.width / 2;
            const cy = p.y + p.height / 2;
            for (const hz of ev.hazards) {
              if (Math.hypot(cx - hz.x, cy - hz.y) < hz.radius + 10) {
                p.vy = -340;
                p.vx += (cx >= hz.x ? 1 : -1) * 260;
                p.hurtFlashTimer = 0.15;
                p.health = Math.max(1, p.health - 12 * dt);
              }
            }
          }
        }
        if (this.activeEvent.timeRemaining <= 0) {
          this.activeEvent = null;
          this.eventTimer = 30;
          this.transformationTimer = Math.max(this.transformationTimer, 30);
        }
      }
    } else if (!this.activeTransformation) {
      const currentWindow = Math.floor(this.timeElapsed / 30);
      const windowOffset = this.timeElapsed % 30;
      if (currentWindow > this.lastEventWindow && windowOffset >= 5) {
        this.lastEventWindow = currentWindow;
        const events: { type: ArenaEventType; label: string; color: string; warn: number }[] = [
          { type: 'LOW_GRAVITY', label: 'LOW GRAVITY', color: '#A78BFA', warn: 1.0 },
          { type: 'SLIPPERY_ARENA', label: 'SLIPPERY ARENA', color: '#38BDF8', warn: 1.0 },
          { type: 'SPEED_BURST', label: 'SPEED BURST', color: '#F59E0B', warn: 1.0 },
        ];
        const pool = this.lastEventType
          ? events.filter((ev) => ev.type !== this.lastEventType)
          : events;
        const pick = pool[Math.floor(Math.random() * pool.length)];
        this.lastEventType = pick.type;
        const duration = 9 + Math.random() * 4;
        this.activeEvent = {
          type: pick.type,
          label: pick.label,
          color: pick.color,
          timeRemaining: duration,
          duration,
          warningTimer: pick.warn,
          hazards: [],
        };
        this.pushNotification(`EVENT: ${pick.label}!`, pick.color);
      }
    }

    // 4. Changing Arena Transformations (every 25-35s)
    if (this.activeTransformation) {
      const tr = this.activeTransformation;
      if (tr.warningTimer > 0) {
        tr.warningTimer = Math.max(0, tr.warningTimer - dt);
      } else {
        tr.timeRemaining -= dt;
        if (tr.kind === 'moving_platform' && tr.moveVx !== undefined && tr.minX !== undefined && tr.maxX !== undefined) {
          tr.rect.x += tr.moveVx * dt;
          if (tr.rect.x <= tr.minX) {
            tr.rect.x = tr.minX;
            tr.moveVx = Math.abs(tr.moveVx);
          } else if (tr.rect.x + tr.rect.w >= tr.maxX) {
            tr.rect.x = tr.maxX - tr.rect.w;
            tr.moveVx = -Math.abs(tr.moveVx);
          }
          // Let players stand on moving platform
          for (const p of this.players) {
            if (!p.alive || p.vy < 0) continue;
            const prevBottom = p.y + p.height - p.vy * dt;
            if (
              p.x + p.width > tr.rect.x &&
              p.x < tr.rect.x + tr.rect.w &&
              prevBottom <= tr.rect.y + 8 &&
              p.y + p.height >= tr.rect.y
            ) {
              p.y = tr.rect.y - p.height;
              p.vy = 0;
              p.onGround = true;
              p.x += tr.moveVx * dt;
            }
          }
        } else if (tr.kind === 'safe_zone') {
          for (const p of this.players) {
            if (!p.alive) continue;
            const cx = p.x + p.width / 2;
            const cy = p.y + p.height / 2;
            if (
              cx >= tr.rect.x &&
              cx <= tr.rect.x + tr.rect.w &&
              cy >= tr.rect.y &&
              cy <= tr.rect.y + tr.rect.h
            ) {
              p.health = Math.min(p.maxHealth, p.health + 8 * dt);
            }
          }
        } else if (tr.kind === 'slippery_floor') {
          for (const p of this.players) {
            if (!p.alive || !p.onGround) continue;
            const cx = p.x + p.width / 2;
            const footY = p.y + p.height;
            if (
              cx >= tr.rect.x &&
              cx <= tr.rect.x + tr.rect.w &&
              footY >= tr.rect.y - 6 &&
              footY <= tr.rect.y + 20
            ) {
              p.x += p.vx * 0.65 * dt;
              p.x = Math.max(24, Math.min(this.map.width - 24 - p.width, p.x));
            }
          }
        }
        if (tr.timeRemaining <= 0) {
          this.activeTransformation = null;
          this.transformationTimer = 30;
          this.eventTimer = Math.max(this.eventTimer, 30);
        }
      }
    } else if (!this.activeEvent) {
      this.transformationTimer -= dt;
      if (this.transformationTimer <= 0) {
        const kinds: ArenaTransformation['kind'][] = ['moving_platform', 'slippery_floor'];
        const kind = kinds[Math.floor(Math.random() * kinds.length)];
        const w = this.map.width;
        const h = this.map.height;
        if (kind === 'moving_platform') {
          this.activeTransformation = {
            kind,
            label: 'MOVING PLATFORM',
            warningTimer: 2.0,
            timeRemaining: 12,
            rect: { x: w * 0.35, y: h * 0.52, w: 130, h: 16 },
            moveVx: 95,
            minX: 80,
            maxX: w - 80,
          };
        } else {
          this.activeTransformation = {
            kind,
            label: 'ICY FLOOR ZONE',
            warningTimer: 2.0,
            timeRemaining: 10,
            rect: { x: w * 0.25, y: h - 24, w: w * 0.5, h: 16 },
          };
        }
        this.pushNotification(`ARENA SHIFT: ${this.activeTransformation.label}`, '#38BDF8');
      }
    }
  }

  private emitHudSnapshot(): void {
    const dur = this.settings.match.durationSeconds;
    const timeRemaining = dur > 0 ? Math.max(0, dur - this.timeElapsed) : null;

    this.onHudUpdate({
      timeElapsed: this.timeElapsed,
      timeRemaining,
      cratesActive: this.crates.length,
      matchEnded: this.matchEnded,
      activeEvent: this.activeEvent
        ? {
            type: this.activeEvent.type,
            label: this.activeEvent.label,
            color: this.activeEvent.color,
            timeRemaining: this.activeEvent.timeRemaining,
            warning:
              this.activeEvent.warningTimer > 0 ||
              this.activeEvent.duration - this.activeEvent.timeRemaining < 2.0,
          }
        : null,
      activeShift:
        this.activeTransformation && this.activeTransformation.warningTimer > 0
          ? {
              label: this.activeTransformation.label,
              warning: true,
            }
          : this.portalPair && this.portalPair.timeRemaining > 10 && this.portalPair.timeRemaining <= 12
          ? {
              label: 'PORTALS OPENED!',
              warning: true,
            }
          : null,
      activePortal:
        this.portalPair && this.portalPair.timeRemaining < 100
          ? { timeRemaining: this.portalPair.timeRemaining }
          : null,
      recentNotification: this.recentNotification
        ? {
            text: this.recentNotification.text,
            color: this.recentNotification.color,
            id: this.recentNotification.id,
          }
        : null,
      players: this.players.map((p) => {
        const equip = EQUIPMENT_LEVELS[p.equipmentLevel];
        const rechargeProgress =
          p.isRecharging && equip.rechargeDuration > 0
            ? Math.min(1, Math.max(0, 1 - p.rechargeTimer / equip.rechargeDuration))
            : 1;

        return {
          id: p.id,
          name: p.name,
          color: p.color,
          health: Math.ceil(p.health),
          maxHealth: p.maxHealth,
          lives: p.lives,
          maxLives: p.maxLives,
          alive: p.alive,
          respawnTimer: p.respawnTimer,
          equipmentLevel: p.equipmentLevel,
          equipmentName: equip.shortName,
          equipmentColor: equip.color,
          maxCharges: equip.maxCharges,
          charges: p.charges,
          isRecharging: p.isRecharging,
          rechargeProgress,
          decayTimer: p.decayTimer,
          decayTotal: this.settings.match.decayIntervalSeconds,
          decayWarning: p.decayWarningActive,
          score: p.score,
          kills: p.kills,
          deaths: p.deaths,
        };
      }),
    });
  }

  private render(): void {
    renderArenaFrame(this.ctx, this.canvas, {
      map: this.map,
      players: this.players,
      projectiles: this.projectiles,
      crates: this.crates,
      particles: this.particles,
      impactRings: this.impactRings,
      activeEvent: this.activeEvent,
      portalPair: this.portalPair,
      activeTransformation: this.activeTransformation,
      floatingTexts: this.floatingTexts,
      shakeMagnitude: this.shakeMagnitude,
      quality: this.settings.visual.graphicsQuality,
      timeElapsed: this.timeElapsed,
    });
  }
}
