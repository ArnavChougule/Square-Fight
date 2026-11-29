import React, { useEffect, useState } from 'react';
import { ArrowLeft, ChevronDown, Keyboard, ShieldAlert, X } from 'lucide-react';
import { GAME_MODES, formatKeyCode } from '../game/constants';
import { AppSettings, GameModeId } from '../game/types';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onResetAll: () => void;
  onBack: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
  onBack,
}) => {
  const [showLastStandingDialog, setShowLastStandingDialog] = useState(false);
  const [showKeyBindings, setShowKeyBindings] = useState(false);
  const [listeningFor, setListeningFor] = useState<{
    playerIdx: number;
    action: 'left' | 'right' | 'jump' | 'shoot';
  } | null>(null);

  useEffect(() => {
    if (!listeningFor) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code !== 'Escape') {
        const nextSetups = settings.playerSetups.map((ps, idx) =>
          idx === listeningFor.playerIdx
            ? { ...ps, bindings: { ...ps.bindings, [listeningFor.action]: e.code } }
            : ps
        );
        onUpdateSettings({ ...settings, playerSetups: nextSetups });
      }
      setListeningFor(null);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [listeningFor, settings, onUpdateSettings]);

  useEffect(() => {
    if (!showLastStandingDialog) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        setShowLastStandingDialog(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showLastStandingDialog]);

  const setMode = (modeId: GameModeId) => {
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
    if (modeId === 'LAST_PLAYER_STANDING') {
      setShowLastStandingDialog(true);
    }
  };

  const activeMode = GAME_MODES[settings.match.mode];

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-[#111724] border border-slate-800 rounded-xl p-7 space-y-6 shadow-2xl">
        <div className="border-b border-slate-800 pb-4">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-200 mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <h1 className="font-display text-3xl font-bold text-slate-100">Settings</h1>
        </div>

        {/* Game Mode */}
        <div className="space-y-2">
          <div className="text-xs font-medium text-slate-400">Game Mode</div>
          <div className="grid grid-cols-2 gap-1.5 bg-[#0B0F17] p-1 rounded-lg border border-slate-800">
            {(['CLASSIC', 'LAST_PLAYER_STANDING'] as GameModeId[]).map((id) => (
              <button
                key={id}
                onClick={() => setMode(id)}
                className={`py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  settings.match.mode === id
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {GAME_MODES[id].name}
              </button>
            ))}
          </div>
          <p className="text-xs text-slate-400">{activeMode.rulesSummary}</p>
        </div>

        {/* Match Duration Timer (20s minimum) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-400">Match Duration</span>
            <span className="font-mono font-bold text-sm text-amber-400">
              {settings.match.durationSeconds}s
            </span>
          </div>
          <input
            type="range"
            min={20}
            max={240}
            step={10}
            value={Math.max(20, settings.match.durationSeconds)}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                match: { ...settings.match, durationSeconds: Number(e.target.value) },
              })
            }
            className="w-full accent-amber-500 cursor-pointer"
          />
          <div className="flex justify-between text-[11px] font-mono text-slate-500">
            <span>20s</span>
            <span>60s</span>
            <span>90s</span>
            <span>150s</span>
            <span>240s</span>
          </div>
        </div>
      </div>

      {/* Last One Standing Mode Confirmation Dialog */}
      {/* Collapsible Advanced Key Bindings */}
      <section className="bg-[#111724] border border-slate-800/80 rounded-lg overflow-hidden">
        <button
          type="button"
          onClick={() => setShowKeyBindings((prev) => !prev)}
          className="w-full flex items-center justify-between px-4 py-3 text-xs font-mono text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-amber-400/80" />
            <span>Advanced: Keyboard &amp; Arrow Key Bindings</span>
          </span>
          <ChevronDown
            className={`w-4 h-4 transition-transform ${showKeyBindings ? 'rotate-180' : ''}`}
          />
        </button>

        {showKeyBindings && (
          <div className="px-4 pb-4 pt-2 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {settings.playerSetups.map((ps, idx) => (
              <div
                key={ps.id}
                className="bg-[#0B0F17] border border-slate-800 rounded-md p-3 space-y-2"
              >
                <div className="text-xs font-bold text-slate-200">{ps.name}</div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono">
                  {(['left', 'right', 'jump', 'shoot'] as const).map((action) => {
                    const isListening =
                      listeningFor?.playerIdx === idx && listeningFor?.action === action;
                    return (
                      <button
                        key={action}
                        type="button"
                        onClick={() => setListeningFor({ playerIdx: idx, action })}
                        className={`flex items-center justify-between px-2 py-1.5 rounded border cursor-pointer transition-colors ${
                          isListening
                            ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                            : 'border-slate-800 bg-[#111724] text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <span className="capitalize text-slate-400">{action}:</span>
                        <span className="font-bold">
                          {isListening ? 'Press key...' : formatKeyCode(ps.bindings[action])}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {showLastStandingDialog && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowLastStandingDialog(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="los-dialog-title"
        >
          <div
            className="w-full max-w-sm bg-[#111724] border border-amber-500/50 rounded-xl p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <h2
                    id="los-dialog-title"
                    className="font-display text-xl font-bold text-slate-100"
                  >
                    Last One Standing
                  </h2>
                  <span className="text-[11px] font-mono text-amber-400 uppercase tracking-wider">
                    Mode Selected
                  </span>
                </div>
              </div>
              <button
                onClick={() => setShowLastStandingDialog(false)}
                aria-label="Close dialog"
                className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">
              You have selected <strong className="text-slate-100">Last One Standing</strong> mode.
              Each player starts with <strong className="text-amber-400">3 lives</strong>—eliminate
              rivals and be the last player standing before time runs out to win.
            </p>

            <button
              onClick={() => setShowLastStandingDialog(false)}
              className="w-full py-2.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
