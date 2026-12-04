import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, LogOut, Volume2, VolumeX, Smartphone, Maximize2, Minimize2 } from 'lucide-react';
import { motion } from 'motion/react';
import { soundEngine } from '../game/audio';
import { formatKeyCode } from '../game/constants';
import { useDeviceInfo } from '../game/device';
import { ArenaGameEngine } from '../game/engine';
import { InputManager } from '../game/input';
import { AppSettings, HudSnapshot, MatchResult } from '../game/types';
import { EquipmentIcon } from './EquipmentIcon';
import { CreatorCredit } from './CreatorCredit';
import { TouchControls } from './TouchControls';

interface GameViewProps {
  settings: AppSettings;
  matchKey: number;
  onUpdateSettings: (next: AppSettings) => void;
  onMatchEnd: (result: MatchResult) => void;
  onRestartMatch: () => void;
  onExitToMenu: () => void;
}

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

const HeartSlot: React.FC<{ intact: boolean }> = ({ intact }) => {
  if (intact) {
    return (
      <motion.div
        key="intact"
        initial={{ scale: 0.85 }}
        animate={{ scale: 1 }}
        className="w-6 h-6 flex items-center justify-center drop-shadow-[0_0_6px_rgba(244,63,94,0.65)]"
        title="Active Heart"
      >
        <svg viewBox="0 0 24 24" className="w-6 h-6" aria-label="Heart">
          <path
            d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
            fill="#F43F5E"
            stroke="#FECDD3"
            strokeWidth="1.2"
          />
          <path
            d="M6.2 7.4C6.5 6 7.7 5.2 8.9 5.2"
            stroke="#FFE4E6"
            strokeWidth="1.4"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
      </motion.div>
    );
  }

  return (
    <motion.div
      key="broken"
      initial={{ scale: 1.38, rotate: -12 }}
      animate={{ scale: 1, rotate: 0 }}
      transition={{ type: 'spring', stiffness: 320, damping: 16 }}
      className="w-6 h-6 flex items-center justify-center"
      title="Broken Heart"
    >
      <svg viewBox="0 0 24 24" className="w-6 h-6" aria-label="Broken Heart">
        {/* Left fractured half */}
        <g transform="translate(-1.3, 0) rotate(-8 10 12)">
          <path
            d="M11.6 5.2C10.5 3.9 8.9 3 7.3 3 4.3 3 2 5.4 2 8.5c0 3.7 3.3 6.7 8.4 11.3l1.1 1 .4-4.2-2.1-2.5 2.2-3-1.4-2.8 1-3.1z"
            fill="#4C1D2D"
            stroke="#94A3B8"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        </g>
        {/* Right fractured half */}
        <g transform="translate(1.3, 0.3) rotate(8 14 12)">
          <path
            d="M12.5 5.2l-1 3.1 1.4 2.8-2.2 3 2.1 2.5-.4 4.2 1.1-1C18.7 15.2 22 12.2 22 8.5 22 5.4 19.7 3 16.7 3c-1.6 0-3.2.9-4.2 2.2z"
            fill="#3B1522"
            stroke="#94A3B8"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        </g>
      </svg>
    </motion.div>
  );
};

export const GameView: React.FC<GameViewProps> = ({
  settings,
  matchKey,
  onUpdateSettings,
  onMatchEnd,
  onRestartMatch,
  onExitToMenu,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ArenaGameEngine | null>(null);
  const inputRef = useRef<InputManager | null>(null);

  const device = useDeviceInfo();
  const isPortraitBlocked = device.isTouchDevice && device.isPortrait;

  const [paused, setPaused] = useState(false);
  const [countdown, setCountdown] = useState(3);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [mapName, setMapName] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = () => {
    const docEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };
    const doc = document as Document & { webkitExitFullscreen?: () => Promise<void> };
    if (!document.fullscreenElement) {
      if (docEl.requestFullscreen) docEl.requestFullscreen().catch(() => {});
      else if (docEl.webkitRequestFullscreen) docEl.webkitRequestFullscreen().catch(() => {});
    } else {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
      else if (doc.webkitExitFullscreen) doc.webkitExitFullscreen().catch(() => {});
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    soundEngine.unlock();
    soundEngine.updateSettings(settings.audio);

    const input = new InputManager();
    input.attach();
    inputRef.current = input;

    const engine = new ArenaGameEngine(
      canvas,
      settings,
      input,
      (snapshot) => setHud(snapshot),
      (result) => onMatchEnd(result)
    );
    engineRef.current = engine;
    setMapName(engine.getMap().name);
    setPaused(false);
    setCountdown(3);
    engine.start();

    const resize = () => {
      if (!canvas || !container) return;
      const rect = container.getBoundingClientRect();
      const maxDpr =
        settings.visual.graphicsQuality === 'low'
          ? 1
          : settings.visual.graphicsQuality === 'medium'
          ? 1.5
          : 2;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      canvas.width = Math.max(320, Math.floor(rect.width * dpr));
      canvas.height = Math.max(200, Math.floor(rect.height * dpr));
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    return () => {
      observer.disconnect();
      engine.destroy();
      input.detach();
      inputRef.current = null;
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchKey]);

  useEffect(() => {
    soundEngine.updateSettings(settings.audio);
    engineRef.current?.updateSettings(settings);
  }, [settings]);

  useEffect(() => {
    engineRef.current?.setPaused(paused || isPortraitBlocked || countdown > 0);
  }, [paused, isPortraitBlocked, countdown]);

  useEffect(() => {
    if (countdown <= 0 || paused || isPortraitBlocked) return;
    const timer = window.setTimeout(() => {
      setCountdown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [countdown, paused, isPortraitBlocked]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        setPaused((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleMute = () => {
    soundEngine.unlock();
    onUpdateSettings({
      ...settings,
      audio: { ...settings.audio, muted: !settings.audio.muted },
    });
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-[#080B11] text-slate-100 select-none overflow-hidden">
      {/* Simple, High-Clarity Player HUD */}
      <header className="shrink-0 bg-[#0D131F] border-b border-slate-800/90 px-3 py-2 flex items-center justify-between gap-3">
        <div className="flex items-stretch gap-2 flex-1 min-w-0 overflow-x-auto">
          {hud?.players.map((p) => {
            const isEliminated = p.maxLives > 0 && p.lives <= 0;
            return (
              <div
                key={p.id}
                className={`flex flex-col justify-between px-3 py-1.5 rounded-lg border min-w-[190px] max-w-[260px] flex-1 transition-all ${
                  isEliminated
                    ? 'bg-[#0B0F17]/90 border-slate-800/40 opacity-50'
                    : p.decayWarning && p.alive
                    ? 'bg-[#1C141E] border-rose-500/70 shadow-sm shadow-rose-950/20'
                    : p.alive
                    ? 'bg-[#111724] border-slate-800'
                    : 'bg-[#0F1420] border-slate-800/60 opacity-70'
                }`}
              >
                {/* Header: Player Color Dot, Name, Bot Badge, Kills */}
                <div className="flex items-center justify-between gap-1.5 text-xs">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: p.color }}
                    />
                    <span className="font-display font-bold text-xs truncate text-slate-100">
                      {p.name}
                    </span>
                    {p.name.includes('Bot') && (
                      <span className="text-[9px] font-mono font-bold px-1 rounded bg-slate-800 text-amber-400 shrink-0">
                        BOT
                      </span>
                    )}
                  </div>

                  <div className="font-mono font-bold text-amber-400 tabular-nums shrink-0 text-xs flex items-center gap-0.5">
                    <span>⚡</span>
                    <span>{p.kills}</span>
                  </div>
                </div>

                {/* Last One Standing: 3 Hearts Row */}
                {p.maxLives > 0 && (
                  <div className="my-1 flex items-center justify-between bg-[#080B11] border border-slate-800/60 rounded px-1.5 py-0.5">
                    <div className="flex items-center gap-1">
                      {Array.from({ length: p.maxLives }).map((_, idx) => (
                        <HeartSlot key={idx} intact={idx < p.lives} />
                      ))}
                    </div>
                    <span
                      className={`font-mono text-[10px] font-bold ${
                        p.lives === 0
                          ? 'text-rose-400'
                          : p.lives === 1
                          ? 'text-amber-300'
                          : 'text-slate-400'
                      }`}
                    >
                      {p.lives === 0 ? 'ELIMINATED' : `${p.lives}/${p.maxLives}`}
                    </span>
                  </div>
                )}

                {/* Weapon Level, Charges/Recharge, and Decay Countdown */}
                <div className="mt-1 flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums">
                  <div className="flex items-center gap-1.5 flex-1 min-w-0">
                    <EquipmentIcon level={p.equipmentLevel} color={p.equipmentColor} size={14} />
                    <span
                      className="font-bold shrink-0 whitespace-nowrap"
                      style={{ color: p.equipmentColor }}
                    >
                      LVL {p.equipmentLevel}
                    </span>

                    {/* Charge / Recharge status */}
                    {p.maxCharges > 0 && (
                      <div className="flex-1 min-w-0">
                        {p.isRecharging ? (
                          <div className="h-1.5 bg-slate-900 rounded-full overflow-hidden w-full">
                            <div
                              className="h-full transition-all duration-75"
                              style={{
                                width: `${Math.round(p.rechargeProgress * 100)}%`,
                                backgroundColor: p.equipmentColor,
                              }}
                            />
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[10px]">
                            {p.charges}/{p.maxCharges}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Downgrade Timer */}
                  <div className="shrink-0 text-right">
                    {p.equipmentLevel > 1 ? (
                      <span
                        className={`font-semibold ${
                          p.decayWarning ? 'text-rose-400 font-bold animate-pulse' : 'text-slate-400'
                        }`}
                      >
                        ⏳ {p.decayTimer.toFixed(1)}s
                      </span>
                    ) : (
                      <span className="text-slate-600 text-[9px]">BASE</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Match Clock & Controls */}
        <div className="flex items-center gap-2.5 shrink-0 pl-2 border-l border-slate-800">
          <div className="text-right">
            <div className="font-mono text-lg font-bold leading-none tabular-nums text-slate-100">
              {hud
                ? hud.timeRemaining !== null
                  ? formatClock(hud.timeRemaining)
                  : formatClock(hud.timeElapsed)
                : formatClock(settings.match.durationSeconds)}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5 whitespace-nowrap">{mapName}</div>
          </div>

          <button
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            className="p-2 rounded-md bg-[#121A2B] hover:bg-slate-800 border border-slate-800 text-slate-300 transition-colors cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4 text-sky-400" />
            ) : (
              <Maximize2 className="w-4 h-4 text-sky-400" />
            )}
          </button>

          <button
            onClick={toggleMute}
            title={settings.audio.muted ? 'Unmute Audio' : 'Mute Audio'}
            className="p-2 rounded-md bg-[#121A2B] hover:bg-slate-800 border border-slate-800 text-slate-300 transition-colors cursor-pointer"
          >
            {settings.audio.muted ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>

          <button
            onClick={() => setPaused((p) => !p)}
            title={device.isTouchDevice ? 'Pause Match' : 'Pause Match (Esc)'}
            className="flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#121A2B] hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Pause className="w-3.5 h-3.5" />
            <span>Pause</span>
          </button>
        </div>
      </header>

        {/* Main Arena Canvas */}
      <main className="relative flex-1 min-h-0 w-full flex items-center justify-center bg-[#080B11] touch-game-surface">
        <div ref={containerRef} className="w-full h-full relative">
          <canvas ref={canvasRef} className="block w-full h-full touch-game-surface" />

          {hud?.activeEvent && !paused && !isPortraitBlocked && (
            <>
              <div
                className="pointer-events-none absolute top-3 left-3 px-3.5 py-1.5 rounded-lg bg-[#0D131F]/90 border-2 text-xs sm:text-sm font-mono font-bold shadow-lg flex items-center gap-2.5"
                style={{ borderColor: hud.activeEvent.color, color: hud.activeEvent.color }}
              >
                <span>{hud.activeEvent.warning ? `⚠ ${hud.activeEvent.label}` : hud.activeEvent.label}</span>
                <span className="text-slate-100 text-base sm:text-lg font-extrabold tabular-nums">
                  {Math.ceil(hud.activeEvent.timeRemaining)}s
                </span>
              </div>

              {hud.activeEvent.warning && (
                <div className="pointer-events-none absolute inset-x-0 top-11 sm:top-14 flex items-center justify-center z-20 px-4">
                  <div
                    className="px-3 py-1 sm:px-5 sm:py-2 rounded-lg bg-[#0D131F]/90 border-2 shadow-xl text-center backdrop-blur-sm"
                    style={{ borderColor: hud.activeEvent.color }}
                  >
                    <div
                      className="font-display text-sm sm:text-2xl md:text-3xl font-extrabold tracking-wide uppercase drop-shadow"
                      style={{ color: hud.activeEvent.color }}
                    >
                      {hud.activeEvent.label} STARTS!
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {hud?.activePortal && !paused && !isPortraitBlocked && (
            <div className="pointer-events-none absolute top-3 right-3 px-3 py-1.5 rounded-lg bg-[#0D131F]/90 border-2 border-violet-400 text-xs sm:text-sm font-mono font-bold shadow-lg flex items-center gap-2 text-violet-300">
              <span>PORTALS</span>
              <span className="text-slate-100 text-base sm:text-lg font-extrabold tabular-nums">
                {Math.ceil(hud.activePortal.timeRemaining)}s
              </span>
            </div>
          )}

          {hud?.activeShift?.warning && !paused && !isPortraitBlocked && (
            <div className="pointer-events-none absolute inset-x-0 top-11 sm:top-14 flex items-center justify-center z-20 px-4">
              <div className="px-3 py-1 sm:px-5 sm:py-2 rounded-lg bg-[#0D131F]/90 border-2 border-sky-400 shadow-xl text-center backdrop-blur-sm">
                <div className="font-display text-sm sm:text-2xl md:text-3xl font-extrabold tracking-wide uppercase text-sky-400 drop-shadow">
                  {hud.activeShift.label}
                </div>
              </div>
            </div>
          )}

          {hud?.recentNotification && !paused && !isPortraitBlocked && (
            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded bg-[#0D131F]/90 border border-slate-700/80 text-xs font-mono font-semibold shadow-lg">
              <span style={{ color: hud.recentNotification.color }}>
                {hud.recentNotification.text}
              </span>
            </div>
          )}
        </div>

        {/* Touch Controls for Mobile / Tablet */}
        {device.isTouchDevice && !isPortraitBlocked && inputRef.current && (
          <TouchControls
            inputManager={inputRef.current}
            bindings={settings.playerSetups[0].bindings}
            p2Bindings={
              settings.match.gameModeType === 'local'
                ? settings.playerSetups[1].bindings
                : undefined
            }
            disabled={paused || countdown > 0}
          />
        )}

        {/* 3-Second Match Start Countdown */}
        {countdown > 0 && !paused && !isPortraitBlocked && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/35 backdrop-blur-[1px]">
            <motion.div
              key={countdown}
              initial={{ scale: 1.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.25 }}
              className="flex flex-col items-center"
            >
              <span className="font-mono text-xs uppercase tracking-[0.25em] text-amber-300/90 mb-1">
                Get Ready
              </span>
              <span className="font-display text-7xl sm:text-8xl font-extrabold text-amber-400 drop-shadow-[0_0_24px_rgba(245,158,11,0.55)] tabular-nums">
                {countdown}
              </span>
            </motion.div>
          </div>
        )}

        {/* Portrait Orientation Lock Message */}
        {isPortraitBlocked && (
          <div className="fixed inset-0 z-50 bg-[#0B0F17]/95 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center">
            <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center mb-4 animate-pulse">
              <Smartphone className="w-8 h-8 text-amber-400 rotate-90" />
            </div>
            <h2 className="font-display text-2xl font-bold text-slate-100 mb-2">
              Rotate Your Device
            </h2>
            <p className="text-sm text-slate-400 max-w-xs">
              Please rotate your phone to landscape mode to play. The match is paused until you rotate back.
            </p>
          </div>
        )}

        {/* Simple Pause Overlay */}
        {paused && !isPortraitBlocked && (
          <div className="absolute inset-0 z-30 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-sm bg-[#111827] border border-slate-800 rounded-lg p-6 shadow-2xl">
              <h2 className="font-display text-2xl font-bold text-slate-100">Paused</h2>
              <p className="text-xs text-slate-400 mt-1">{mapName} Arena</p>

              <div className="mt-5 flex flex-col gap-2.5">
                <button
                  onClick={() => setPaused(false)}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  <span>Resume</span>
                </button>

                <button
                  onClick={onRestartMatch}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Restart Match</span>
                </button>

                <button
                  onClick={onExitToMenu}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-transparent hover:bg-rose-500/15 border border-slate-800 text-rose-400 font-medium text-sm transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Main Menu</span>
                </button>
              </div>
            </div>
          </div>
        )}
        <CreatorCredit className="absolute bottom-2 right-3 z-40" />
      </main>

      {/* Bottom Controls Strip */}
      {settings.visual.showControlHints && (
        <footer className="shrink-0 bg-[#0D131F] border-t border-slate-800/80 px-3 py-1.5 flex items-center justify-between gap-4 text-[11px] font-mono text-slate-400 overflow-x-auto">
          <div className="flex items-center gap-4">
            {settings.playerSetups
              .slice(0, settings.match.playerCount)
              .filter((_, idx) => settings.match.gameModeType !== 'solo' || idx === 0)
              .map((ps) => {
                const playerHud = hud?.players.find((hp) => hp.id === ps.id);
                return (
                  <div key={ps.id} className="flex items-center gap-1.5 whitespace-nowrap">
                    <span className="font-bold" style={{ color: playerHud?.color || '#CBD5E1' }}>
                      {ps.name}:
                    </span>
                    {device.isTouchDevice ? (
                      <span>Joystick Move &amp; Jump Up · Buttons Jump &amp; Shoot</span>
                    ) : (
                      <>
                        <span>
                          {formatKeyCode(ps.bindings.left)}/{formatKeyCode(ps.bindings.right)} Move
                        </span>
                        <span className="text-slate-600">·</span>
                        <span>{formatKeyCode(ps.bindings.jump)} Jump</span>
                        <span className="text-slate-600">·</span>
                        <span>{formatKeyCode(ps.bindings.shoot)} Shoot</span>
                      </>
                    )}
                  </div>
                );
              })}
            {settings.match.gameModeType === 'solo' && (
              <div className="flex items-center gap-1.5 whitespace-nowrap text-amber-400/90">
                <span className="font-bold">CPU Opponents:</span>
                <span>{settings.match.cpuCount ?? 1} Bots ({settings.match.cpuDifficulty || 'medium'})</span>
              </div>
            )}
          </div>
          <span className="text-slate-500 whitespace-nowrap shrink-0">Esc: Pause</span>
        </footer>
      )}
    </div>
  );
};
