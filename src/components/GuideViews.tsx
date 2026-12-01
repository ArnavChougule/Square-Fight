import React from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  DEFAULT_PLAYER_SETUPS,
  EQUIPMENT_LEVELS,
  formatKeyCode,
} from '../game/constants';
import { useDeviceInfo } from '../game/device';
import { EquipmentLevel } from '../game/types';
import { EquipmentIcon } from './EquipmentIcon';

interface SubViewProps {
  onBack: () => void;
}

export const HowToPlayView: React.FC<SubViewProps> = ({ onBack }) => {
  const levels: EquipmentLevel[] = [1, 2, 3, 4, 5, 6, 7];
  const device = useDeviceInfo();

  return (
    <div className="max-w-5xl mx-auto px-6 py-8 space-y-8">
      <div className="border-b border-slate-800 pb-5">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-200 mb-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
        <h1 className="font-display text-3xl font-bold text-slate-100">How to Play</h1>
        <p className="text-sm text-slate-400 mt-1">
          Collect glowing crates to upgrade your equipment from Level 1 to Level 5—stay active or
          your gear decays back down.
        </p>
      </div>

      {/* 3 Simple Rules */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
        <div className="bg-[#111724] border border-slate-800 rounded-lg p-4">
          <div className="font-display font-bold text-amber-400">1. Grab Crates</div>
          <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
            Glowing crates spawn across the arena. Touch a crate to immediately advance your
            equipment by +1 level and reset your decay timer.
          </p>
        </div>
        <div className="bg-[#111724] border border-slate-800 rounded-lg p-4">
          <div className="font-display font-bold text-rose-400">2. Avoid Inactivity Decay</div>
          <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
            If you fail to collect a crate before your timer runs out, your equipment downgrades by
            one level (never below Level 1).
          </p>
        </div>
        <div className="bg-[#111724] border border-slate-800 rounded-lg p-4">
          <div className="font-display font-bold text-sky-400">3. Manage Charges</div>
          <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
            Higher-level gear uses limited energy charges. When spent, wait briefly for the recharge
            bar to refill before firing again.
          </p>
        </div>
      </section>

      {/* Equipment Progression */}
      <section className="space-y-3">
        <h2 className="font-display text-xl font-bold text-slate-100">
          Equipment Progression (Levels 1–5)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {levels.map((lvl) => {
            const eq = EQUIPMENT_LEVELS[lvl];
            return (
              <div
                key={lvl}
                className="bg-[#111724] border border-slate-800 rounded-lg p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <EquipmentIcon level={lvl} color={eq.color} size={22} />
                    <span className="font-display font-bold text-sm" style={{ color: eq.color }}>
                      LVL {lvl} · {eq.name}
                    </span>
                  </div>
                </div>
                <div className="text-[11px] font-mono text-slate-300">{eq.behaviorLabel}</div>
                <p className="text-xs text-slate-400 leading-relaxed">{eq.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Default Controls */}
      <section className="space-y-3">
        <h2 className="font-display text-xl font-bold text-slate-100">
          {device.isTouchDevice ? 'Touchscreen Controls' : 'Keyboard Controls'}
        </h2>
        {device.isTouchDevice ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="bg-[#111724] border border-slate-800 rounded-lg p-4 space-y-1.5">
              <div className="font-display font-bold text-slate-100">Left Joystick</div>
              <p className="text-slate-400 leading-relaxed">
                Drag left or right to run. Push down to drop through one-way platforms.
              </p>
            </div>
            <div className="bg-[#111724] border border-slate-800 rounded-lg p-4 space-y-1.5">
              <div className="font-display font-bold text-sky-400">Jump Button</div>
              <p className="text-slate-400 leading-relaxed">
                Tap Jump on the right side to leap onto platforms or dodge incoming shots.
              </p>
            </div>
            <div className="bg-[#111724] border border-slate-800 rounded-lg p-4 space-y-1.5">
              <div className="font-display font-bold text-amber-400">Shoot Button</div>
              <p className="text-slate-400 leading-relaxed">
                Tap or hold Shoot to fire continuously. Play in landscape mode for the best view.
              </p>
            </div>
          </div>
        ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {DEFAULT_PLAYER_SETUPS.map((p) => (
            <div
              key={p.id}
              className="bg-[#111724] border border-slate-800 rounded-lg p-4 text-xs font-mono space-y-1.5"
            >
              <div className="font-display text-sm font-bold text-amber-400 mb-2">
                Player {p.id}
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Move</span>
                <span>
                  {formatKeyCode(p.bindings.left)} / {formatKeyCode(p.bindings.right)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Jump / Drop</span>
                <span>
                  {formatKeyCode(p.bindings.jump)} / {formatKeyCode(p.bindings.down)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Shoot</span>
                <span className="text-slate-100 font-bold">{formatKeyCode(p.bindings.shoot)}</span>
              </div>
            </div>
          ))}
        </div>
        )}
      </section>
    </div>
  );
};
