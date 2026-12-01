export type ScreenState =
  | 'MAIN_MENU'
  | 'PLAYER_SELECT'
  | 'PLAYING'
  | 'END_SCREEN'
  | 'SETTINGS'
  | 'HOW_TO_PLAY';

export type GameModeId = 'CLASSIC' | 'LAST_PLAYER_STANDING';

export type MapId = 'classic' | 'tower' | 'chaos' | 'bridge' | 'mini';

export type EquipmentLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type ProjectileShape = 'circle' | 'diamond' | 'triangle' | 'orb' | 'star';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type PlayerAnimState =
  | 'idle'
  | 'run'
  | 'jump'
  | 'fall'
  | 'shoot'
  | 'hurt'
  | 'eliminated';

export interface KeyBindings {
  left: string;
  right: string;
  jump: string;
  down: string;
  shoot: string;
}

export interface PlayerColorOption {
  id: string;
  name: string;
  hex: string;
  lightHex: string;
  darkHex: string;
}

export interface PlayerSetup {
  id: number; // 1..4
  name: string;
  colorId: string;
  bindings: KeyBindings;
}

export interface MatchSettings {
  mode: GameModeId;
  mapId: MapId | 'random';
  playerCount: number; // 2..4
  gameModeType?: 'local' | 'solo';
  cpuDifficulty?: 'easy' | 'medium' | 'hard';
  cpuCount?: number; // 1..3 extra computers
  durationSeconds: number; // default 90
  scoreLimit: number;
  startingHealth: number;
  livesPerPlayer: number;
  respawnEnabled: boolean;
  respawnDelaySeconds: number;
  crateSpawnInterval: number; // seconds
  maxCratesOnMap: number;
  decayIntervalSeconds: number; // seconds before inactivity downgrade
  decayWarningSeconds: number; // seconds before decay to warn
}

export interface AudioSettings {
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  muted: boolean;
}

export interface VisualSettings {
  graphicsQuality: GraphicsQuality;
  screenShake: boolean;
  particleEffects: boolean;
  showControlHints: boolean;
}

export interface AppSettings {
  audio: AudioSettings;
  visual: VisualSettings;
  playerSetups: PlayerSetup[];
  match: MatchSettings;
}

export interface EquipmentDef {
  level: EquipmentLevel;
  id: string;
  name: string;
  shortName: string;
  behaviorLabel: string;
  description: string;
  damage: number;
  cooldown: number;
  burstCount: number;
  burstInterval: number;
  pelletCount: number;
  spreadAngle: number;
  maxCharges: number; // 0 = unlimited
  rechargeDuration: number; // seconds when charges exhausted
  projectileSpeed: number;
  projectileRadius: number;
  projectileLifetime: number;
  projectileShape: ProjectileShape;
  knockback: number;
  recoil: number;
  color: string;
  glowColor: string;
  impactRing: boolean;
}

export interface PlatformRect {
  x: number;
  y: number;
  w: number;
  h: number;
  oneWay?: boolean;
  kind: 'wall' | 'floor' | 'platform' | 'obstacle';
}

export interface SpawnPoint {
  x: number;
  y: number;
  facing: 1 | -1;
}

export interface ArenaMap {
  id: MapId;
  name: string;
  subtitle: string;
  description: string;
  width: number;
  height: number;
  bgTop: string;
  bgBottom: string;
  gridColor: string;
  platformColor: string;
  platformBorder: string;
  oneWayColor: string;
  platforms: PlatformRect[];
  spawns: SpawnPoint[];
  crateExclusionRadius: number;
  wormhole?: {
    xStart: number;
    xEnd: number;
  };
  specialFeature?: 'wormhole' | 'moving_platform' | 'arena_switch' | 'bounce_pad' | 'portals';
}

export interface PlayerEntity {
  id: number;
  name: string;
  color: string;
  lightHex: string;
  darkHex: string;
  isCpu?: boolean;
  cpuDifficulty?: 'easy' | 'medium' | 'hard';
  x: number;
  y: number;
  width: number;
  height: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  onGround: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  dropThroughTimer: number;

  health: number;
  maxHealth: number;
  lives: number;
  maxLives: number;
  alive: boolean;
  respawnTimer: number;
  spawnProtectionTimer: number;

  // Equipment Progression & Firing State
  equipmentLevel: EquipmentLevel;
  decayTimer: number; // counts down to 0 when level > 1
  decayWarningActive: boolean;
  charges: number; // remaining charges if equipment has maxCharges > 0
  isRecharging: boolean;
  rechargeTimer: number; // counts down to 0
  fireCooldown: number;
  burstRemaining: number;
  burstTimer: number;

  muzzleFlashTimer: number;
  hurtFlashTimer: number;
  equipAnimPhase: number;
  squashX: number;
  squashY: number;
  runCycle: number;
  animState: PlayerAnimState;

  score: number;
  kills: number;
  deaths: number;
  cratesCollected: number;
  lastHitByPlayerId: number | null;
  lastHitTimer: number;
}

export interface Projectile {
  id: number;
  ownerId: number;
  level: EquipmentLevel;
  shape: ProjectileShape;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  radius: number;
  damage: number;
  knockback: number;
  lifetime: number;
  maxLifetime: number;
  color: string;
  glowColor: string;
  impactRing: boolean;
}

export interface CrateEntity {
  id: number;
  x: number;
  y: number;
  size: number;
  spawnAnim: number;
  bobPhase: number;
  lifetime: number;
  maxLifetime: number;
  collected: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  shape: 'square' | 'circle' | 'triangle' | 'diamond';
  rotation: number;
  rotSpeed: number;
}

export interface ImpactRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  subtext?: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface HudPlayerSnapshot {
  id: number;
  name: string;
  color: string;
  health: number;
  maxHealth: number;
  lives: number;
  maxLives: number;
  alive: boolean;
  respawnTimer: number;
  equipmentLevel: EquipmentLevel;
  equipmentName: string;
  equipmentColor: string;
  maxCharges: number;
  charges: number;
  isRecharging: boolean;
  rechargeProgress: number; // 0..1
  decayTimer: number;
  decayTotal: number;
  decayWarning: boolean;
  score: number;
  kills: number;
  deaths: number;
}

export type ArenaEventType =
  | 'LOW_GRAVITY'
  | 'SLIPPERY_ARENA'
  | 'BOUNCY_ARENA'
  | 'ENERGY_STORM'
  | 'SPEED_BURST';

export interface ArenaEventState {
  type: ArenaEventType;
  label: string;
  color: string;
  timeRemaining: number;
  duration: number;
  warningTimer: number; // > 0 before dangerous effects activate
  hazards: { x: number; y: number; radius: number }[];
}

export interface ArenaPortalPair {
  a: { x: number; y: number };
  b: { x: number; y: number };
  radius: number;
  timeRemaining: number;
  phase: number;
}

export interface ArenaTransformation {
  kind: 'vanish_floor' | 'moving_platform' | 'slippery_floor' | 'safe_zone';
  label: string;
  warningTimer: number; // > 0 during warning before active
  timeRemaining: number;
  rect: { x: number; y: number; w: number; h: number };
  hiddenPlatformIndex?: number;
  moveVx?: number;
  minX?: number;
  maxX?: number;
}

export interface HudSnapshot {
  timeElapsed: number;
  timeRemaining: number | null;
  players: HudPlayerSnapshot[];
  cratesActive: number;
  recentNotification: { text: string; color: string; id: number } | null;
  activeEvent: {
    type: ArenaEventType;
    label: string;
    color: string;
    timeRemaining: number;
    warning: boolean;
  } | null;
  activeShift: {
    label: string;
    warning: boolean;
  } | null;
  activePortal: {
    timeRemaining: number;
  } | null;
  matchEnded: boolean;
}

export interface MatchResult {
  mode: GameModeId;
  mapId: MapId;
  durationSeconds: number;
  winnerType: 'player' | 'draw';
  winnerPlayerId: number | null;
  winnerLabel: string;
  winnerColor: string;
  standings: {
    rank: number;
    id: number;
    name: string;
    color: string;
    score: number;
    kills: number;
    deaths: number;
    cratesCollected: number;
    peakLevel: EquipmentLevel;
  }[];
}
