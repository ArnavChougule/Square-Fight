import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Flame,
  Heart,
  Play,
  Shuffle,
  Swords,
  Users,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { GAME_MODES, PLAYER_COLORS, formatKeyCode } from '../game/constants';
import { useDeviceInfo } from '../game/device';
import { MAP_LIST } from '../game/maps';
import { AppSettings, GameModeId, MapId } from '../game/types';
import { MenuBackdrop } from './MenuBackdrop';

interface PlayerSelectViewProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onBack: () => void;
  onStartMatch: () => void;
}

type WizardStep = 1 | 2 | 3 | 4 | 5;

export const PlayerSelectView: React.FC<PlayerSelectViewProps> = ({
  settings,
  onUpdateSettings,
  onBack,
  onStartMatch,
}) => {
  const device = useDeviceInfo();
  const [step, setStep] = useState<WizardStep>(1);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [pickedMode, setPickedMode] = useState<GameModeId | null>(null);
  const [pickedPlayType, setPickedPlayType] = useState<'solo' | 'local' | null>(null);
  const [pickedMap, setPickedMap] = useState<MapId | 'random' | null>(null);

  const isSolo = settings.match.gameModeType === 'solo';
  const cpuCount = settings.match.cpuCount ?? 1;
  const cpuDifficulty = settings.match.cpuDifficulty || 'medium';
  const localPlayerCount = device.isTouchDevice
    ? Math.min(2, settings.match.playerCount)
    : settings.match.playerCount;
  const totalFighters = isSolo ? 1 + cpuCount : localPlayerCount;
  const activePlayers = settings.playerSetups.slice(0, totalFighters);

  const goTo = (next: WizardStep) => {
    setDirection(next > step ? 1 : -1);
    setStep(next);
  };

  const setGameType = (type: 'solo' | 'local') => {
    onUpdateSettings({
      ...settings,
      match: {
        ...settings.match,
        gameModeType: type,
        playerCount: type === 'solo' ? 1 + cpuCount : localPlayerCount,
      },
    });
  };

  const setCpuCount = (n: number) => {
    onUpdateSettings({
      ...settings,
      match: { ...settings.match, cpuCount: n, playerCount: 1 + n },
    });
  };

  const setCpuDifficulty = (diff: 'easy' | 'medium' | 'hard') => {
    onUpdateSettings({
      ...settings,
      match: { ...settings.match, cpuDifficulty: diff },
    });
  };

  const setLocalPlayerCount = (n: number) => {
    onUpdateSettings({
      ...settings,
      match: { ...settings.match, playerCount: n },
    });
  };

  const setGameMode = (modeId: GameModeId) => {
    const preset = GAME_MODES[modeId].defaults;
    onUpdateSettings({
      ...settings,
      match: {
        ...settings.match,
        ...preset,
        mode: modeId,
        durationSeconds: settings.match.durationSeconds,
      },
    });
  };

  const setMap = (mapId: MapId | 'random') => {
    onUpdateSettings({
      ...settings,
      match: { ...settings.match, mapId },
    });
  };

  const updatePlayer = (
    idx: number,
    patch: Partial<(typeof settings.playerSetups)[number]>
  ) => {
    const nextSetups = settings.playerSetups.map((p, i) =>
      i === idx ? { ...p, ...patch } : p
    );
    onUpdateSettings({ ...settings, playerSetups: nextSetups });
  };

  const handleBack = () => {
    if (step === 1) {
      onBack();
    } else {
      goTo((step - 1) as WizardStep);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#0B0F17] text-slate-100 flex flex-col justify-between max-w-5xl mx-auto px-4 sm:px-8 py-4 sm:py-6">
      <MenuBackdrop />
      {/* Top Bar */}
      <div className="relative z-10 flex items-center justify-between border-b border-slate-800/80 pb-3">
        <button
          onClick={handleBack}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-slate-400 hover:text-slate-100 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{step === 1 ? 'Main Menu' : 'Back'}</span>
        </button>

        {/* Step Indicator */}
        <div className="flex items-center gap-1.5">
          {[1, 2, 3, 4, 5].map((s) => (
            <div
              key={s}
              className={`h-1.5 rounded-full transition-all ${
                s === step
                  ? 'w-7 bg-amber-400'
                  : s < step
                  ? 'w-3 bg-amber-500/50'
                  : 'w-3 bg-slate-800'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Sliding Rectangular Card Area */}
      <div className="relative z-10 flex-1 flex items-center justify-center py-4 overflow-hidden">
        <AnimatePresence mode="wait" custom={direction}>
          <motion.div
            key={step}
            custom={direction}
            initial={{ x: direction * 60, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: direction * -60, opacity: 0 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="w-full max-w-3xl bg-[#111724]/90 backdrop-blur-md border-2 border-violet-500/40 rounded-2xl p-5 sm:p-8 shadow-[0_0_70px_-15px_rgba(139,92,246,0.4)]"
          >
            {/* STEP 1: Game Mode */}
            {step === 1 && (
              <div className="space-y-6 text-center">
                <div>
                  <div className="text-xs font-mono uppercase tracking-widest text-amber-400 font-bold">
                    Step 1 of 4
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-100 mt-1">
                    Choose Game Mode
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <button
                    onClick={() => {
                      setPickedMode('CLASSIC');
                      setGameMode('CLASSIC');
                      goTo(2);
                    }}
                    className={`p-5 rounded-xl border-2 text-left transition-all cursor-pointer ${
                      pickedMode === 'CLASSIC'
                        ? 'bg-amber-500/15 border-amber-500 shadow-lg'
                        : 'bg-[#0B0F17] border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 text-amber-400 font-display font-bold text-lg">
                      <Flame className="w-5 h-5" />
                      <span>Classic</span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-400 mt-2">
                      Infinite respawns. Most kills when the timer runs out wins!
                    </p>
                  </button>

                  <button
                    onClick={() => {
                      setPickedMode('LAST_PLAYER_STANDING');
                      setGameMode('LAST_PLAYER_STANDING');
                      goTo(2);
                    }}
                    className={`p-5 rounded-xl border-2 text-left transition-all cursor-pointer ${
                      pickedMode === 'LAST_PLAYER_STANDING'
                        ? 'bg-rose-500/15 border-rose-500 shadow-lg'
                        : 'bg-[#0B0F17] border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 text-rose-400 font-display font-bold text-lg">
                      <Heart className="w-5 h-5" />
                      <span>Last One Standing</span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-400 mt-2">
                      3 hearts per fighter. No respawns—last survivor wins!
                    </p>
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2: Play in Person vs Robots */}
            {step === 2 && (
              <div className="space-y-6 text-center">
                <div>
                  <div className="text-xs font-mono uppercase tracking-widest text-amber-400 font-bold">
                    Step 2 of 4
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-100 mt-1">
                    How Are You Playing?
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <button
                    onClick={() => {
                      setPickedPlayType('local');
                      setGameType('local');
                      goTo(3);
                    }}
                    className={`p-5 rounded-xl border-2 text-left transition-all cursor-pointer ${
                      pickedPlayType === 'local'
                        ? 'bg-amber-500/15 border-amber-500 shadow-lg'
                        : 'bg-[#0B0F17] border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 text-amber-400 font-display font-bold text-lg">
                      <Users className="w-5 h-5" />
                      <span>Play in Person</span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-400 mt-2">
                      Battle friends on the same screen ({device.isTouchDevice ? '2 Players' : '2–4 Players'}).
                    </p>
                  </button>

                  <button
                    onClick={() => {
                      setPickedPlayType('solo');
                      setGameType('solo');
                      goTo(3);
                    }}
                    className={`p-5 rounded-xl border-2 text-left transition-all cursor-pointer ${
                      pickedPlayType === 'solo'
                        ? 'bg-sky-500/15 border-sky-500 shadow-lg'
                        : 'bg-[#0B0F17] border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 text-sky-400 font-display font-bold text-lg">
                      <Bot className="w-5 h-5" />
                      <span>vs Robots</span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-400 mt-2">
                      Play solo against 1–3 AI robots (Easy, Medium, or Hard).
                    </p>
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: Fighters, Names & Colors */}
            {step === 3 && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono uppercase tracking-widest text-amber-400 font-bold">
                      Step 3 of 4
                    </div>
                    <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-100">
                      {isSolo ? 'Choose Robots & Customize' : 'Choose Players & Customize'}
                    </h2>
                  </div>

                  {/* Count Selector */}
                  <div className="flex items-center gap-1.5 bg-[#0B0F17] p-1 rounded-lg border border-slate-800">
                    {isSolo
                      ? [1, 2, 3].map((n) => (
                          <button
                            key={n}
                            onClick={() => setCpuCount(n)}
                            className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer ${
                              cpuCount === n
                                ? 'bg-amber-500 text-slate-950 font-bold'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {n} {n === 1 ? 'Bot' : 'Bots'}
                          </button>
                        ))
                      : (device.isTouchDevice ? [2] : [2, 3, 4]).map((n) => (
                          <button
                            key={n}
                            onClick={() => setLocalPlayerCount(n)}
                            className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer ${
                              localPlayerCount === n
                                ? 'bg-amber-500 text-slate-950 font-bold'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {n} Players
                          </button>
                        ))}
                  </div>
                </div>

                {/* Bot Difficulty if Solo */}
                {isSolo && (
                  <div className="grid grid-cols-3 gap-2">
                    {(['easy', 'medium', 'hard'] as const).map((diff) => (
                      <button
                        key={diff}
                        onClick={() => setCpuDifficulty(diff)}
                        className={`py-1.5 px-3 rounded-lg border text-xs font-bold capitalize cursor-pointer ${
                          cpuDifficulty === diff
                            ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                            : 'bg-[#0B0F17] border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {diff} Bot
                      </button>
                    ))}
                  </div>
                )}

                {/* Fighter Cards (Rename & Color) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[46vh] overflow-y-auto pr-1">
                  {activePlayers.map((player, idx) => {
                    const isBot = isSolo && idx >= 1;
                    const colorObj =
                      PLAYER_COLORS.find((c) => c.id === player.colorId) || PLAYER_COLORS[idx];
                    const usedColors = new Set(
                      activePlayers.filter((_, i) => i !== idx).map((p) => p.colorId)
                    );
                    return (
                      <div
                        key={player.id}
                        className="bg-[#0B0F17] border border-slate-800 rounded-lg p-3 space-y-2"
                      >
                        <div className="flex items-center gap-2">
                          <div
                            className="w-6 h-6 rounded border-2 shrink-0"
                            style={{
                              backgroundColor: colorObj.hex,
                              borderColor: colorObj.lightHex,
                            }}
                          />
                          <input
                            type="text"
                            maxLength={14}
                            value={player.name}
                            onChange={(e) => updatePlayer(idx, { name: e.target.value })}
                            placeholder={isBot ? `Bot ${idx}` : `Player ${idx + 1}`}
                            className="flex-1 min-w-0 bg-[#111724] border border-slate-800 rounded px-2.5 py-1 text-xs font-semibold text-slate-100 focus:outline-none focus:border-amber-500"
                          />
                          {isBot && (
                            <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                              Bot
                            </span>
                          )}
                        </div>

                        {/* Color Swatches */}
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {PLAYER_COLORS.map((c) => {
                            const isSelected = player.colorId === c.id;
                            const isTaken = usedColors.has(c.id);
                            return (
                              <button
                                key={c.id}
                                onClick={() => {
                                  if (isTaken) {
                                    const otherIdx = activePlayers.findIndex(
                                      (p, i) => i !== idx && p.colorId === c.id
                                    );
                                    if (otherIdx !== -1) {
                                      const nextSetups = settings.playerSetups.map((p, i) => {
                                        if (i === idx) return { ...p, colorId: c.id };
                                        if (i === otherIdx)
                                          return { ...p, colorId: player.colorId };
                                        return p;
                                      });
                                      onUpdateSettings({ ...settings, playerSetups: nextSetups });
                                      return;
                                    }
                                  }
                                  updatePlayer(idx, { colorId: c.id });
                                }}
                                title={isTaken ? `${c.name} (click to swap)` : c.name}
                                className={`w-5 h-5 rounded border border-slate-500/60 transition-transform cursor-pointer ${
                                  isSelected
                                    ? 'ring-2 ring-white scale-110'
                                    : isTaken
                                    ? 'opacity-50 hover:opacity-100 hover:scale-105'
                                    : 'hover:scale-105'
                                }`}
                                style={{ backgroundColor: c.hex }}
                              />
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    onClick={() => goTo(4)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
                  >
                    <span>Next: Choose Map</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 4: Map Selection */}
            {step === 4 && (
              <div className="space-y-5">
                <div>
                  <div className="text-xs font-mono uppercase tracking-widest text-amber-400 font-bold">
                    Step 4 of 4
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-100">
                    Choose Arena Map
                  </h2>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <button
                    onClick={() => {
                      setPickedMap('random');
                      setMap('random');
                    }}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                      pickedMap === 'random'
                        ? 'bg-amber-500/15 border-amber-500'
                        : 'bg-[#0B0F17] border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-display font-bold text-sm text-amber-400">
                      <Shuffle className="w-4 h-4" />
                      <span>Random</span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">Surprise arena</div>
                  </button>

                  {MAP_LIST.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => {
                        setPickedMap(m.id);
                        setMap(m.id);
                      }}
                      className={`p-3 rounded-xl border text-left cursor-pointer transition-all space-y-2 ${
                        pickedMap === m.id
                          ? 'bg-amber-500/15 border-amber-500'
                          : 'bg-[#0B0F17] border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      {/* Colorful Mini Arena Preview */}
                      <svg
                        viewBox={`0 0 ${m.width} ${m.height}`}
                        className="w-full h-16 rounded border border-slate-700/80"
                        style={{
                          background: `linear-gradient(to bottom, ${m.bgTop}, ${m.bgBottom})`,
                        }}
                        preserveAspectRatio="xMidYMid meet"
                      >
                        {m.platforms.map((plat, idx) => (
                          <rect
                            key={idx}
                            x={plat.x}
                            y={plat.y}
                            width={plat.w}
                            height={plat.h}
                            fill={plat.kind === 'platform' ? m.oneWayColor : m.platformColor}
                            stroke={m.platformBorder}
                            strokeWidth={2}
                          />
                        ))}
                        {m.wormhole && (
                          <rect
                            x={m.wormhole.xStart}
                            y={m.height - 14}
                            width={m.wormhole.xEnd - m.wormhole.xStart}
                            height={14}
                            fill="#38BDF8"
                            opacity={0.85}
                          />
                        )}
                        {m.specialFeature === 'bounce_pad' && (
                          <rect
                            x={m.width / 2 - 40}
                            y={m.height - 34}
                            width={80}
                            height={12}
                            fill="#10B981"
                          />
                        )}
                        {m.specialFeature === 'moving_platform' && (
                          <rect
                            x={m.width * 0.35}
                            y={m.height * 0.52}
                            width={130}
                            height={16}
                            fill="#38BDF8"
                          />
                        )}
                        {m.specialFeature === 'portals' && (
                          <>
                            <circle cx={95} cy={m.height * 0.5} r={22} fill="none" stroke="#38BDF8" strokeWidth={5} />
                            <circle cx={m.width - 95} cy={m.height * 0.5} r={22} fill="none" stroke="#A78BFA" strokeWidth={5} />
                          </>
                        )}
                      </svg>
                      <div>
                        <div className="font-display font-bold text-sm text-slate-100">{m.name}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5 truncate">{m.subtitle}</div>
                      </div>
                    </button>
                  ))}
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    onClick={() => goTo(5)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
                  >
                    <span>Ready! View Controls</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 5: Creative Pre-Match Controls Screen */}
            {step === 5 && (
              <div className="space-y-6 text-center">
                <div>
                  <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-wide text-slate-100 uppercase">
                    Controls
                  </h2>
                  <p className="text-xs font-mono uppercase tracking-wider text-slate-400 mt-1">
                    {device.isTouchDevice
                      ? 'Use on-screen joystick & buttons'
                      : 'Each fighter uses their own keys'}
                  </p>
                </div>

                <div
                  className={`grid gap-4 justify-center ${
                    activePlayers.length === 2
                      ? 'grid-cols-2 max-w-md mx-auto'
                      : activePlayers.length === 3
                      ? 'grid-cols-3 max-w-2xl mx-auto'
                      : 'grid-cols-2 sm:grid-cols-4'
                  }`}
                >
                  {activePlayers.map((player, idx) => {
                    const isBot = isSolo && idx >= 1;
                    const colorObj =
                      PLAYER_COLORS.find((c) => c.id === player.colorId) || PLAYER_COLORS[idx];
                    return (
                      <div
                        key={player.id}
                        className="relative flex flex-col rounded-2xl border-2 bg-[#0B0F17]/90 pt-4 pb-5 px-3 shadow-lg"
                        style={{ borderColor: colorObj.hex }}
                      >
                        {/* Top Name Pill */}
                        <div
                          className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full text-[11px] font-display font-extrabold uppercase tracking-wide text-white shadow whitespace-nowrap"
                          style={{ backgroundColor: colorObj.hex }}
                        >
                          {player.name}
                        </div>

                        {/* Top Half: Square Character */}
                        <div className="flex items-center justify-center py-4">
                          <div
                            className="w-12 h-12 rounded-lg border-2 flex items-center justify-center gap-1.5 shadow-md"
                            style={{
                              backgroundColor: colorObj.hex,
                              borderColor: colorObj.lightHex,
                            }}
                          >
                            <span className="w-2 h-2 rounded-full bg-white" />
                            <span className="w-2 h-2 rounded-full bg-white" />
                          </div>
                        </div>

                        {/* Divider Line */}
                        <div
                          className="h-0.5 w-full opacity-60 my-2"
                          style={{ backgroundColor: colorObj.hex }}
                        />

                        {/* Bottom Half: Keycaps / Touch / Bot */}
                        <div className="flex-1 flex flex-col items-center justify-center py-2">
                          {isBot ? (
                            <div className="flex flex-col items-center gap-1 text-sky-300 font-mono text-xs">
                              <Bot className="w-6 h-6" />
                              <span className="font-bold uppercase">{cpuDifficulty} AI</span>
                            </div>
                          ) : device.isTouchDevice ? (
                            <div className="text-[11px] font-mono text-slate-300 space-y-1">
                              <div className="font-bold text-slate-100">Joystick + Jump</div>
                              <div className="text-amber-400 font-bold">Shoot Button</div>
                            </div>
                          ) : (
                            <div className="w-full space-y-1.5 font-mono text-[11px] font-bold text-white">
                              <div className="flex items-center justify-between gap-2 bg-[#111724] px-2 py-1 rounded border border-slate-800">
                                <span className="text-slate-400 font-normal">Jump</span>
                                <span
                                  className="px-2 py-0.5 rounded border border-white/70"
                                  style={{ backgroundColor: colorObj.hex }}
                                >
                                  {formatKeyCode(player.bindings.jump)}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2 bg-[#111724] px-2 py-1 rounded border border-slate-800">
                                <span className="text-slate-400 font-normal">Left / Right</span>
                                <span className="flex items-center gap-1">
                                  <span
                                    className="px-1.5 py-0.5 rounded border border-white/70"
                                    style={{ backgroundColor: colorObj.hex }}
                                  >
                                    {formatKeyCode(player.bindings.left)}
                                  </span>
                                  <span
                                    className="px-1.5 py-0.5 rounded border border-white/70"
                                    style={{ backgroundColor: colorObj.hex }}
                                  >
                                    {formatKeyCode(player.bindings.right)}
                                  </span>
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2 bg-[#111724] px-2 py-1 rounded border border-slate-800">
                                <span className="text-slate-400 font-normal">Shoot</span>
                                <span
                                  className="px-2 py-0.5 rounded border border-white/70"
                                  style={{ backgroundColor: colorObj.darkHex }}
                                >
                                  {formatKeyCode(player.bindings.shoot)}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Bottom CONTROL Pill */}
                        <div
                          className="absolute -bottom-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-widest text-white shadow"
                          style={{ backgroundColor: colorObj.hex }}
                        >
                          {isBot ? 'ROBOT' : 'CONTROL'}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-2">
                  <button
                    onClick={onStartMatch}
                    className="inline-flex items-center justify-center gap-2.5 px-12 py-3 rounded-xl bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 hover:from-amber-300 hover:to-rose-400 text-slate-950 font-display font-extrabold text-lg tracking-widest uppercase cursor-pointer shadow-xl shadow-rose-500/30 border-2 border-amber-300"
                  >
                    <Swords className="w-5 h-5" />
                    <span>START</span>
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};
