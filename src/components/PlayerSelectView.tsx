import React from 'react';
import { ArrowLeft, Bot, Clock, Flame, Heart, Play, Shuffle, Swords, Users } from 'lucide-react';
import { GAME_MODES, PLAYER_COLORS, formatKeyCode } from '../game/constants';
import { useDeviceInfo } from '../game/device';
import { MAP_LIST } from '../game/maps';
import { AppSettings, GameModeId, MapId } from '../game/types';

interface PlayerSelectViewProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onBack: () => void;
  onStartMatch: () => void;
}

export const PlayerSelectView: React.FC<PlayerSelectViewProps> = ({
  settings,
  onUpdateSettings,
  onBack,
  onStartMatch,
}) => {
  const device = useDeviceInfo();
  const isSolo = settings.match.gameModeType === 'solo';
  const cpuCount = settings.match.cpuCount ?? 1;
  const cpuDifficulty = settings.match.cpuDifficulty || 'medium';
  const localPlayerCount = device.isTouchDevice
    ? Math.min(2, settings.match.playerCount)
    : settings.match.playerCount;
  const activePlayers = settings.playerSetups.slice(0, localPlayerCount);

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
      match: {
        ...settings.match,
        cpuCount: n,
        playerCount: 1 + n,
      },
    });
  };

  const setCpuDifficulty = (diff: 'easy' | 'medium' | 'hard') => {
    onUpdateSettings({
      ...settings,
      match: {
        ...settings.match,
        cpuDifficulty: diff,
      },
    });
  };

  const setLocalPlayerCount = (n: number) => {
    onUpdateSettings({
      ...settings,
      match: {
        ...settings.match,
        playerCount: n,
      },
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

  const setDuration = (secs: number) => {
    onUpdateSettings({
      ...settings,
      match: {
        ...settings.match,
        durationSeconds: Math.max(20, Math.min(240, secs)),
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

  // Human-readable match configuration summary
  const currentMap =
    settings.match.mapId === 'random'
      ? 'Random Arena'
      : MAP_LIST.find((m) => m.id === settings.match.mapId)?.name || 'Classic';

  const modeLabel =
    settings.match.mode === 'LAST_PLAYER_STANDING' ? 'Last One Standing' : 'Classic Arena';

  const opponentSummary = isSolo
    ? `${cpuCount} ${cpuCount === 1 ? 'Bot' : 'Bots'} (${cpuDifficulty})`
    : `${localPlayerCount} Local Players`;

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex flex-col justify-between max-w-6xl mx-auto px-6 sm:px-10 py-6 sm:py-8 space-y-6">
      {/* Top Bar */}
      <div className="flex items-center justify-between border-b border-slate-800/80 pb-4">
        <div>
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors cursor-pointer mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Main Menu</span>
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-100 tracking-tight">
            Match Setup
          </h1>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="flex items-center p-1 bg-[#111724] border border-slate-800 rounded-lg">
          <button
            onClick={() => setGameType('solo')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
              isSolo
                ? 'bg-amber-500 text-slate-950 shadow-sm font-bold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Bot className="w-4 h-4" />
            <span>Solo vs Bots</span>
          </button>
          <button
            onClick={() => setGameType('local')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
              !isSolo
                ? 'bg-amber-500 text-slate-950 shadow-sm font-bold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Play in Person</span>
          </button>
        </div>
      </div>

      {/* Main Setup Cards Container */}
      <div className="space-y-4">
        {/* Step 1: Opponents & Fighter Setup */}
        {isSolo ? (
          <div className="bg-[#111724] border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-wider text-amber-400 font-bold">
                1. Computer Opponents
              </span>
              <span className="text-xs text-slate-400 font-mono">
                {1 + cpuCount} Fighters in Arena
              </span>
            </div>

            {/* Bot Count Selector */}
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { count: 1, label: '1 Bot', sub: '1v1 Duel' },
                { count: 2, label: '2 Bots', sub: '3-Way Battle' },
                { count: 3, label: '3 Bots', sub: '4-Player Chaos' },
              ].map((opt) => (
                <button
                  key={opt.count}
                  onClick={() => setCpuCount(opt.count)}
                  className={`py-2.5 px-3 rounded-lg border text-center transition-all cursor-pointer ${
                    cpuCount === opt.count
                      ? 'bg-amber-500/15 border-amber-500 text-amber-300 shadow-sm'
                      : 'bg-[#0B0F17] border-slate-800/90 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="font-display font-bold text-sm text-slate-100">{opt.label}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{opt.sub}</div>
                </button>
              ))}
            </div>

            {/* Bot Difficulty Selector */}
            <div className="pt-2">
              <div className="text-xs font-mono uppercase tracking-wider text-slate-400 mb-2">
                Bot Difficulty
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { id: 'easy' as const, label: 'Easy', desc: 'Slower pace, no dodging' },
                  { id: 'medium' as const, label: 'Medium', desc: 'Balanced aim & dodging' },
                  { id: 'hard' as const, label: 'Hard', desc: 'Fast reflexes & aggressive' },
                ].map((diff) => (
                  <button
                    key={diff.id}
                    onClick={() => setCpuDifficulty(diff.id)}
                    className={`py-2 px-3 rounded-lg border text-center transition-all cursor-pointer ${
                      cpuDifficulty === diff.id
                        ? 'bg-amber-500/15 border-amber-500 text-amber-300 shadow-sm font-semibold'
                        : 'bg-[#0B0F17] border-slate-800/90 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <div className="font-display text-xs font-bold capitalize text-slate-100">
                      {diff.label}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{diff.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Player 1 Fighter Customizer */}
            <div className="pt-3 border-t border-slate-800/80">
              <div className="text-xs font-mono uppercase tracking-wider text-slate-400 mb-2">
                Your Fighter (Player 1)
              </div>
              {(() => {
                const p1 = settings.playerSetups[0];
                const colorObj =
                  PLAYER_COLORS.find((c) => c.id === p1.colorId) || PLAYER_COLORS[0];
                return (
                  <div className="bg-[#0B0F17] border border-slate-800 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="w-7 h-7 rounded flex items-center justify-center font-mono font-bold text-xs text-slate-950 shrink-0"
                        style={{ backgroundColor: colorObj.hex }}
                      >
                        P1
                      </div>
                      <input
                        type="text"
                        maxLength={12}
                        value={p1.name}
                        onChange={(e) => updatePlayer(0, { name: e.target.value || 'Player 1' })}
                        className="bg-[#111724] border border-slate-700/80 rounded px-2.5 py-1 text-xs font-semibold text-slate-100 w-32 focus:outline-none focus:border-amber-500"
                        aria-label="Your fighter name"
                      />
                    </div>

                    {/* Color Swatches */}
                    <div className="flex items-center gap-1.5">
                      {PLAYER_COLORS.map((c) => (
                        <button
                          key={c.id}
                          onClick={() => updatePlayer(0, { colorId: c.id })}
                          title={c.name}
                          className={`w-4 h-4 rounded cursor-pointer transition-transform ${
                            p1.colorId === c.id
                              ? 'ring-2 ring-white scale-110'
                              : 'hover:scale-105 opacity-80'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      ))}
                    </div>

                    {/* Clean Controls Reminder */}
                    <div className="text-[11px] font-mono text-slate-400 flex items-center gap-2">
                      {device.isTouchDevice ? (
                        <span>Joystick: Move &amp; Jump Up · Buttons: Jump &amp; Shoot</span>
                      ) : (
                        <>
                          <span>{formatKeyCode(p1.bindings.left)}/{formatKeyCode(p1.bindings.right)} Move</span>
                          <span>·</span>
                          <span>{formatKeyCode(p1.bindings.jump)} Jump</span>
                          <span>·</span>
                          <span className="text-amber-400 font-bold">{formatKeyCode(p1.bindings.shoot)} Shoot</span>
                        </>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        ) : (
          /* Local Multiplayer Party Setup */
          <div className="bg-[#111724] border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-wider text-amber-400 font-bold">
                1. Local Fighters
              </span>
              <div className="flex items-center gap-1.5 bg-[#0B0F17] p-1 rounded-lg border border-slate-800">
                {(device.isTouchDevice ? [2] : [2, 3, 4]).map((n) => (
                  <button
                    key={n}
                    onClick={() => setLocalPlayerCount(n)}
                    className={`px-3 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                      localPlayerCount === n
                        ? 'bg-amber-500 text-slate-950 font-bold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {n} Players{device.isTouchDevice ? ' (Max on Touch)' : ''}
                  </button>
                ))}
              </div>
            </div>

            {/* Player Roster Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activePlayers.map((player, idx) => {
                const colorObj =
                  PLAYER_COLORS.find((c) => c.id === player.colorId) || PLAYER_COLORS[idx];
                const usedColors = new Set(
                  activePlayers.filter((_, i) => i !== idx).map((p) => p.colorId)
                );
                return (
                  <div
                    key={player.id}
                    className="bg-[#0B0F17] border border-slate-800 rounded-lg p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div
                          className="w-6 h-6 rounded flex items-center justify-center font-mono font-bold text-xs text-slate-950 shrink-0"
                          style={{ backgroundColor: colorObj.hex }}
                        >
                          P{player.id}
                        </div>
                        <input
                          type="text"
                          maxLength={10}
                          value={player.name}
                          onChange={(e) =>
                            updatePlayer(idx, { name: e.target.value || `P${player.id}` })
                          }
                          className="bg-[#111724] border border-slate-700/80 rounded px-2 py-0.5 text-xs font-semibold text-slate-100 w-28 focus:outline-none focus:border-amber-500"
                          aria-label={`Player ${player.id} name`}
                        />
                      </div>

                      <div className="flex items-center gap-1">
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
                                      if (i === otherIdx) return { ...p, colorId: player.colorId };
                                      return p;
                                    });
                                    onUpdateSettings({ ...settings, playerSetups: nextSetups });
                                    return;
                                  }
                                }
                                updatePlayer(idx, { colorId: c.id });
                              }}
                              title={isTaken ? `${c.name} (click to swap)` : c.name}
                              className={`w-4 h-4 rounded border border-slate-500/60 transition-transform cursor-pointer ${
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

                    {/* Controls Display */}
                    <div className="text-[11px] font-mono text-slate-400 flex items-center justify-between bg-[#111724] px-2.5 py-1.5 rounded border border-slate-800/80">
                      {device.isTouchDevice ? (
                        <span>Touch: Joystick + Jump &amp; Shoot Buttons</span>
                      ) : (
                        <>
                          <span>{formatKeyCode(player.bindings.left)}/{formatKeyCode(player.bindings.right)} Move</span>
                          <span>·</span>
                          <span>{formatKeyCode(player.bindings.jump)} Jump</span>
                          <span>·</span>
                          <span className="text-amber-400 font-bold">{formatKeyCode(player.bindings.shoot)} Fire</span>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Step 2: Battle Mode & Duration (Side by Side) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Battle Mode Card */}
          <div className="bg-[#111724] border border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-wider text-amber-400 font-bold">
                2. Game Mode
              </span>
              <Swords className="w-4 h-4 text-slate-400" />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => setGameMode('CLASSIC')}
                className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                  settings.match.mode === 'CLASSIC'
                    ? 'bg-amber-500/15 border-amber-500 text-amber-300 shadow-sm'
                    : 'bg-[#0B0F17] border-slate-800/90 text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-1.5 font-display font-bold text-sm text-slate-100">
                  <Flame className="w-3.5 h-3.5 text-amber-400" />
                  <span>Classic</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-1 leading-snug">
                  Infinite respawns. Most kills when timer runs out wins!
                </div>
              </button>

              <button
                onClick={() => setGameMode('LAST_PLAYER_STANDING')}
                className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                  settings.match.mode === 'LAST_PLAYER_STANDING'
                    ? 'bg-amber-500/15 border-amber-500 text-amber-300 shadow-sm'
                    : 'bg-[#0B0F17] border-slate-800/90 text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-1.5 font-display font-bold text-sm text-slate-100">
                  <Heart className="w-3.5 h-3.5 text-rose-400" />
                  <span>Last Standing</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-1 leading-snug">
                  3 hearts / lives. No respawns. Last survivor wins!
                </div>
              </button>
            </div>
          </div>

          {/* Match Duration Card */}
          <div className="bg-[#111724] border border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-wider text-amber-400 font-bold">
                3. Match Duration
              </span>
              <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-amber-400">
                <Clock className="w-3.5 h-3.5" />
                <span>
                  {settings.match.durationSeconds}s ({Math.floor(settings.match.durationSeconds / 60)}m{' '}
                  {settings.match.durationSeconds % 60}s)
                </span>
              </div>
            </div>

            {/* Quick Chips */}
            <div className="grid grid-cols-4 gap-2">
              {[
                { sec: 60, label: '60s' },
                { sec: 90, label: '90s' },
                { sec: 120, label: '120s' },
                { sec: 180, label: '180s' },
              ].map((item) => (
                <button
                  key={item.sec}
                  onClick={() => setDuration(item.sec)}
                  className={`py-2 rounded-lg text-xs font-mono font-semibold transition-colors cursor-pointer text-center ${
                    settings.match.durationSeconds === item.sec
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                      : 'bg-[#0B0F17] text-slate-400 hover:text-slate-200 border border-slate-800/80'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Duration Slider */}
            <input
              type="range"
              min={30}
              max={240}
              step={10}
              value={settings.match.durationSeconds}
              onChange={(e) => setDuration(Number(e.target.value))}
              className="w-full accent-amber-500 cursor-pointer mt-1"
              aria-label="Match duration in seconds"
            />
          </div>
        </div>

        {/* Step 3: Arena Map Selector */}
        <div className="bg-[#111724] border border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase tracking-wider text-amber-400 font-bold">
              4. Arena Battlefield
            </span>
            <span className="text-xs font-mono text-slate-400">{currentMap}</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
            <button
              onClick={() => setMap('random')}
              className={`p-2.5 rounded-lg border text-center transition-all cursor-pointer ${
                settings.match.mapId === 'random'
                  ? 'bg-amber-500/15 border-amber-500 text-amber-300 shadow-sm font-semibold'
                  : 'bg-[#0B0F17] border-slate-800/90 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              }`}
            >
              <div className="flex items-center justify-center gap-1.5 text-xs font-bold">
                <Shuffle className="w-3 h-3 text-amber-400" />
                <span>Random</span>
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">Surprise Arena</div>
            </button>

            {MAP_LIST.map((m) => (
              <button
                key={m.id}
                onClick={() => setMap(m.id)}
                className={`p-2.5 rounded-lg border text-center transition-all cursor-pointer ${
                  settings.match.mapId === m.id
                    ? 'bg-amber-500/15 border-amber-500 text-amber-300 shadow-sm font-semibold'
                    : 'bg-[#0B0F17] border-slate-800/90 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <div className="text-xs font-bold text-slate-100 truncate">{m.name}</div>
                <div className="text-[10px] text-slate-500 mt-0.5 truncate">
                  {m.id === 'classic' && 'Wormhole Core'}
                  {m.id === 'tower' && 'Vertical Spire'}
                  {m.id === 'chaos' && 'Multi-Deck'}
                  {m.id === 'bridge' && 'Dual Bridges'}
                  {m.id === 'mini' && 'Duel Pit'}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Clean Bottom Launch Bar */}
      <div className="border-t border-slate-800/80 pt-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        {/* Match Configuration Quick Summary */}
        <div className="text-xs text-slate-400 font-mono text-center sm:text-left">
          <span className="text-amber-400 font-semibold">{opponentSummary}</span>
          <span className="mx-1.5 text-slate-600">·</span>
          <span>{modeLabel}</span>
          <span className="mx-1.5 text-slate-600">·</span>
          <span>{settings.match.durationSeconds}s</span>
          <span className="mx-1.5 text-slate-600">·</span>
          <span className="text-slate-300">{currentMap}</span>
        </div>

        {/* Primary CTA */}
        <button
          onClick={onStartMatch}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-8 py-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-extrabold text-base tracking-wide transition-all cursor-pointer shadow-xl shadow-amber-500/20 active:scale-98"
        >
          <Play className="w-5 h-5 fill-current" />
          <span>START BATTLE</span>
        </button>
      </div>
    </div>
  );
};
