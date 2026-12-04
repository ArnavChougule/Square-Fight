import React, { useEffect, useRef } from 'react';
import { ExternalLink, Home, Medal, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { GAME_MODES } from '../game/constants';
import { useDeviceInfo } from '../game/device';
import { ARENA_MAPS } from '../game/maps';
import { MatchResult } from '../game/types';
import { MenuBackdrop } from './MenuBackdrop';

interface EndScreenViewProps {
  result: MatchResult;
  onRematch: () => void;
  onReturnMenu: () => void;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  rotSpeed: number;
  wobble: number;
  wobbleSpeed: number;
  color: string;
  shape: 'square' | 'diamond' | 'ribbon';
  gravity: number;
  drag: number;
  alpha: number;
  life: number;
  maxLife: number;
}

type StandingRow = MatchResult['standings'][number];

function formatOrdinal(rank: number): string {
  if (rank === 1) return '1st';
  if (rank === 2) return '2nd';
  if (rank === 3) return '3rd';
  return `${rank}th`;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function easeOutBack(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function buildCongratulatoryMessage(
  result: MatchResult,
  mapName: string,
  champion: StandingRow | undefined,
  tiedLeaders: StandingRow[]
): string {
  if (result.winnerType === 'draw') {
    if (tiedLeaders.length > 1) {
      const names = tiedLeaders.map((r) => r.name).join(' & ');
      const k = champion?.kills ?? 0;
      return `Congratulations, ${names}! A thrilling neck-and-neck match ending tied at ${k} ${
        k === 1 ? 'kill' : 'kills'
      } each.`;
    }
    return `What an explosive finish in ${mapName} — every contender went down swinging!`;
  }

  if (!champion) return 'Congratulations on a hard-fought arena match!';

  const killText = `${champion.kills} ${champion.kills === 1 ? 'kill' : 'kills'}`;
  if (result.mode === 'LAST_PLAYER_STANDING') {
    return `Congratulations, ${champion.name}! You outlasted everyone in ${mapName} as the Last One Standing with ${killText}.`;
  }
  if (champion.deaths === 0 && champion.kills > 0) {
    return `Congratulations, ${champion.name}! Undefeated champion of ${mapName} with ${killText} and zero falls.`;
  }
  return `Congratulations, ${champion.name}! You claimed 1st place in ${mapName} with ${killText} and ${champion.cratesCollected} crates.`;
}

function solveForwardKnee(
  hipX: number,
  hipY: number,
  ankleX: number,
  ankleY: number,
  len1: number,
  len2: number
): { kx: number; ky: number } {
  const dx = ankleX - hipX;
  const dy = ankleY - hipY;
  const maxReach = len1 + len2 - 0.5;
  const rawD = Math.hypot(dx, dy);
  const d = Math.max(2, Math.min(maxReach, rawD));
  const a = (len1 * len1 - len2 * len2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, len1 * len1 - a * a));
  const ux = rawD > 0.001 ? dx / rawD : 0;
  const uy = rawD > 0.001 ? dy / rawD : 1;
  // Forward perpendicular in facing-right coordinates (+x is forward, +y is down)
  const nx = uy;
  const ny = -ux;
  return {
    kx: hipX + a * ux + h * nx,
    ky: hipY + a * uy + h * ny,
  };
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

const MoonwalkChampionCanvas: React.FC<{
  player: StandingRow;
  compact: boolean;
  index: number;
  reducedMotion: boolean;
}> = ({ player, compact, index, reducedMotion }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const width = compact ? 168 : 276;
  const height = compact ? 156 : 168;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    const floorY = height - 6;
    const charScale = compact ? 1.32 : 1.48;
    const maxGlide = compact ? 22 : 62;
    const bodySize = compact ? 32 : 36;
    const legLen = compact ? 15 : 16.5;
    const startTime = performance.now() + index * 90;
    let rafId = 0;

    interface FloorSpark {
      x: number;
      y: number;
      vx: number;
      vy: number;
      life: number;
      maxLife: number;
      size: number;
    }
    const floorSparks: FloorSpark[] = [];
    let lastSparkSpawn = 0;
    let prevNow = performance.now();

    const drawCharacter = (elapsed: number, dt: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Timeline phases (in seconds)
      const t = reducedMotion ? 2.6 : Math.max(0, elapsed);
      const introPop = easeOutBack(clamp01(t / 0.42));
      const legsGrow = easeOutCubic(clamp01((t - 0.45) / 0.95));
      const hatGrow = easeOutBack(clamp01((t - 1.05) / 0.72));
      const armsGrow = easeOutCubic(clamp01((t - 1.45) / 0.75));
      const danceT = Math.max(0, t - 2.25);

      // Choreographed Moonwalk Loop (6.4s cycle):
      // 0.00 - 2.45: Face RIGHT (+1), moonwalk backward LEFT (+maxGlide -> -maxGlide)
      // 2.45 - 3.20: Signature 360 Spin on tiptoes -> settle facing LEFT (-1)
      // 3.20 - 5.65: Face LEFT (-1), moonwalk backward RIGHT (-maxGlide -> +maxGlide)
      // 5.65 - 6.40: Signature 360 Spin on tiptoes -> settle facing RIGHT (+1)
      let posX = 0;
      let facing = 1; // +1 right, -1 left
      let spinScaleX = 1;
      let isSpinning = false;
      let bodyBob = 0;
      let bodyLean = 0;
      let stridePhase = 0;
      let strideIdx = 0;
      let isMoonwalking = false;

      if (t >= 2.25 && !reducedMotion) {
        const cycle = danceT % 6.4;
        if (cycle < 2.45) {
          isMoonwalking = true;
          const u = cycle / 2.45;
          posX = maxGlide * (1 - 2 * u);
          facing = 1;
          const totalStrides = u * 4;
          strideIdx = Math.floor(totalStrides);
          stridePhase = totalStrides % 1;
          bodyBob = Math.sin(stridePhase * Math.PI) * 1.6;
          bodyLean = -0.065;
        } else if (cycle < 3.2) {
          isSpinning = true;
          const u = (cycle - 2.45) / 0.75;
          posX = -maxGlide;
          const angle = u * Math.PI * 2;
          spinScaleX = Math.cos(angle);
          facing = u < 0.5 ? 1 : -1;
          bodyBob = -Math.sin(u * Math.PI) * 5;
          bodyLean = 0.04;
        } else if (cycle < 5.65) {
          isMoonwalking = true;
          const u = (cycle - 3.2) / 2.45;
          posX = -maxGlide + maxGlide * 2 * u;
          facing = -1;
          const totalStrides = u * 4;
          strideIdx = Math.floor(totalStrides);
          stridePhase = totalStrides % 1;
          bodyBob = Math.sin(stridePhase * Math.PI) * 1.6;
          bodyLean = -0.065;
        } else {
          isSpinning = true;
          const u = (cycle - 5.65) / 0.75;
          posX = maxGlide;
          const angle = u * Math.PI * 2;
          spinScaleX = Math.cos(angle);
          facing = u < 0.5 ? -1 : 1;
          bodyBob = -Math.sin(u * Math.PI) * 5;
          bodyLean = 0.04;
        }
      } else if (reducedMotion) {
        bodyLean = -0.05;
      }

      // Subtle floor skid sparkles while gliding or spinning
      if ((isMoonwalking || isSpinning) && elapsed - lastSparkSpawn > 0.09) {
        lastSparkSpawn = elapsed;
        const cx = width / 2 + posX;
        floorSparks.push({
          x: cx + (Math.random() - 0.5) * 14,
          y: floorY - 1,
          vx: (isSpinning ? (Math.random() - 0.5) * 50 : facing * (20 + Math.random() * 25)),
          vy: -(10 + Math.random() * 24),
          life: 0.45,
          maxLife: 0.45,
          size: 1.8 + Math.random() * 1.8,
        });
      }

      for (let i = floorSparks.length - 1; i >= 0; i--) {
        const sp = floorSparks[i];
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 45 * dt;
        sp.life -= dt;
        if (sp.life <= 0) {
          floorSparks.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = clamp01(sp.life / sp.maxLife);
        ctx.fillStyle = '#FDE047';
        ctx.translate(sp.x, sp.y);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-sp.size / 2, -sp.size / 2, sp.size, sp.size);
        ctx.restore();
      }

      const fullLegStandHeight = legLen * 1.82;
      const currentStandHeight = fullLegStandHeight * legsGrow;
      const centerX = width / 2 + posX;

      // Ground shadow under character
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.ellipse(centerX, floorY + 1, 18 * introPop * charScale, 3.2 * charScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Enter character local space (facing right, mirrored horizontally when facing left or mid-spin)
      ctx.save();
      ctx.translate(centerX, floorY);
      const scaleX = facing * Math.max(0.18, Math.abs(spinScaleX)) * (spinScaleX < 0 ? -1 : 1);
      ctx.scale(scaleX * introPop * charScale, introPop * charScale);

      // Compute leg poses in local coords where y=0 is floor, y = hipLocalY is hip
      const hipLocalY = -currentStandHeight + bodyBob;

      interface LegPose {
        footX: number;
        tiptoe: number; // 0 = flat, 1 = popped on tiptoe
      }

      let backLeg: LegPose = { footX: -6, tiptoe: 0 };
      let frontLeg: LegPose = { footX: 6, tiptoe: 0 };

      if (isMoonwalking) {
        // Real MJ moonwalk:
        // Tiptoe foot stays planted on floor -> moves from -7 to +14 relative to body while on tiptoe
        // Flat foot glides backward -> moves from +14 to -7 relative to body while flat
        const tipFootX = -7 + 21 * stridePhase;
        const flatFootX = 14 - 21 * stridePhase;
        if (strideIdx % 2 === 0) {
          backLeg = { footX: tipFootX, tiptoe: 1 };
          frontLeg = { footX: flatFootX, tiptoe: 0 };
        } else {
          backLeg = { footX: flatFootX, tiptoe: 0 };
          frontLeg = { footX: tipFootX, tiptoe: 1 };
        }
      } else if (isSpinning) {
        backLeg = { footX: -2, tiptoe: 0.9 };
        frontLeg = { footX: 3, tiptoe: 0.9 };
      } else if (legsGrow > 0.05) {
        // Pre-moonwalk MJ ready pose: slight stance, back heel slightly popped as arms reach for hat
        const poseReady = clamp01((armsGrow - 0.3) / 0.7);
        backLeg = { footX: -5 - 2 * poseReady, tiptoe: 0.85 * poseReady };
        frontLeg = { footX: 6 + 3 * poseReady, tiptoe: 0 };
      }

      const drawLeg = (pose: LegPose, isBack: boolean) => {
        if (legsGrow <= 0.02) return;

        const curLen = legLen * legsGrow;
        const hipOffsetX = isBack ? -5 : 4;
        const hipX = hipOffsetX;
        const hipYLocal = hipLocalY + 2;

        // Shoe geometry
        const heelLift = pose.tiptoe * 7.5 * legsGrow;
        const ankleX = pose.footX - 2 * pose.tiptoe;
        const ankleY = -3.5 - heelLift;

        const { kx, ky } = solveForwardKnee(hipX, hipYLocal, ankleX, ankleY, curLen, curLen);

        // Trousers (dark tailored MJ pants)
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = isBack ? '#090D16' : '#111827';
        ctx.lineWidth = compact ? 5.5 : 6.2;
        ctx.beginPath();
        ctx.moveTo(hipX, hipYLocal);
        ctx.lineTo(kx, ky);
        ctx.lineTo(ankleX, ankleY - 2);
        ctx.stroke();

        // Crisp white sock cuff peeking above black loafer
        if (legsGrow > 0.45) {
          const sockAlpha = clamp01((legsGrow - 0.45) / 0.35);
          ctx.save();
          ctx.globalAlpha = sockAlpha;
          ctx.strokeStyle = '#F8FAFC';
          ctx.lineWidth = compact ? 4.2 : 4.8;
          ctx.beginPath();
          ctx.moveTo(ankleX, ankleY - 3.5);
          ctx.lineTo(ankleX + 0.8 * pose.tiptoe, ankleY + 0.5);
          ctx.stroke();
          ctx.restore();
        }

        // Sleek black MJ loafer shoe
        if (legsGrow > 0.35) {
          const shoeAlpha = clamp01((legsGrow - 0.35) / 0.35);
          ctx.save();
          ctx.globalAlpha = shoeAlpha;
          const toeX = pose.footX + 7;
          const toeY = -1.5;
          const angle = pose.tiptoe > 0 ? Math.atan2(toeY - ankleY, toeX - ankleX) : 0;
          ctx.translate(pose.footX + 2, pose.tiptoe > 0 ? -2.2 - heelLift * 0.45 : -2.2);
          ctx.rotate(angle);
          ctx.fillStyle = '#07090F';
          drawRoundedRectPath(ctx, -5, -2.5, 13, 4.8, 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
          ctx.lineWidth = 0.8;
          ctx.stroke();
          ctx.restore();
        }
      };

      // Draw back leg first
      drawLeg(backLeg, true);

      // Body + Visor + Hat + Arms group (tilted slightly with MJ lean)
      ctx.save();
      ctx.translate(0, hipLocalY + 2);
      ctx.rotate(bodyLean);

      const torsoTop = -bodySize;
      const torsoLeft = -bodySize / 2;

      // Back/Balance Arm (drawn behind body)
      if (armsGrow > 0.02) {
        const armExtend = armsGrow;
        const shoulderX = -bodySize * 0.32;
        const shoulderY = -bodySize * 0.58;
        const swing = isMoonwalking
          ? Math.sin(stridePhase * Math.PI * 2 + strideIdx * Math.PI) * 3.5
          : 0;
        const spinFlare = isSpinning ? -8 : 0;
        const elbowX = shoulderX + (-10 + spinFlare * 0.5) * armExtend;
        const elbowY = shoulderY + (9 - swing * 0.4) * armExtend;
        const handX = elbowX + (-6 + spinFlare * 0.6) * armExtend;
        const handY = elbowY + (8 - swing * 0.6) * armExtend;

        ctx.strokeStyle = '#0B101B';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = compact ? 4.4 : 5;
        ctx.beginPath();
        ctx.moveTo(shoulderX, shoulderY);
        ctx.lineTo(elbowX, elbowY);
        ctx.lineTo(handX, handY);
        ctx.stroke();

        // Iconic white sequined MJ glove
        ctx.fillStyle = '#F8FAFC';
        ctx.beginPath();
        ctx.arc(handX, handY, compact ? 3.2 : 3.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw front leg right behind/connecting smoothly to hip
      ctx.restore();
      drawLeg(frontLeg, false);

      // Re-enter tilted torso frame for Arena Square, Black Hat, and Hat-Hand
      ctx.save();
      ctx.translate(0, hipLocalY + 2);
      ctx.rotate(bodyLean);

      // Square Champion Glow
      ctx.save();
      ctx.shadowColor = player.color;
      ctx.shadowBlur = 18;
      ctx.fillStyle = player.color;
      drawRoundedRectPath(ctx, torsoLeft, torsoTop, bodySize, bodySize, 5);
      ctx.fill();
      ctx.restore();

      // Square Crisp Border
      ctx.strokeStyle = 'rgba(255,255,255,0.72)';
      ctx.lineWidth = 1.6;
      drawRoundedRectPath(ctx, torsoLeft, torsoTop, bodySize, bodySize, 5);
      ctx.stroke();

      // Cool Dark Visor + Eyes (peeking slightly from under the tilted hat brim!)
      const visorW = bodySize * 0.62;
      const visorH = bodySize * 0.24;
      const visorX = -visorW * 0.36; // slightly forward-facing
      const visorY = torsoTop + bodySize * 0.3;
      ctx.fillStyle = '#0B0F17';
      drawRoundedRectPath(ctx, visorX, visorY, visorW, visorH, 2.5);
      ctx.fill();

      ctx.fillStyle = '#F8FAFC';
      const eyeSize = compact ? 2.8 : 3.2;
      ctx.fillRect(visorX + visorW * 0.22, visorY + (visorH - eyeSize) / 2, eyeSize, eyeSize);
      ctx.fillRect(visorX + visorW * 0.68, visorY + (visorH - eyeSize) / 2, eyeSize, eyeSize);

      // Black Fedora Hat (grows onto head and tilts smoothly forward over eyes)
      const hatAnchorX = 1;
      const hatAnchorY = torsoTop + 2;
      const hatTilt = -0.18 * clamp01(hatGrow) + (isMoonwalking ? Math.sin(stridePhase * Math.PI) * 0.03 : 0);

      if (hatGrow > 0.02) {
        ctx.save();
        ctx.translate(hatAnchorX, hatAnchorY);
        ctx.rotate(hatTilt);
        ctx.scale(hatGrow, hatGrow);

        // Pinched Fedora Crown
        ctx.fillStyle = '#090C12';
        ctx.beginPath();
        ctx.moveTo(-13, 0);
        ctx.lineTo(-10, -15);
        ctx.quadraticCurveTo(-5, -17, 0, -14.5);
        ctx.quadraticCurveTo(5, -17, 10, -15);
        ctx.lineTo(13, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Crisp White/Silver Hatband
        ctx.fillStyle = '#E2E8F0';
        ctx.fillRect(-12, -3.5, 24, 3);

        // Classic Sweeping Fedora Brim
        ctx.fillStyle = '#06080D';
        ctx.beginPath();
        ctx.moveTo(-22, 0.5);
        ctx.quadraticCurveTo(0, 3.5, 24, 2.2);
        ctx.quadraticCurveTo(25, -0.5, 22, -1);
        ctx.quadraticCurveTo(0, 0, -20, -2);
        ctx.quadraticCurveTo(-23, -1, -22, 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
        ctx.lineWidth = 0.8;
        ctx.stroke();

        ctx.restore();
      }

      // Hat-Holding Arm (reaches UP and holds front brim of the black fedora — exact MJ pose!)
      if (armsGrow > 0.02) {
        const shoulderX = bodySize * 0.24;
        const shoulderY = -bodySize * 0.45;

        // Target point: front brim of the black cap
        const cosH = Math.cos(hatTilt);
        const sinH = Math.sin(hatTilt);
        const localBrimX = 16;
        const localBrimY = 0;
        const capBrimX = hatAnchorX + localBrimX * cosH - localBrimY * sinH;
        const capBrimY = hatAnchorY + localBrimX * sinH + localBrimY * cosH;

        // Interpolate from resting side up to gripping the black cap brim
        const reach = easeOutCubic(armsGrow);
        const startHandX = shoulderX + 6;
        const startHandY = shoulderY + 11;
        const handX = startHandX + (capBrimX - startHandX) * reach;
        const handY = startHandY + (capBrimY - startHandY) * reach;

        const elbowX = shoulderX + (14 + 4 * reach);
        const elbowY = shoulderY + (6 - 10 * reach);

        ctx.strokeStyle = '#0F172A';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = compact ? 4.4 : 5;
        ctx.beginPath();
        ctx.moveTo(shoulderX, shoulderY);
        ctx.lineTo(elbowX, elbowY);
        ctx.lineTo(handX, handY);
        ctx.stroke();

        // Crisp white-gloved hand holding the cap brim
        ctx.fillStyle = '#F8FAFC';
        ctx.beginPath();
        ctx.arc(handX, handY, compact ? 3.2 : 3.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }

      ctx.restore();
      ctx.restore();
    };

    const tick = (now: number) => {
      const elapsed = (now - startTime) / 1000;
      const dt = Math.min(0.05, Math.max(0.001, (now - prevNow) / 1000));
      prevNow = now;
      drawCharacter(elapsed, dt);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [compact, height, index, player.color, reducedMotion, width]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: `${width}px`, height: `${height}px` }}
      className="block shrink-0"
      aria-label={`${player.name} performing moonwalk victory dance`}
    />
  );
};

const PodiumMascot: React.FC<{
  player: StandingRow;
  isFirst: boolean;
  coChampionCount: number;
  index: number;
  reducedMotion: boolean;
}> = ({ player, isFirst, coChampionCount, index, reducedMotion }) => {
  if (isFirst) {
    return (
      <div className="relative flex flex-col items-center">
        {!reducedMotion && (
          <motion.div
            animate={{ scale: [0.9, 1.35, 0.9], opacity: [0.4, 0.12, 0.4] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut', delay: index * 0.2 }}
            className="pointer-events-none absolute bottom-3 w-24 h-16 rounded-full blur-lg"
            style={{ backgroundColor: player.color }}
          />
        )}
        <MoonwalkChampionCanvas
          player={player}
          compact={coChampionCount > 1}
          index={index}
          reducedMotion={reducedMotion}
        />
      </div>
    );
  }

  const isSecond = player.rank === 2;
  const sizeClass =
    coChampionCount > 1 ? 'w-16 h-16' : isSecond ? 'w-20 h-20' : 'w-[70px] h-[70px]';
  const visorClass =
    coChampionCount > 1 ? 'w-9 h-3.5' : isSecond ? 'w-12 h-4.5' : 'w-10 h-4';
  const eyeClass =
    coChampionCount > 1 ? 'w-1.5 h-1.5' : isSecond ? 'w-2 h-2' : 'w-1.5 h-1.5';

  return (
    <motion.div
      animate={reducedMotion ? undefined : { y: [0, -5, 0] }}
      transition={{
        duration: 1.75,
        repeat: Infinity,
        ease: 'easeInOut',
        delay: index * 0.16,
      }}
      className="relative z-10 flex flex-col items-center pb-1"
    >
      <div
        className={`${sizeClass} rounded-lg border-2 border-white/75 shadow-xl flex items-center justify-center relative`}
        style={{
          backgroundColor: player.color,
          boxShadow: `0 0 22px ${player.color}66, 0 8px 18px rgba(0,0,0,0.45)`,
        }}
      >
        <div className={`${visorClass} bg-[#0B0F17] rounded-xs flex items-center justify-around px-1.5`}>
          <span className={`${eyeClass} bg-slate-100 rounded-xs`} />
          <span className={`${eyeClass} bg-slate-100 rounded-xs`} />
        </div>
      </div>
    </motion.div>
  );
};

interface PodiumStepConfig {
  tier: 1 | 2 | 3;
  players: StandingRow[];
  heightClass: string;
  orderClass: string;
  plinthGradient: string;
  topCapColor: string;
  numeralColor: string;
  label: string;
  isTiedTier: boolean;
}

export const EndScreenView: React.FC<EndScreenViewProps> = ({
  result,
  onRematch,
  onReturnMenu,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        onRematch();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onRematch]);
  const modeInfo = GAME_MODES[result.mode];
  const mapInfo = ARENA_MAPS[result.mapId];
  const device = useDeviceInfo();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion = Boolean(useReducedMotion());
  const isDraw = result.winnerType === 'draw';
  const champion = result.standings[0];
  const tiedLeaders = result.standings.filter((r) => r.rank === 1);
  const congratsMessage = buildCongratulatoryMessage(result, mapInfo.name, champion, tiedLeaders);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const leaderColors =
      isDraw && tiedLeaders.length > 0
        ? tiedLeaders.map((p) => p.color)
        : [result.winnerColor];

    const palette = [...leaderColors, '#FACC15', '#FDE047', '#F8FAFC', '#38BDF8'];

    const pieces: ConfettiPiece[] = [];
    let rafId = 0;
    let lastTime = performance.now();
    let burstTimer = 0;
    let emberTimer = 0;
    let burstCount = 0;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const spawnCornerCannons = (countPerSide = 48) => {
      const w = canvas.width;
      const h = canvas.height;
      const shapes: ConfettiPiece['shape'][] = ['square', 'diamond', 'ribbon'];
      for (let side = 0; side < 2; side++) {
        const originX = side === 0 ? w * 0.06 : w * 0.94;
        const originY = h * 0.9;
        const baseAngle = side === 0 ? -Math.PI * 0.34 : -Math.PI * 0.66;
        for (let i = 0; i < countPerSide; i++) {
          const angle = baseAngle + (Math.random() - 0.5) * 0.62;
          const speed = 540 + Math.random() * 560;
          const life = 3.0 + Math.random() * 2.0;
          pieces.push({
            x: originX,
            y: originY,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: 6 + Math.random() * 7,
            rotation: Math.random() * Math.PI * 2,
            rotSpeed: (Math.random() - 0.5) * 10,
            wobble: Math.random() * Math.PI * 2,
            wobbleSpeed: 5 + Math.random() * 6,
            color: palette[Math.floor(Math.random() * palette.length)],
            shape: shapes[Math.floor(Math.random() * shapes.length)],
            gravity: 500,
            drag: 0.986,
            alpha: 1,
            life,
            maxLife: life,
          });
        }
      }
    };

    const spawnFirework = (cx: number, cy: number) => {
      const shapes: ConfettiPiece['shape'][] = ['square', 'diamond'];
      const accent = palette[Math.floor(Math.random() * palette.length)];
      for (let i = 0; i < 42; i++) {
        const angle = (i / 42) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
        const speed = 150 + Math.random() * 290;
        const life = 1.35 + Math.random() * 0.95;
        pieces.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 4.5 + Math.random() * 5,
          rotation: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 10,
          wobble: Math.random() * Math.PI * 2,
          wobbleSpeed: 6 + Math.random() * 5,
          color: i % 3 === 0 ? '#FACC15' : i % 3 === 1 ? accent : '#F8FAFC',
          shape: shapes[i % 2],
          gravity: 210,
          drag: 0.955,
          alpha: 1,
          life,
          maxLife: life,
        });
      }
    };

    if (!reducedMotion) {
      spawnCornerCannons(54);
      spawnFirework(canvas.width * 0.22, canvas.height * 0.22);
      spawnFirework(canvas.width * 0.78, canvas.height * 0.22);
      spawnFirework(canvas.width * 0.5, canvas.height * 0.14);
    }

    const tick = (now: number) => {
      if (reducedMotion) return;
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      burstTimer += dt;
      emberTimer += dt;

      if (emberTimer >= 0.18 && pieces.length < 280) {
        emberTimer = 0;
        const life = 2.6 + Math.random() * 1.6;
        pieces.push({
          x: canvas.width * (0.28 + Math.random() * 0.44),
          y: canvas.height * 0.62,
          vx: (Math.random() - 0.5) * 35,
          vy: -(45 + Math.random() * 75),
          size: 3 + Math.random() * 3.5,
          rotation: Math.random() * Math.PI,
          rotSpeed: (Math.random() - 0.5) * 4,
          wobble: Math.random() * Math.PI * 2,
          wobbleSpeed: 4,
          color: Math.random() > 0.4 ? '#FACC15' : result.winnerColor,
          shape: 'diamond',
          gravity: -12,
          drag: 0.992,
          alpha: 1,
          life,
          maxLife: life,
        });
      }

      if (burstTimer >= 1.1 && burstCount < 9) {
        burstTimer = 0;
        burstCount++;
        if (burstCount % 3 === 0) {
          spawnCornerCannons(24);
        } else if (burstCount % 2 === 0) {
          spawnFirework(
            canvas.width * (0.14 + Math.random() * 0.72),
            canvas.height * (0.12 + Math.random() * 0.28)
          );
        } else {
          for (let i = 0; i < 20; i++) {
            const life = 3.2 + Math.random() * 1.5;
            pieces.push({
              x: Math.random() * canvas.width,
              y: -12,
              vx: (Math.random() - 0.5) * 95,
              vy: 85 + Math.random() * 115,
              size: 6 + Math.random() * 5,
              rotation: Math.random() * Math.PI * 2,
              rotSpeed: (Math.random() - 0.5) * 7,
              wobble: Math.random() * Math.PI * 2,
              wobbleSpeed: 5 + Math.random() * 4,
              color: palette[Math.floor(Math.random() * palette.length)],
              shape: i % 3 === 0 ? 'diamond' : i % 3 === 1 ? 'ribbon' : 'square',
              gravity: 105,
              drag: 0.995,
              alpha: 1,
              life,
              maxLife: life,
            });
          }
        }
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (let i = pieces.length - 1; i >= 0; i--) {
        const pt = pieces[i];
        pt.vx *= Math.pow(pt.drag, dt * 60);
        pt.vy = pt.vy * Math.pow(pt.drag, dt * 60) + pt.gravity * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.rotation += pt.rotSpeed * dt;
        pt.wobble += pt.wobbleSpeed * dt;
        pt.life -= dt;
        pt.alpha = Math.max(0, Math.min(1, pt.life / 0.65));

        if (pt.life <= 0 || pt.y > canvas.height + 40) {
          pieces.splice(i, 1);
          continue;
        }

        const flutterScale = 0.45 + 0.55 * Math.abs(Math.cos(pt.wobble));

        ctx.save();
        ctx.globalAlpha = pt.alpha;
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rotation);
        ctx.scale(flutterScale, 1);
        ctx.fillStyle = pt.color;

        if (pt.shape === 'square') {
          ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size);
        } else if (pt.shape === 'ribbon') {
          ctx.fillRect(-pt.size * 0.75, -pt.size * 0.28, pt.size * 1.5, pt.size * 0.56);
        } else {
          ctx.beginPath();
          ctx.moveTo(0, -pt.size * 0.7);
          ctx.lineTo(pt.size * 0.6, 0);
          ctx.lineTo(0, pt.size * 0.7);
          ctx.lineTo(-pt.size * 0.6, 0);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      rafId = requestAnimationFrame(tick);
    };

    if (!reducedMotion) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [isDraw, reducedMotion, result.winnerColor, tiedLeaders]);

  const goldPlayers = result.standings.filter((r) => r.rank === 1);
  const silverPlayers = result.standings.filter((r) => r.rank === 2);
  const bronzePlayers = result.standings.filter((r) => r.rank === 3);

  const podiumSteps: PodiumStepConfig[] = [
    ...(silverPlayers.length > 0
      ? [
          {
            tier: 2 as const,
            players: silverPlayers,
            heightClass: 'h-28',
            orderClass: 'order-2 sm:order-1',
            plinthGradient: 'linear-gradient(180deg, #334155 0%, #1E293B 100%)',
            topCapColor: '#CBD5E1',
            numeralColor: 'text-slate-200',
            label: silverPlayers.length > 1 ? 'T-2nd' : '2nd',
            isTiedTier: silverPlayers.length > 1,
          },
        ]
      : []),
    ...(goldPlayers.length > 0
      ? [
          {
            tier: 1 as const,
            players: goldPlayers,
            heightClass: 'h-40',
            orderClass: 'order-1 sm:order-2',
            plinthGradient: 'linear-gradient(180deg, #422006 0%, #271506 45%, #171311 100%)',
            topCapColor: '#FACC15',
            numeralColor: 'text-amber-300',
            label: goldPlayers.length > 1 ? 'T-1st' : '1st',
            isTiedTier: goldPlayers.length > 1,
          },
        ]
      : []),
    ...(bronzePlayers.length > 0
      ? [
          {
            tier: 3 as const,
            players: bronzePlayers,
            heightClass: 'h-24',
            orderClass: 'order-3 sm:order-3',
            plinthGradient: 'linear-gradient(180deg, #3A2216 0%, #22140D 100%)',
            topCapColor: '#D97706',
            numeralColor: 'text-amber-600',
            label: bronzePlayers.length > 1 ? 'T-3rd' : '3rd',
            isTiedTier: bronzePlayers.length > 1,
          },
        ]
      : []),
  ];

  const rankCounts = new Map<number, number>();
  for (const r of result.standings) {
    rankCounts.set(r.rank, (rankCounts.get(r.rank) ?? 0) + 1);
  }

  if (device.isTouchDevice) {
    return (
      <div className="relative h-screen w-screen overflow-hidden bg-[#0B0F17] text-slate-100 flex flex-col justify-between p-3">
        <MenuBackdrop />
        <canvas
          ref={canvasRef}
          className="pointer-events-none fixed inset-0 z-0"
          aria-hidden="true"
        />
        <div className="relative z-10 flex-1 min-h-0 flex flex-col justify-between max-w-2xl w-full mx-auto bg-[#111724]/90 backdrop-blur-md border-2 border-amber-500/40 rounded-xl p-3 shadow-[0_0_60px_-15px_rgba(236,72,153,0.45)]">
          {/* Compact Winner Header */}
          <div className="text-center border-b border-slate-800 pb-2">
            <div className="inline-flex items-center gap-1.5 text-amber-400 font-mono text-[11px] font-bold uppercase tracking-wider">
              <Trophy className="w-3.5 h-3.5" />
              <span>{modeInfo.name} · {mapInfo.name}</span>
            </div>
            <h1
              className="font-display text-xl sm:text-2xl font-extrabold mt-0.5 truncate"
              style={{ color: isDraw ? '#F1F5F9' : result.winnerColor }}
            >
              {result.winnerLabel}
            </h1>
          </div>

          {/* Compact Standings */}
          <div className="my-2 space-y-1.5 overflow-y-auto">
            {result.standings.map((row) => (
              <div
                key={row.id}
                className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#0B0F17] border border-slate-800/80 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono font-bold text-slate-400 w-6">{formatOrdinal(row.rank)}</span>
                  <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: row.color }} />
                  <span className="font-semibold text-slate-100 truncate">{row.name}</span>
                </div>
                <div className="flex items-center gap-3 font-mono tabular-nums text-[11px] shrink-0">
                  <span className="text-amber-400 font-bold">{row.score} pts</span>
                  <span className="text-slate-400">{row.kills}K / {row.deaths}D</span>
                </div>
              </div>
            ))}
          </div>

          {/* Compact Action Buttons */}
          <div className="flex items-center justify-center gap-3 pt-1">
            <button
              onClick={onReturnMenu}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              <span>Menu</span>
            </button>
            <button
              onClick={onRematch}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 hover:from-amber-300 hover:to-rose-400 text-slate-950 font-extrabold text-xs cursor-pointer shadow-lg shadow-rose-500/30"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Play Again</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen overflow-hidden">
      <MenuBackdrop />
      {/* Fullscreen Fireworks, Confetti Cannons & Rising Sparks */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none fixed inset-0 z-0"
        aria-hidden="true"
      />

      {/* Desktop-only Left Side Button: Vihaan's Game */}
      <div className="hidden lg:flex fixed left-4 top-1/2 -translate-y-1/2 z-20">
        <a
          href="https://g6racing.netlify.app"
          target="_blank"
          rel="noopener noreferrer"
          className="group flex flex-col items-start gap-1 px-3.5 py-2.5 rounded-xl bg-[#111724]/90 hover:bg-[#161F30] border border-sky-500/40 hover:border-sky-400 shadow-lg transition-all max-w-[170px]"
        >
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-300 group-hover:text-sky-200">
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            <span>Vihaan&apos;s Game</span>
          </span>
          <span className="text-[10px] text-slate-400 leading-tight">
            Play G6 Racing now!
          </span>
        </a>
      </div>

      {/* Desktop-only Right Side Button: Play Advait Gupta's Game */}
      <div className="hidden lg:flex fixed right-4 top-1/2 -translate-y-1/2 z-20">
        <a
          href="https://cargaming.ai.studio"
          target="_blank"
          rel="noopener noreferrer"
          className="group flex flex-col items-start gap-1 px-3.5 py-2.5 rounded-xl bg-[#111724]/90 hover:bg-[#161F30] border border-amber-500/50 hover:border-amber-400 shadow-lg shadow-amber-500/10 transition-all max-w-[185px]"
        >
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 group-hover:text-amber-200">
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            <span>Play Advait Gupta&apos;s Game</span>
          </span>
          <span className="text-[10px] text-slate-300 leading-tight">
            Thrilling F1 Car Racing — race now!
          </span>
        </a>
      </div>

      <div className="relative z-10 max-w-4xl mx-auto px-3 py-2 sm:px-6 sm:py-6">
        {/* Unified Celebration Header & Realistic Stepped Championship Podium */}
        <motion.section
          initial={reducedMotion ? undefined : { opacity: 0, scale: 0.94, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 250, damping: 22 }}
          className="relative overflow-hidden bg-[#111724]/95 border rounded-xl pt-3 px-3 sm:pt-7 sm:px-6 pb-0 shadow-2xl"
          style={{
            borderColor: isDraw ? '#334155' : `${result.winnerColor}77`,
            boxShadow: isDraw
              ? '0 24px 60px -16px rgba(0,0,0,0.7)'
              : `0 0 70px -16px ${result.winnerColor}44, 0 24px 60px -16px rgba(0,0,0,0.7)`,
          }}
        >
          {/* Overhead Arena Stage Spotlights + Rotating Celebration Rays */}
          <div
            className="pointer-events-none absolute inset-0 opacity-25"
            style={{
              background: isDraw
                ? 'radial-gradient(ellipse at 50% 0%, rgba(250,204,21,0.35), transparent 62%)'
                : `radial-gradient(ellipse at 50% 0%, ${result.winnerColor}, transparent 62%)`,
            }}
          />
          {!reducedMotion && (
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 24, repeat: Infinity, ease: 'linear' }}
              className="pointer-events-none absolute left-1/2 top-24 -translate-x-1/2 -translate-y-1/2 w-[540px] h-[540px] opacity-15"
              style={{
                background: `conic-gradient(from 0deg, transparent 0deg 20deg, ${
                  isDraw ? '#FACC15' : result.winnerColor
                } 24deg 34deg, transparent 38deg 90deg, #FACC15 94deg 104deg, transparent 108deg 180deg, ${
                  isDraw ? '#FACC15' : result.winnerColor
                } 184deg 194deg, transparent 198deg 270deg, #FACC15 274deg 284deg, transparent 288deg 360deg)`,
              }}
            />
          )}

          {/* High-Impact Winner Headline & Congratulatory Message */}
          <div className="relative z-10 text-center">
            <motion.div
              initial={reducedMotion ? undefined : { scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 320, damping: 18 }}
              className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.26em] text-amber-400"
            >
              <Sparkles className="w-4 h-4" />
              <span>{isDraw ? 'Shared Finish' : 'Winner'}</span>
              <Sparkles className="w-4 h-4" />
            </motion.div>

            <motion.h1
              initial={reducedMotion ? undefined : { scale: 0.72, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              transition={{ delay: 0.08, type: 'spring', stiffness: 280, damping: 16 }}
              className="font-display text-5xl sm:text-6xl font-extrabold tracking-tight mt-1.5"
              style={{
                color: result.winnerColor,
                textShadow: isDraw ? undefined : `0 0 36px ${result.winnerColor}66`,
              }}
            >
              {isDraw ? 'Draw Match!' : `${result.winnerLabel}!`}
            </motion.h1>

            <motion.p
              initial={reducedMotion ? undefined : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.18, duration: 0.3 }}
              className="text-sm sm:text-base text-slate-200 mt-2.5 max-w-xl mx-auto font-medium leading-relaxed"
            >
              {congratsMessage}
            </motion.p>

            <p className="text-xs font-mono text-slate-400 mt-2">
              {modeInfo.name} · {mapInfo.name} · {result.durationSeconds}s
            </p>
          </div>

          {/* Realistic Stepped Championship Podium Stage */}
          <div className="relative z-10 mt-6 pt-2">
            <div
              className={`grid items-end gap-4 sm:gap-3 mx-auto ${
                podiumSteps.length === 1
                  ? 'grid-cols-1 max-w-sm'
                  : podiumSteps.length === 2
                  ? 'grid-cols-1 sm:grid-cols-[1fr_1.35fr] max-w-2xl'
                  : 'grid-cols-1 sm:grid-cols-[1fr_1.45fr_1fr] max-w-3xl'
              }`}
            >
              {podiumSteps.map((step, sIdx) => (
                <motion.div
                  key={step.tier}
                  initial={reducedMotion ? undefined : { opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.18 + sIdx * 0.1, type: 'spring', stiffness: 240, damping: 20 }}
                  className={`flex flex-col items-center ${step.orderClass}`}
                >
                  {/* Fighter Mascot(s) Standing Directly on the Pedestal Top */}
                  <div className="flex items-end justify-center gap-2 -mb-1 relative z-10">
                    {step.players.map((player, pIdx) => (
                      <PodiumMascot
                        key={player.id}
                        player={player}
                        isFirst={step.tier === 1}
                        coChampionCount={step.players.length}
                        index={pIdx}
                        reducedMotion={reducedMotion}
                      />
                    ))}
                  </div>

                  {/* Stepped Metallic Pedestal Block with Engraved Nameplate */}
                  <div
                    className={`w-full ${step.heightClass} rounded-t-lg border-x border-t border-slate-700/80 relative flex flex-col items-center justify-center overflow-hidden shadow-inner px-3`}
                    style={{
                      background: step.plinthGradient,
                    }}
                  >
                    {/* Top Metallic Lip */}
                    <div
                      className="absolute top-0 inset-x-0 h-1.5"
                      style={{ backgroundColor: step.topCapColor }}
                    />

                    {/* Engraved Rank + Player Identity + Kills */}
                    <div className="flex flex-col items-center justify-center text-center pt-1.5">
                      <span
                        className={`font-display ${
                          step.tier === 1 ? 'text-3xl sm:text-4xl' : 'text-2xl sm:text-3xl'
                        } font-extrabold leading-none tabular-nums ${step.numeralColor}`}
                      >
                        {step.label}
                      </span>

                      <div className="font-display font-bold text-sm sm:text-base text-slate-100 leading-tight mt-1.5">
                        {step.players.map((p, idx) => (
                          <React.Fragment key={p.id}>
                            {idx > 0 && <span className="text-slate-500"> &amp; </span>}
                            <span style={{ color: p.color }}>{p.name}</span>
                          </React.Fragment>
                        ))}
                      </div>

                      <div className="text-xs font-mono text-slate-300/90 tabular-nums mt-0.5">
                        {step.players[0].kills} {step.players[0].kills === 1 ? 'kill' : 'kills'}
                      </div>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>

            {/* Stage Floor Trim */}
            <div className="h-2 bg-gradient-to-r from-slate-900 via-slate-700/90 to-slate-900 -mx-6 border-t border-slate-600/70" />
          </div>
        </motion.section>

        {/* Full Realistic Final Standings Table */}
        <motion.div
          initial={reducedMotion ? undefined : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.36 }}
          className="mt-5 bg-[#111724]/95 border border-slate-800 rounded-lg overflow-hidden"
        >
          <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-slate-100">Final Standings</h2>
            <span className="text-xs font-mono text-slate-400 tabular-nums">
              {result.standings.length} Players
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-800/80 text-xs font-mono text-slate-400 bg-[#0D131F]">
                  <th className="py-2.5 px-4">Rank</th>
                  <th className="py-2.5 px-4">Player</th>
                  <th className="py-2.5 px-4 text-right">Kills</th>
                  <th className="py-2.5 px-4 text-right">Deaths</th>
                  <th className="py-2.5 px-4 text-right">Crates</th>
                  <th className="py-2.5 px-4 text-right">Peak Level</th>
                </tr>
              </thead>
              <tbody>
                {result.standings.map((row) => {
                  const isTiedRow = (rankCounts.get(row.rank) ?? 0) > 1;
                  const rankLabel = `${isTiedRow ? 'T-' : ''}${formatOrdinal(row.rank)}`;
                  const rankColorClass =
                    row.rank === 1
                      ? 'text-amber-400 font-bold'
                      : row.rank === 2
                      ? 'text-slate-200 font-semibold'
                      : row.rank === 3
                      ? 'text-amber-600 font-semibold'
                      : 'text-slate-400';

                  return (
                    <tr
                      key={row.id}
                      className="border-b border-slate-800/50 last:border-b-0 hover:bg-slate-800/25"
                    >
                      <td className={`py-3 px-4 font-mono tabular-nums ${rankColorClass}`}>
                        <span className="inline-flex items-center gap-1.5">
                          {row.rank === 1 && <Trophy className="w-3.5 h-3.5 text-amber-400" />}
                          {(row.rank === 2 || row.rank === 3) && (
                            <Medal
                              className={`w-3.5 h-3.5 ${
                                row.rank === 2 ? 'text-slate-300' : 'text-amber-600'
                              }`}
                            />
                          )}
                          <span>{rankLabel}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-3 h-3 rounded-xs shrink-0"
                            style={{ backgroundColor: row.color }}
                          />
                          <span className="font-display font-bold text-slate-100">{row.name}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-amber-400 tabular-nums">
                        {row.kills}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-400 tabular-nums">
                        {row.deaths}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-300 tabular-nums">
                        {row.cratesCollected}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-sky-300 tabular-nums">
                        LVL {row.peakLevel}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </motion.div>

        {/* Actions */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={onReturnMenu}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#111724] hover:bg-slate-800 border border-slate-800 text-sm font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Home className="w-4 h-4" />
            <span>Main Menu</span>
          </button>

          <a
            href="https://www.fiverr.com/arnavchougule/design-a-modern-business-website-with-an-ai-chatbot?context_referrer=tailored_homepage_perseus&source=recently_viewed_gigs&ref_ctx_id=ddfaf8ff8f3b4bf9a98e45fcd74f5fff&context=recommendation&pckg_id=1&pos=1&context_alg=recently_viewed&seller_online=true&imp_id=1acd8ec5-18f9-418c-8404-a8f0590ce194"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap shadow-lg shadow-emerald-900/30"
          >
            <ExternalLink className="w-4 h-4" />
            <span>Want a good website</span>
          </a>

          <button
            onClick={onRematch}
            className="inline-flex items-center gap-2 px-7 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm sm:text-base transition-all cursor-pointer whitespace-nowrap shadow-lg shadow-amber-500/30"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Play Again</span>
          </button>
        </div>
      </div>
    </div>
  );
};
