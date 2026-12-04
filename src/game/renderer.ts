import { EQUIPMENT_LEVELS } from './constants';
import {
  ArenaEventState,
  ArenaMap,
  ArenaPortalPair,
  ArenaTransformation,
  CrateEntity,
  EquipmentLevel,
  FloatingText,
  GraphicsQuality,
  ImpactRing,
  Particle,
  PlayerEntity,
  Projectile,
} from './types';

export interface RenderFrameState {
  map: ArenaMap;
  players: PlayerEntity[];
  projectiles: Projectile[];
  crates: CrateEntity[];
  particles: Particle[];
  impactRings: ImpactRing[];
  floatingTexts: FloatingText[];
  shakeMagnitude: number;
  quality: GraphicsQuality;
  timeElapsed: number;
  activeEvent?: ArenaEventState | null;
  portalPair?: ArenaPortalPair | null;
  activeTransformation?: ArenaTransformation | null;
}

export function renderArenaFrame(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  state: RenderFrameState
): void {
  const { map, quality } = state;
  const cw = canvas.width;
  const ch = canvas.height;

  ctx.save();
  ctx.fillStyle = '#080B11';
  ctx.fillRect(0, 0, cw, ch);

  const scale = Math.min(cw / map.width, ch / map.height);
  const offsetX = (cw - map.width * scale) / 2;
  const offsetY = (ch - map.height * scale) / 2;

  const shakeX = state.shakeMagnitude > 0 ? (Math.random() - 0.5) * state.shakeMagnitude * 2 : 0;
  const shakeY = state.shakeMagnitude > 0 ? (Math.random() - 0.5) * state.shakeMagnitude * 2 : 0;

  ctx.translate(offsetX + shakeX * scale, offsetY + shakeY * scale);
  ctx.scale(scale, scale);

  ctx.beginPath();
  ctx.rect(0, 0, map.width, map.height);
  ctx.clip();

  // 1. Background
  const bgGrad = ctx.createLinearGradient(0, 0, 0, map.height);
  bgGrad.addColorStop(0, map.bgTop);
  bgGrad.addColorStop(1, map.bgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, map.width, map.height);

  // Subtle architectural grid
  ctx.strokeStyle = map.gridColor;
  ctx.lineWidth = 1;
  const gridStep = 40;
  ctx.beginPath();
  for (let gx = gridStep; gx < map.width; gx += gridStep) {
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, map.height);
  }
  for (let gy = gridStep; gy < map.height; gy += gridStep) {
    ctx.moveTo(0, gy);
    ctx.lineTo(map.width, gy);
  }
  ctx.stroke();

  // Map-specific background motifs
  ctx.save();
  if (map.id === 'tower') {
    ctx.fillStyle = 'rgba(129, 140, 248, 0.04)';
    ctx.fillRect(map.width / 2 - 90, 24, 180, map.height - 48);
  } else if (map.id === 'bridge') {
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.08)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(330, 382);
    ctx.lineTo(map.width / 2, 24);
    ctx.lineTo(930, 382);
    ctx.stroke();
  } else if (map.id === 'chaos') {
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.05)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    for (let sx = -map.height; sx < map.width; sx += 120) {
      ctx.moveTo(sx, map.height);
      ctx.lineTo(sx + map.height * 0.6, 0);
    }
    ctx.stroke();
  } else if (map.id === 'mini') {
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.09)';
    ctx.lineWidth = 4;
    ctx.strokeRect(48, 48, map.width - 96, map.height - 96);
  } else {
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.05)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(map.width / 2, map.height / 2, 120, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Spawn pad markers
  for (const sp of map.spawns) {
    ctx.fillStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.fillRect(sp.x - 4, sp.y + 30, 38, 4);
  }

  // 2. Solid Blocks & Platforms
  for (const plat of map.platforms) {
    ctx.fillStyle = map.platformColor;
    ctx.fillRect(plat.x, plat.y, plat.w, plat.h);
    ctx.strokeStyle = map.platformBorder;
    ctx.lineWidth = 2;
    ctx.strokeRect(plat.x + 1, plat.y + 1, plat.w - 2, plat.h - 2);
    if (plat.kind === 'platform' || plat.kind === 'obstacle') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(plat.x + 2, plat.y + 2, plat.w - 4, 3);
    }
  }

  if (map.wormhole) {
    drawWormholePortals(ctx, map, state.timeElapsed, quality);
  }

  // 3. Equipment Upgrade Crates
  for (const crate of state.crates) {
    drawUpgradeCrate(ctx, crate, state.timeElapsed, quality);
  }

  // 4. Impact Rings
  for (const ring of state.impactRings) {
    const ratio = Math.max(0, ring.life / ring.maxLife);
    ctx.save();
    ctx.globalAlpha = ratio * 0.85;
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = 2.5 * ratio + 1;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 5. Projectiles (5 distinct geometric shapes)
  for (const proj of state.projectiles) {
    drawProjectile(ctx, proj, quality);
  }

  // 6. Players + Distinct Equipment Silhouettes
  for (const player of state.players) {
    if (player.alive) {
      drawPlayer(ctx, player, state.timeElapsed, quality);
    }
  }

  // 7. Particles (shaped debris)
  for (const pt of state.particles) {
    ctx.save();
    ctx.globalAlpha = pt.alpha;
    ctx.fillStyle = pt.color;
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.rotation);
    if (pt.shape === 'square') {
      ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size);
    } else if (pt.shape === 'diamond') {
      ctx.beginPath();
      ctx.moveTo(0, -pt.size * 0.75);
      ctx.lineTo(pt.size * 0.65, 0);
      ctx.lineTo(0, pt.size * 0.75);
      ctx.lineTo(-pt.size * 0.65, 0);
      ctx.closePath();
      ctx.fill();
    } else if (pt.shape === 'triangle') {
      ctx.beginPath();
      ctx.moveTo(0, -pt.size * 0.7);
      ctx.lineTo(pt.size * 0.65, pt.size * 0.55);
      ctx.lineTo(-pt.size * 0.65, pt.size * 0.55);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, pt.size / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 8. Floating Texts
  for (const ft of state.floatingTexts) {
    const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.5);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.font = '700 12.5px "Outfit", sans-serif';
    ctx.fillStyle = '#090D16';
    ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    if (ft.subtext) {
      ctx.font = '600 9.5px "JetBrains Mono", monospace';
      ctx.fillStyle = '#E2E8F0';
      ctx.fillText(ft.subtext, ft.x, ft.y + 12);
    }
    ctx.restore();
  }

  // Map-specific interactive feature
  if (map.specialFeature === 'bounce_pad') {
    const padX = map.width / 2 - 40;
    const padY = map.height - 34;
    ctx.save();
    ctx.fillStyle = '#10B981';
    ctx.fillRect(padX, padY, 80, 10);
    ctx.strokeStyle = '#A7F3D0';
    ctx.lineWidth = 2;
    ctx.strokeRect(padX, padY, 80, 10);
    ctx.restore();
  } else if (map.specialFeature === 'arena_switch') {
    const swX = map.width / 2 - 22;
    const swY = map.height - 34;
    ctx.save();
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(swX, swY, 44, 8);
    ctx.strokeStyle = '#FDE68A';
    ctx.lineWidth = 2;
    ctx.strokeRect(swX, swY, 44, 8);
    ctx.restore();
  }

  // Dynamic Arena: Transformations, Portals, and Events
  if (state.activeTransformation) {
    const tr = state.activeTransformation;
    const { x, y, w, h } = tr.rect;
    ctx.save();
    if (tr.warningTimer > 0) {
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = '#38BDF8';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`⚠ ${tr.label}`, x + w / 2, y - 6);
    } else if (tr.kind === 'moving_platform') {
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
    } else if (tr.kind === 'safe_zone') {
      ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 2;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = '#10B981';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('HEAL ZONE', x + w / 2, y + 16);
    } else if (tr.kind === 'slippery_floor') {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.strokeStyle = '#BAE6FD';
      ctx.lineWidth = 2;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = '#BAE6FD';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('ICY FLOOR', x + w / 2, y - 6);
    }
    ctx.restore();
  }

  if (state.portalPair) {
    const pp = state.portalPair;
    ctx.save();
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(pp.a.x, pp.a.y);
    ctx.lineTo(pp.b.x, pp.b.y);
    ctx.stroke();
    ctx.setLineDash([]);

    for (const [pt, color] of [
      [pp.a, '#38BDF8'],
      [pp.b, '#A78BFA'],
    ] as const) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pp.radius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = color;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pp.radius * 0.58, pp.phase, pp.phase + Math.PI * 1.4);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#F8FAFC';
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PORTAL', pt.x, pt.y - pp.radius - 6);
    }
    ctx.restore();
  }

  if (state.activeEvent) {
    const ev = state.activeEvent;
    ctx.save();
    ctx.strokeStyle = ev.color;
    ctx.globalAlpha = ev.warningTimer > 0 ? 0.35 : 0.55;
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, map.width - 4, map.height - 4);

    if (ev.type === 'ENERGY_STORM') {
      for (const hz of ev.hazards) {
        ctx.beginPath();
        ctx.arc(hz.x, hz.y, hz.radius, 0, Math.PI * 2);
        ctx.fillStyle = ev.warningTimer > 0 ? 'rgba(244, 63, 94, 0.12)' : 'rgba(244, 63, 94, 0.28)';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#F43F5E';
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  ctx.restore();
}

function drawWormholePortals(
  ctx: CanvasRenderingContext2D,
  map: ArenaMap,
  time: number,
  quality: GraphicsQuality
): void {
  const wh = map.wormhole;
  if (!wh) return;

  const w = wh.xEnd - wh.xStart;
  const cx = wh.xStart + w / 2;
  const pulse = 0.5 + 0.5 * Math.sin(time * 4.5);

  ctx.save();

  // Subtle vertical exit beam shimmer from top portal toward central catch deck
  const topBeam = ctx.createLinearGradient(0, 0, 0, 125);
  topBeam.addColorStop(0, `rgba(167, 139, 250, ${0.24 + pulse * 0.08})`);
  topBeam.addColorStop(0.35, `rgba(56, 189, 248, ${0.09 + pulse * 0.04})`);
  topBeam.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = topBeam;
  ctx.fillRect(wh.xStart, 0, w, 125);

  // Subtle vertical pull glow above bottom wormhole gap
  const bottomBeam = ctx.createLinearGradient(0, map.height - 96, 0, map.height);
  bottomBeam.addColorStop(0, 'rgba(56, 189, 248, 0)');
  bottomBeam.addColorStop(0.65, `rgba(56, 189, 248, ${0.1 + pulse * 0.05})`);
  bottomBeam.addColorStop(1, `rgba(167, 139, 250, ${0.28 + pulse * 0.09})`);
  ctx.fillStyle = bottomBeam;
  ctx.fillRect(wh.xStart, map.height - 96, w, 96);

  // Portal threshold energy bars (top ceiling exit & bottom floor entry)
  if (quality !== 'low') {
    ctx.shadowColor = '#38BDF8';
    ctx.shadowBlur = 12 + pulse * 4;
  }

  // Top aperture energy ribbon
  ctx.fillStyle = `rgba(167, 139, 250, ${0.42 + pulse * 0.16})`;
  ctx.fillRect(wh.xStart, 4, w, 6);
  ctx.fillStyle = '#E0F2FE';
  ctx.fillRect(wh.xStart + 2, 5, w - 4, 2);

  // Bottom aperture energy ribbon
  ctx.fillStyle = `rgba(56, 189, 248, ${0.42 + pulse * 0.16})`;
  ctx.fillRect(wh.xStart, map.height - 10, w, 6);
  ctx.fillStyle = '#E0F2FE';
  ctx.fillRect(wh.xStart + 2, map.height - 8, w - 4, 2);

  // Side emitter caps on floor & ceiling edges
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(wh.xStart - 3, map.height - 24, 5, 24);
  ctx.fillRect(wh.xEnd - 2, map.height - 24, 5, 24);
  ctx.fillStyle = '#A78BFA';
  ctx.fillRect(wh.xStart - 3, 0, 5, 24);
  ctx.fillRect(wh.xEnd - 2, 0, 5, 24);

  // Animated downward directional chevrons at both portals
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < 2; i++) {
    const phase = (time * 1.6 + i * 0.5) % 1;
    const alpha = Math.sin(phase * Math.PI) * 0.75;

    // Bottom entry chevrons (pulling downward)
    const by = map.height - 34 + phase * 20;
    ctx.strokeStyle = `rgba(125, 211, 252, ${alpha})`;
    ctx.beginPath();
    ctx.moveTo(cx - 12, by - 4);
    ctx.lineTo(cx, by + 3);
    ctx.lineTo(cx + 12, by - 4);
    ctx.stroke();

    // Top exit chevrons (emerging downward toward catch platform)
    const ty = 14 + phase * 22;
    ctx.strokeStyle = `rgba(196, 181, 253, ${alpha})`;
    ctx.beginPath();
    ctx.moveTo(cx - 12, ty - 4);
    ctx.lineTo(cx, ty + 3);
    ctx.lineTo(cx + 12, ty - 4);
    ctx.stroke();
  }

  ctx.restore();
}

function drawUpgradeCrate(
  ctx: CanvasRenderingContext2D,
  crate: CrateEntity,
  time: number,
  quality: GraphicsQuality
): void {
  const bob = Math.sin(crate.bobPhase) * 3.5;
  const s = crate.size * crate.spawnAnim;
  const cx = crate.x + crate.size / 2;
  const cy = crate.y + crate.size / 2 + bob;

  if (crate.lifetime < 3.5 && Math.floor(time * 8) % 2 === 0) {
    return;
  }

  const pulse = 0.5 + 0.5 * Math.sin(time * 5);

  ctx.save();
  ctx.translate(cx, cy);

  if (quality !== 'low') {
    ctx.shadowColor = '#FACC15';
    ctx.shadowBlur = 14 + pulse * 6;
  }

  // Outer glowing aura
  ctx.fillStyle = `rgba(250, 204, 21, ${0.14 + pulse * 0.1})`;
  ctx.fillRect(-s / 2 - 5, -s / 2 - 5, s + 10, s + 10);

  // Crate shell
  ctx.fillStyle = '#141B29';
  ctx.fillRect(-s / 2, -s / 2, s, s);

  ctx.strokeStyle = '#FACC15';
  ctx.lineWidth = 2.2;
  ctx.strokeRect(-s / 2, -s / 2, s, s);

  // Corner beacons
  ctx.fillStyle = '#38BDF8';
  const r = 3;
  ctx.fillRect(-s / 2 + 2, -s / 2 + 2, r, r);
  ctx.fillRect(s / 2 - 2 - r, -s / 2 + 2, r, r);
  ctx.fillRect(-s / 2 + 2, s / 2 - 2 - r, r, r);
  ctx.fillRect(s / 2 - 2 - r, s / 2 - 2 - r, r, r);

  // Upward progression chevron inside crate
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-6, 4);
  ctx.lineTo(0, -3);
  ctx.lineTo(6, 4);
  ctx.moveTo(-4.5, 8);
  ctx.lineTo(0, 3);
  ctx.lineTo(4.5, 8);
  ctx.stroke();

  ctx.restore();
}

function drawProjectile(
  ctx: CanvasRenderingContext2D,
  proj: Projectile,
  quality: GraphicsQuality
): void {
  ctx.save();
  if (quality === 'high') {
    ctx.shadowColor = proj.color;
    ctx.shadowBlur = 11;
  }

  // Tail
  ctx.strokeStyle = proj.glowColor;
  ctx.lineWidth = proj.radius * 1.15;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(proj.x - proj.vx * 0.024, proj.y - proj.vy * 0.024);
  ctx.lineTo(proj.x, proj.y);
  ctx.stroke();

  ctx.translate(proj.x, proj.y);
  ctx.rotate(proj.angle);

  const r = proj.radius;
  ctx.fillStyle = proj.color;

  switch (proj.shape) {
    case 'circle': {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'diamond': {
      ctx.beginPath();
      ctx.moveTo(r * 1.65, 0);
      ctx.lineTo(0, r * 0.85);
      ctx.lineTo(-r * 1.3, 0);
      ctx.lineTo(0, -r * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFF7ED';
      ctx.fillRect(-r * 0.35, -r * 0.25, r * 0.9, r * 0.5);
      break;
    }
    case 'triangle': {
      ctx.beginPath();
      ctx.moveTo(r * 1.35, 0);
      ctx.lineTo(-r * 0.95, r * 1.05);
      ctx.lineTo(-r * 0.95, -r * 1.05);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ECFDF5';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      break;
    }
    case 'orb': {
      // Orbiting vortex ring + glowing core
      ctx.strokeStyle = '#F5D0FE';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.25, r * 0.72, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = proj.color;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.35, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'star': {
      // 4-point celestial star lance
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? r * 1.55 : r * 0.52;
        const a = (i * Math.PI) / 4;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }

  ctx.restore();
}

function drawPlayer(
  ctx: CanvasRenderingContext2D,
  p: PlayerEntity,
  time: number,
  quality: GraphicsQuality
): void {
  const cx = p.x + p.width / 2;
  const bottomY = p.y + p.height;
  const equip = EQUIPMENT_LEVELS[p.equipmentLevel];

  const isProtected = p.spawnProtectionTimer > 0;
  const alpha = isProtected && Math.floor(time * 16) % 2 === 0 ? 0.55 : 1;

  ctx.save();
  ctx.globalAlpha = alpha;

  // Decay Warning Aura around player when < warning threshold
  if (p.decayWarningActive && Math.floor(time * 8) % 2 === 0) {
    ctx.save();
    ctx.strokeStyle = '#F87171';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(p.x - 5, p.y - 5, p.width + 10, p.height + 10);
    ctx.restore();
  }

  // Transform around feet for squash & stretch
  ctx.save();
  ctx.translate(cx, bottomY);
  const runTilt = p.animState === 'run' ? Math.sin(p.runCycle) * 0.06 : 0;
  ctx.rotate(runTilt);
  ctx.scale(p.squashX, p.squashY);

  const w = p.width;
  const h = p.height;

  if (quality === 'high') {
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 7;
  }

  // Feet
  const legSwing = p.animState === 'run' ? Math.sin(p.runCycle) * 4 : 0;
  ctx.fillStyle = p.darkHex;
  ctx.fillRect(-w * 0.34 + legSwing, -4, w * 0.24, 5);
  ctx.fillRect(w * 0.1 - legSwing, -4, w * 0.24, 5);

  // Main square body
  const bodyColor = p.hurtFlashTimer > 0 ? '#FFFFFF' : p.color;
  ctx.fillStyle = bodyColor;
  ctx.fillRect(-w / 2, -h, w, h - 2);

  ctx.shadowBlur = 0;
  ctx.strokeStyle = p.lightHex;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-w / 2 + 1, -h + 1, w - 2, h - 4);

  // Visor eyes
  const eyeOffsetX = p.facing * (w * 0.14);
  const eyeY = -h * 0.62;
  ctx.fillStyle = '#0B0F17';
  ctx.fillRect(-w * 0.22 + eyeOffsetX, eyeY - 3, w * 0.44, 7);

  ctx.fillStyle = '#F8FAFC';
  const eyeSize = Math.max(2.5, w * 0.1);
  ctx.fillRect(eyeOffsetX - eyeSize * 1.1, eyeY - 1.5, eyeSize, eyeSize);
  ctx.fillRect(eyeOffsetX + eyeSize * 0.4, eyeY - 1.5, eyeSize, eyeSize);

  // Draw Differentiated Equipment Silhouette (Levels 1-5)
  drawEquipmentSilhouette(ctx, p.equipmentLevel, p.facing, w, h, p.equipAnimPhase, p.muzzleFlashTimer > 0, equip.color);

  ctx.restore();

  // Overhead HUD: Level Tag + Health + Recharge / Decay Warning
  const barW = 36;
  const barH = 4;
  const topY = p.y - 12;

  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = p.color;
  ctx.fillText(`${p.name}`, cx - 9, topY - 5);

  ctx.fillStyle = equip.color;
  ctx.fillText(`L${p.equipmentLevel}`, cx + 12, topY - 5);

  // Health bar
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.fillRect(cx - barW / 2 - 1, topY - 1, barW + 2, barH + 2);
  const hpRatio = Math.max(0, Math.min(1, p.health / p.maxHealth));
  ctx.fillStyle = hpRatio > 0.45 ? '#22C55E' : hpRatio > 0.22 ? '#F59E0B' : '#EF4444';
  ctx.fillRect(cx - barW / 2, topY, barW * hpRatio, barH);

  // Recharge bar right below HP bar when recharging
  if (p.isRecharging && equip.rechargeDuration > 0) {
    const recRatio = Math.min(1, Math.max(0, 1 - p.rechargeTimer / equip.rechargeDuration));
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.fillRect(cx - barW / 2, topY + 5, barW, 3);
    ctx.fillStyle = equip.color;
    ctx.fillRect(cx - barW / 2, topY + 5, barW * recRatio, 3);
  }

  // Hearts above player in Last One Standing mode
  if (p.maxLives > 0) {
    const spacing = 12;
    const startX = cx - ((p.maxLives - 1) * spacing) / 2;
    const heartY = topY - 17;
    for (let i = 0; i < p.maxLives; i++) {
      drawCanvasHeart(ctx, startX + i * spacing, heartY, 4.5, i < p.lives);
    }
  }

  // Decay warning pill above name (shifted above hearts if present)
  if (p.decayWarningActive) {
    ctx.font = '700 9px "JetBrains Mono", monospace';
    ctx.fillStyle = '#F87171';
    ctx.fillText(`DECAY ${p.decayTimer.toFixed(1)}s`, cx, p.maxLives > 0 ? topY - 27 : topY - 17);
  }

  ctx.restore();
}

function drawCanvasHeart(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  intact: boolean
): void {
  ctx.save();
  ctx.translate(x, y);
  if (intact) {
    ctx.fillStyle = '#F43F5E';
    ctx.beginPath();
    ctx.moveTo(0, s * 0.85);
    ctx.bezierCurveTo(-s * 1.4, -s * 0.1, -s * 0.95, -s * 1.1, 0, -s * 0.35);
    ctx.bezierCurveTo(s * 0.95, -s * 1.1, s * 1.4, -s * 0.1, 0, s * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#FECDD3';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  } else {
    // Broken split heart halves
    ctx.fillStyle = 'rgba(136, 19, 55, 0.5)';
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 0.9;
    // Left half
    ctx.save();
    ctx.translate(-0.9, 0);
    ctx.rotate(-0.15);
    ctx.beginPath();
    ctx.moveTo(0, s * 0.8);
    ctx.bezierCurveTo(-s * 1.35, -s * 0.1, -s * 0.9, -s * 1.05, 0, -s * 0.35);
    ctx.lineTo(-s * 0.2, 0);
    ctx.lineTo(s * 0.15, s * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    // Right half
    ctx.save();
    ctx.translate(0.9, 0);
    ctx.rotate(0.15);
    ctx.beginPath();
    ctx.moveTo(0, s * 0.8);
    ctx.lineTo(s * 0.15, s * 0.35);
    ctx.lineTo(-s * 0.2, 0);
    ctx.lineTo(0, -s * 0.35);
    ctx.bezierCurveTo(s * 0.9, -s * 1.05, s * 1.35, -s * 0.1, 0, s * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawEquipmentSilhouette(
  ctx: CanvasRenderingContext2D,
  level: EquipmentLevel,
  facing: 1 | -1,
  w: number,
  h: number,
  animPhase: number,
  flashing: boolean,
  color: string
): void {
  ctx.save();
  ctx.scale(facing, 1); // Mirror cleanly along facing direction
  const baseX = w / 2 - 2;
  const baseY = -h * 0.48;
  const bob = Math.sin(animPhase) * 1.5;

  switch (level) {
    case 1: {
      // LEVEL 1: Simple compact rectangular emitter stub
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(baseX, baseY - 2.5, 10, 5);
      ctx.fillStyle = color;
      ctx.fillRect(baseX + 7, baseY - 2.5, 4, 5);
      if (flashing) {
        ctx.fillStyle = '#E0F2FE';
        ctx.beginPath();
        ctx.arc(baseX + 13, baseY, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 2: {
      // LEVEL 2: Forked twin-prong repeater with oscillating core
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(baseX - 1, baseY - 5, 6, 10);
      // Upper & lower prongs
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(baseX + 5, baseY - 5.5, 9, 3);
      ctx.fillRect(baseX + 5, baseY + 2.5, 9, 3);
      // Animated amber bridge
      ctx.fillStyle = color;
      ctx.fillRect(baseX + 6, baseY - 1.5 + bob * 0.5, 6, 3);
      if (flashing) {
        ctx.fillStyle = '#FEF3C7';
        ctx.beginPath();
        ctx.arc(baseX + 16, baseY, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 3: {
      // LEVEL 3: Wide triangular prism housing with rotating crystal fin
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(baseX - 2, baseY - 7);
      ctx.lineTo(baseX + 15, baseY - 4);
      ctx.lineTo(baseX + 15, baseY + 4);
      ctx.lineTo(baseX - 2, baseY + 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Animated dorsal crystal fin
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(baseX + 2, baseY - 7);
      ctx.lineTo(baseX + 8, baseY - 13 - bob);
      ctx.lineTo(baseX + 12, baseY - 5);
      ctx.closePath();
      ctx.fill();

      if (flashing) {
        ctx.fillStyle = '#A7F3D0';
        ctx.beginPath();
        ctx.arc(baseX + 18, baseY, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 4: {
      // LEVEL 4: Heavy stepped dual-coil rail with pulsing magnetic ring
      ctx.fillStyle = '#334155';
      ctx.fillRect(baseX - 4, baseY - 7, 14, 14);
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(baseX + 10, baseY - 4, 8, 8);

      // Dual glowing violet coil bands
      ctx.fillStyle = color;
      ctx.fillRect(baseX + 1, baseY - 8, 3, 16);
      ctx.fillRect(baseX + 6, baseY - 8, 3, 16);

      // Orbiting halo ring at muzzle
      ctx.strokeStyle = '#F5D0FE';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(baseX + 19, baseY, 2.5, 6 + bob, 0, 0, Math.PI * 2);
      ctx.stroke();

      if (flashing) {
        ctx.fillStyle = '#F5D0FE';
        ctx.beginPath();
        ctx.arc(baseX + 22, baseY, 7, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 5: {
      // LEVEL 5: Apex Winged Nova Lance with floating celestial crest & twin halo prongs
      // Dorsal floating crown wing above player head
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-6, -h - 6 + bob);
      ctx.lineTo(2, -h - 14 + bob);
      ctx.lineTo(8, -h - 6 + bob);
      ctx.lineTo(2, -h - 3 + bob);
      ctx.closePath();
      ctx.fill();

      // Rear wing stabilizer
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 2, -h * 0.65);
      ctx.lineTo(-w / 2 - 9, -h * 0.92 - bob);
      ctx.lineTo(-w / 2 - 5, -h * 0.42);
      ctx.closePath();
      ctx.fill();

      // Long lance rail barrel
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(baseX - 2, baseY - 3, 21, 6);
      ctx.fillStyle = color;
      ctx.fillRect(baseX + 2, baseY - 6, 12, 2.5);
      ctx.fillRect(baseX + 2, baseY + 3.5, 12, 2.5);
      // Lance tip
      ctx.beginPath();
      ctx.moveTo(baseX + 19, baseY - 4);
      ctx.lineTo(baseX + 26, baseY);
      ctx.lineTo(baseX + 19, baseY + 4);
      ctx.closePath();
      ctx.fill();

      if (flashing) {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(baseX + 27, baseY, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 6: {
      // LEVEL 6: Solar Railgun - long twin-rail sniper barrel with glowing amber core
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(baseX - 4, baseY - 6, 26, 12);
      ctx.fillStyle = color;
      ctx.fillRect(baseX + 2, baseY - 7, 22, 3);
      ctx.fillRect(baseX + 2, baseY + 4, 22, 3);
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(baseX + 4, baseY - 1.5, 22, 3);

      if (flashing) {
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.arc(baseX + 28, baseY, 8.5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 7: {
      // LEVEL 7: Omega Nova - wide plasma cannon with dual energy fins & pulsing core
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(baseX - 5, baseY - 8, 22, 16);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(baseX + 4, baseY - 8);
      ctx.lineTo(baseX + 18, baseY - 13 - bob);
      ctx.lineTo(baseX + 22, baseY - 6);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(baseX + 4, baseY + 8);
      ctx.lineTo(baseX + 18, baseY + 13 + bob);
      ctx.lineTo(baseX + 22, baseY + 6);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FBCFE8';
      ctx.beginPath();
      ctx.arc(baseX + 18, baseY, 5 + bob * 0.5, 0, Math.PI * 2);
      ctx.fill();

      if (flashing) {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(baseX + 25, baseY, 10, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
  }

  ctx.restore();
}
