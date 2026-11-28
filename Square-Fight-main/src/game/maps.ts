import { ArenaMap, MapId } from './types';

// All platforms are solid blocks with zero mini-gaps:
// Every opening between platforms or walls is either 0px (flush) or >= 90px (3x player width)
// so players can jump up cleanly through every gap without getting blocked.

const WALL_THICKNESS = 24;

function createBoundaryWalls(width: number, height: number) {
  return [
    { x: 0, y: height - WALL_THICKNESS, w: width, h: WALL_THICKNESS, kind: 'floor' as const },
    { x: 0, y: 0, w: width, h: WALL_THICKNESS, kind: 'wall' as const },
    { x: 0, y: 0, w: WALL_THICKNESS, h: height, kind: 'wall' as const },
    { x: width - WALL_THICKNESS, y: 0, w: WALL_THICKNESS, h: height, kind: 'wall' as const },
  ];
}

export const ARENA_MAPS: Record<MapId, ArenaMap> = {
  classic: {
    id: 'classic',
    name: 'Classic',
    specialFeature: 'wormhole',
    subtitle: 'Wormhole Core Arena',
    description:
      'Open arena with a center bottom-to-top wormhole gap that drops you onto the central deck.',
    width: 1120,
    height: 640,
    bgTop: '#0E1420',
    bgBottom: '#131B2B',
    gridColor: 'rgba(148, 163, 184, 0.055)',
    platformColor: '#253147',
    platformBorder: '#3B4D6E',
    oneWayColor: '#475E85',
    crateExclusionRadius: 72,
    wormhole: { xStart: 480, xEnd: 640 },
    platforms: [
      // Left & Right solid walls
      { x: 0, y: 0, w: WALL_THICKNESS, h: 640, kind: 'wall' },
      { x: 1120 - WALL_THICKNESS, y: 0, w: WALL_THICKNESS, h: 640, kind: 'wall' },
      // Split floor leaving middle wormhole gap (480..640)
      { x: 0, y: 640 - WALL_THICKNESS, w: 480, h: WALL_THICKNESS, kind: 'floor' },
      { x: 640, y: 640 - WALL_THICKNESS, w: 480, h: WALL_THICKNESS, kind: 'floor' },
      // Split ceiling leaving middle wormhole exit (480..640)
      { x: 0, y: 0, w: 480, h: WALL_THICKNESS, kind: 'wall' },
      { x: 640, y: 0, w: 480, h: WALL_THICKNESS, kind: 'wall' },

      // Tier 1: Flush low outer ledges (floor top 616 -> 524, step 92)
      { x: 24, y: 524, w: 156, h: 16, kind: 'platform' },
      { x: 940, y: 524, w: 156, h: 16, kind: 'platform' },
      // Tier 1B: Low inner stepping platforms flanking bottom wormhole (94px gap to outer ledges)
      { x: 274, y: 524, w: 156, h: 16, kind: 'platform' },
      { x: 690, y: 524, w: 156, h: 16, kind: 'platform' },
      // Tier 2: Mid side ledges (524 -> 430, step 94; 106px wall gap, 100px gap to catch platform)
      { x: 130, y: 430, w: 190, h: 16, kind: 'platform' },
      { x: 800, y: 430, w: 190, h: 16, kind: 'platform' },
      // Tier 3: Central catch platform below upper wormhole (430 -> 334, step 96)
      { x: 420, y: 334, w: 280, h: 18, kind: 'platform' },
      // Tier 4: High upper flank decks (334 -> 240, step 94; 96px wall gap, 110px gap to catch platform)
      { x: 120, y: 240, w: 190, h: 16, kind: 'platform' },
      { x: 810, y: 240, w: 190, h: 16, kind: 'platform' },
    ],
    spawns: [
      { x: 88, y: 476, facing: 1 },
      { x: 1002, y: 476, facing: -1 },
      { x: 205, y: 192, facing: 1 },
      { x: 885, y: 192, facing: -1 },
    ],
  },

  tower: {
    id: 'tower',
    name: 'Tower',
    specialFeature: 'moving_platform',
    subtitle: 'Full-Height Vertical Spire',
    description:
      'Seven alternating climbing tiers reaching all the way to the top of the spire with easy hops.',
    width: 820,
    height: 740,
    bgTop: '#0F1123',
    bgBottom: '#191D38',
    gridColor: 'rgba(129, 140, 248, 0.06)',
    platformColor: '#292F52',
    platformBorder: '#47528A',
    oneWayColor: '#5B69AD',
    crateExclusionRadius: 64,
    platforms: [
      ...createBoundaryWalls(820, 740),
      // Tier 1 flush to walls (floor top 716 -> 630, step 86)
      { x: 24, y: 630, w: 180, h: 16, kind: 'platform' },
      { x: 616, y: 630, w: 180, h: 16, kind: 'platform' },
      // Tier 2 center (56px easy hop from Tier 1)
      { x: 260, y: 544, w: 300, h: 16, kind: 'platform' },
      // Tier 3 flush to walls (56px easy hop from Tier 2)
      { x: 24, y: 458, w: 180, h: 16, kind: 'platform' },
      { x: 616, y: 458, w: 180, h: 16, kind: 'platform' },
      // Tier 5 flush to walls
      { x: 24, y: 286, w: 180, h: 16, kind: 'platform' },
      { x: 616, y: 286, w: 180, h: 16, kind: 'platform' },
      // Tier 6 upper center
      { x: 260, y: 200, w: 300, h: 16, kind: 'platform' },
      // Tier 7 apex top perches (reaching top of the tower room!)
      { x: 24, y: 120, w: 180, h: 16, kind: 'platform' },
      { x: 616, y: 120, w: 180, h: 16, kind: 'platform' },
    ],
    spawns: [
      { x: 80, y: 668, facing: 1 },
      { x: 710, y: 668, facing: -1 },
      { x: 90, y: 410, facing: 1 },
      { x: 700, y: 410, facing: -1 },
    ],
  },

  chaos: {
    id: 'chaos',
    name: 'Chaos',
    specialFeature: 'arena_switch',
    subtitle: 'Connected Asymmetric Tiers',
    description:
      'Multi-level asymmetric decks with easy 20-50px climbs all the way to the top rafters.',
    width: 1160,
    height: 640,
    bgTop: '#18101A',
    bgBottom: '#241626',
    gridColor: 'rgba(244, 63, 94, 0.06)',
    platformColor: '#42283F',
    platformBorder: '#6E4268',
    oneWayColor: '#875180',
    crateExclusionRadius: 68,
    platforms: [
      ...createBoundaryWalls(1160, 640),
      // Tier 1 low staggered decks (step 86)
      { x: 120, y: 530, w: 180, h: 16, kind: 'platform' },
      { x: 640, y: 530, w: 200, h: 16, kind: 'platform' },
      { x: 960, y: 530, w: 176, h: 16, kind: 'platform' },
      // Tier 2 mid decks (40-50px easy hops from Tier 1)
      { x: 340, y: 444, w: 250, h: 16, kind: 'platform' },
      { x: 850, y: 444, w: 170, h: 16, kind: 'platform' },
      // Tier 3 mid-upper decks (20-30px easy hops from Tier 2)
      { x: 120, y: 358, w: 190, h: 16, kind: 'platform' },
      { x: 610, y: 358, w: 210, h: 16, kind: 'platform' },
      // Tier 4 upper decks
      { x: 24, y: 272, w: 160, h: 16, kind: 'platform' },
      { x: 340, y: 272, w: 220, h: 16, kind: 'platform' },
      { x: 870, y: 272, w: 266, h: 16, kind: 'platform' },
      // Tier 5 apex decks
      { x: 210, y: 186, w: 160, h: 16, kind: 'platform' },
      { x: 620, y: 186, w: 200, h: 16, kind: 'platform' },
    ],
    spawns: [
      { x: 60, y: 568, facing: 1 },
      { x: 1054, y: 568, facing: -1 },
      { x: 170, y: 310, facing: 1 },
      { x: 980, y: 224, facing: -1 },
    ],
  },

  bridge: {
    id: 'bridge',
    name: 'Bridge',
    specialFeature: 'bounce_pad',
    subtitle: 'Multi-Tier Canyon Span',
    description:
      'Easy step-ups onto the main bridge with side balconies and a high central sky-deck.',
    width: 1260,
    height: 580,
    bgTop: '#09161D',
    bgBottom: '#10242E',
    gridColor: 'rgba(45, 212, 191, 0.055)',
    platformColor: '#1B3B48',
    platformBorder: '#2D6073',
    oneWayColor: '#3B7C94',
    crateExclusionRadius: 74,
    platforms: [
      ...createBoundaryWalls(1260, 580),
      // Tier 1 flush side approach steps (50px easy hop to bridge)
      { x: 24, y: 472, w: 236, h: 16, kind: 'platform' },
      { x: 1000, y: 472, w: 236, h: 16, kind: 'platform' },
      // Tier 2 main central bridge span
      { x: 310, y: 388, w: 640, h: 18, kind: 'platform' },
      // Tier 3 side balconies + twin upper bridge towers
      { x: 114, y: 304, w: 166, h: 16, kind: 'platform' },
      { x: 390, y: 304, w: 170, h: 16, kind: 'platform' },
      { x: 700, y: 304, w: 170, h: 16, kind: 'platform' },
      { x: 980, y: 304, w: 166, h: 16, kind: 'platform' },
      // Tier 4 top sky-deck + outer corner perches
      { x: 24, y: 220, w: 150, h: 16, kind: 'platform' },
      { x: 520, y: 220, w: 220, h: 16, kind: 'platform' },
      { x: 1086, y: 220, w: 150, h: 16, kind: 'platform' },
    ],
    spawns: [
      { x: 90, y: 424, facing: 1 },
      { x: 1140, y: 424, facing: -1 },
      { x: 350, y: 340, facing: 1 },
      { x: 880, y: 340, facing: -1 },
    ],
  },

  mini: {
    id: 'mini',
    name: 'Mini Arena',
    specialFeature: 'portals',
    subtitle: 'Compact Three-Tier Pit',
    description:
      'Tight steel arena with easy side-to-center jumps up to twin upper perches.',
    width: 740,
    height: 460,
    bgTop: '#17140E',
    bgBottom: '#241E13',
    gridColor: 'rgba(245, 158, 11, 0.065)',
    platformColor: '#3E3522',
    platformBorder: '#6E5D3B',
    oneWayColor: '#877248',
    crateExclusionRadius: 52,
    platforms: [
      ...createBoundaryWalls(740, 460),
      // Tier 1 flush side ledges (45px easy hop to center pedestal)
      { x: 24, y: 352, w: 186, h: 16, kind: 'platform' },
      { x: 530, y: 352, w: 186, h: 16, kind: 'platform' },
      // Tier 2 center pedestal
      { x: 255, y: 268, w: 230, h: 16, kind: 'platform' },
      // Tier 3 upper corner perches (35px easy hop from center pedestal)
      { x: 24, y: 184, w: 196, h: 16, kind: 'platform' },
      { x: 520, y: 184, w: 196, h: 16, kind: 'platform' },
    ],
    spawns: [
      { x: 74, y: 388, facing: 1 },
      { x: 636, y: 388, facing: -1 },
      { x: 84, y: 304, facing: 1 },
      { x: 626, y: 304, facing: -1 },
    ],
  },
};

export const MAP_LIST: ArenaMap[] = [
  ARENA_MAPS.classic,
  ARENA_MAPS.tower,
  ARENA_MAPS.chaos,
  ARENA_MAPS.bridge,
  ARENA_MAPS.mini,
];
