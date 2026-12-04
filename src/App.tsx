import { useCallback, useEffect, useState } from 'react';
import { HelpCircle, Maximize2, Minimize2, Play, Settings } from 'lucide-react';
import { soundEngine } from './game/audio';
import { loadSettings, resetSettingsStorage, saveSettings } from './game/storage';
import { AppSettings, MatchResult, ScreenState } from './game/types';
import { GameView } from './components/GameView';
import { PlayerSelectView } from './components/PlayerSelectView';
import { EndScreenView } from './components/EndScreenView';
import { SettingsView } from './components/SettingsView';
import { HowToPlayView } from './components/GuideViews';
import { CreatorCredit } from './components/CreatorCredit';
import { MenuBackdrop } from './components/MenuBackdrop';

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [screen, setScreen] = useState<ScreenState>('MAIN_MENU');
  const [matchKey, setMatchKey] = useState(1);
  const [lastResult, setLastResult] = useState<MatchResult | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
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
  }, []);

  const updateSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
    soundEngine.updateSettings(next.audio);
  }, []);

  const handleResetAll = useCallback(() => {
    const fresh = resetSettingsStorage();
    setSettings(fresh);
    soundEngine.updateSettings(fresh.audio);
  }, []);

  const launchMatch = useCallback(() => {
    soundEngine.unlock();
    setMatchKey((k) => k + 1);
    setScreen('PLAYING');
  }, []);

  const handleMatchEnd = useCallback((result: MatchResult) => {
    setLastResult(result);
    setScreen('END_SCREEN');
  }, []);

  if (screen === 'PLAYING') {
    return (
      <GameView
        settings={settings}
        matchKey={matchKey}
        onUpdateSettings={updateSettings}
        onMatchEnd={handleMatchEnd}
        onRestartMatch={launchMatch}
        onExitToMenu={() => setScreen('MAIN_MENU')}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex flex-col relative pb-8">
      {screen !== 'SETTINGS' && (
        <div className="fixed top-3 right-3 z-40 flex items-center gap-2">
          <button
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#111724]/90 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 shadow-lg cursor-pointer transition-colors"
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5 text-sky-400" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5 text-sky-400" />
            )}
            <span className="hidden sm:inline">{isFullscreen ? 'Exit' : 'Fullscreen'}</span>
          </button>
          <button
            onClick={() => setScreen('SETTINGS')}
            title="Settings"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111724]/90 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 shadow-lg cursor-pointer transition-colors"
          >
            <Settings className="w-3.5 h-3.5 text-amber-400" />
            <span>Settings</span>
          </button>
        </div>
      )}
      {screen === 'MAIN_MENU' && (
        <main className="relative flex-1 flex items-center justify-center p-6">
          <MenuBackdrop />
          <div className="relative z-10 w-full max-w-md bg-[#111724]/90 backdrop-blur-md border-2 border-amber-500/40 rounded-2xl p-8 text-center space-y-7 shadow-[0_0_70px_-15px_rgba(236,72,153,0.4)]">
            <div className="flex items-center justify-center">
              <span className="font-mono text-xs bg-gradient-to-r from-sky-400 via-amber-400 to-rose-400 bg-clip-text text-transparent font-extrabold uppercase tracking-widest">
                Solo vs Computer &amp; Local Battles
              </span>
            </div>

            <div>
              <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-100">
                SQUARE{' '}
                <span className="bg-gradient-to-r from-amber-400 via-rose-400 to-violet-400 bg-clip-text text-transparent">
                  FIGHT
                </span>
              </h1>
              <p className="text-sm text-slate-400 mt-2.5 leading-relaxed">
                High-octane 2D kinetic platform combat. Evolve your weapons with dynamic crates, outlast rival fighters, and battle AI bots or friends.
              </p>
            </div>

            {/* Large PLAY Button */}
            <button
              onClick={() => setScreen('PLAYER_SELECT')}
              className="w-full flex items-center justify-center gap-2.5 py-4 rounded-xl bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 hover:from-amber-300 hover:to-rose-400 text-slate-950 font-display font-extrabold text-xl tracking-wide transition-all cursor-pointer shadow-xl shadow-rose-500/25"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>PLAY</span>
            </button>

            {/* How to Play & Settings Options */}
            <div className="flex items-center justify-center gap-6">
              <button
                onClick={() => setScreen('HOW_TO_PLAY')}
                className="inline-flex items-center justify-center gap-2 text-sm font-medium text-slate-400 hover:text-slate-100 transition-colors cursor-pointer"
              >
                <HelpCircle className="w-4 h-4" />
                <span>How to Play</span>
              </button>

              <button
                onClick={() => setScreen('SETTINGS')}
                className="inline-flex items-center justify-center gap-2 text-sm font-medium text-slate-400 hover:text-slate-100 transition-colors cursor-pointer"
              >
                <Settings className="w-4 h-4" />
                <span>Settings</span>
              </button>
            </div>
          </div>
        </main>
      )}

      {screen === 'PLAYER_SELECT' && (
        <PlayerSelectView
          settings={settings}
          onUpdateSettings={updateSettings}
          onBack={() => setScreen('MAIN_MENU')}
          onStartMatch={launchMatch}
        />
      )}

      {screen === 'END_SCREEN' && lastResult && (
        <EndScreenView
          result={lastResult}
          onRematch={launchMatch}
          onReturnMenu={() => setScreen('MAIN_MENU')}
        />
      )}

      {screen === 'SETTINGS' && (
        <SettingsView
          settings={settings}
          onUpdateSettings={updateSettings}
          onResetAll={handleResetAll}
          onBack={() => setScreen('MAIN_MENU')}
        />
      )}

      {screen === 'HOW_TO_PLAY' && <HowToPlayView onBack={() => setScreen('MAIN_MENU')} />}

      <CreatorCredit className="fixed bottom-2.5 right-3.5 z-50" />
    </div>
  );
}
