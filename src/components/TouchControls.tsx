import React, { useEffect, useRef } from 'react';
import { Crosshair, ArrowUp } from 'lucide-react';
import { InputManager } from '../game/input';
import { PlayerSetup } from '../game/types';

interface TouchControlsProps {
  inputManager: InputManager;
  bindings: PlayerSetup['bindings'];
  p2Bindings?: PlayerSetup['bindings'];
  disabled?: boolean;
}

interface PadProps {
  inputManager: InputManager;
  bindings: PlayerSetup['bindings'];
  disabled: boolean;
  compact?: boolean;
  label?: string;
  accent?: 'sky' | 'rose';
}

const hapticTap = () => {
  try {
    navigator.vibrate?.(8);
  } catch {
    // ignore if unsupported
  }
};

const JoystickPad: React.FC<PadProps> = ({
  inputManager,
  bindings,
  disabled,
  compact = false,
  label,
  accent = 'sky',
}) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const originRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const release = () => {
    pointerIdRef.current = null;
    inputManager.setVirtualKey(bindings.left, false);
    inputManager.setVirtualKey(bindings.right, false);
    inputManager.setVirtualKey(bindings.jump, false);
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate3d(0px, 0px, 0)';
    }
  };

  useEffect(() => {
    if (disabled) release();
  }, [disabled]);

  useEffect(() => {
    const onBlur = () => release();
    const onVis = () => {
      if (document.hidden) release();
    };
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVis);
      release();
    };
  }, [bindings]);

  const updateStick = (clientX: number, clientY: number) => {
    const maxRadius = compact ? 30 : 42;
    const dx = clientX - originRef.current.x;
    const dy = clientY - originRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxRadius);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;

    if (knobRef.current) {
      knobRef.current.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0)`;
    }

    const deadzone = compact ? 9 : 12;
    const jumpThreshold = compact ? -18 : -22;
    inputManager.setVirtualKey(bindings.left, dx < -deadzone);
    inputManager.setVirtualKey(bindings.right, dx > deadzone);
    inputManager.setVirtualKey(bindings.jump, dy < jumpThreshold);
  };

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || pointerIdRef.current !== null) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerIdRef.current = e.pointerId;
    const rect = baseRef.current?.getBoundingClientRect();
    originRef.current = rect
      ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
      : { x: e.clientX, y: e.clientY };
    updateStick(e.clientX, e.clientY);
  };

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    updateStick(e.clientX, e.clientY);
  };

  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    release();
  };

  const borderClass = accent === 'rose' ? 'border-rose-400/45' : 'border-sky-400/45';
  const knobClass = accent === 'rose' ? 'border-rose-200/80 bg-rose-400/30' : 'border-sky-200/80 bg-sky-400/30';

  return (
    <div
      ref={baseRef}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      className={`pointer-events-auto relative flex items-center justify-center rounded-full border-2 ${borderClass} bg-slate-900/50 backdrop-blur-sm shadow-lg ${
        compact ? 'h-20 w-20 sm:h-24 sm:w-24' : 'h-28 w-28 sm:h-32 sm:w-32'
      }`}
      aria-label={label ? `${label} Joystick` : 'Movement Joystick'}
    >
      {label && (
        <span className="pointer-events-none absolute -top-5 text-[10px] font-mono font-bold uppercase tracking-wider text-slate-300">
          {label}
        </span>
      )}
      <div className="pointer-events-none absolute inset-3 rounded-full border border-slate-500/20" />
      <div
        ref={knobRef}
        className={`pointer-events-none rounded-full border-2 ${knobClass} shadow-md transition-transform duration-75 will-change-transform ${
          compact ? 'h-9 w-9 sm:h-11 sm:w-11' : 'h-12 w-12 sm:h-14 sm:w-14'
        }`}
      />
    </div>
  );
};

const ActionButtons: React.FC<PadProps> = ({
  inputManager,
  bindings,
  disabled,
  compact = false,
}) => {
  const jumpBtnRef = useRef<HTMLButtonElement | null>(null);
  const shootBtnRef = useRef<HTMLButtonElement | null>(null);
  const jumpPointerId = useRef<number | null>(null);
  const shootPointerId = useRef<number | null>(null);

  const release = () => {
    jumpPointerId.current = null;
    shootPointerId.current = null;
    inputManager.setVirtualKey(bindings.jump, false);
    inputManager.setVirtualKey(bindings.shoot, false);
    jumpBtnRef.current?.classList.remove('scale-95', 'ring-2', 'ring-sky-300', 'bg-sky-500/40');
    shootBtnRef.current?.classList.remove('scale-95', 'ring-2', 'ring-amber-300', 'bg-amber-500/45');
  };

  useEffect(() => {
    if (disabled) release();
  }, [disabled]);

  useEffect(() => {
    const onBlur = () => release();
    const onVis = () => {
      if (document.hidden) release();
    };
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVis);
      release();
    };
  }, [bindings]);

  return (
    <div className={`pointer-events-auto flex items-end ${compact ? 'gap-2' : 'gap-3 sm:gap-4'}`}>
      <button
        ref={jumpBtnRef}
        type="button"
        onPointerDown={(e) => {
          if (disabled || jumpPointerId.current !== null) return;
          e.preventDefault();
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          jumpPointerId.current = e.pointerId;
          inputManager.setVirtualKey(bindings.jump, true);
          jumpBtnRef.current?.classList.add('scale-95', 'ring-2', 'ring-sky-300', 'bg-sky-500/40');
          hapticTap();
        }}
        onPointerUp={(e) => {
          if (jumpPointerId.current !== e.pointerId) return;
          e.preventDefault();
          jumpPointerId.current = null;
          inputManager.setVirtualKey(bindings.jump, false);
          jumpBtnRef.current?.classList.remove('scale-95', 'ring-2', 'ring-sky-300', 'bg-sky-500/40');
        }}
        onPointerCancel={(e) => {
          if (jumpPointerId.current !== e.pointerId) return;
          jumpPointerId.current = null;
          inputManager.setVirtualKey(bindings.jump, false);
          jumpBtnRef.current?.classList.remove('scale-95', 'ring-2', 'ring-sky-300', 'bg-sky-500/40');
        }}
        className={`flex flex-col items-center justify-center rounded-full border-2 border-sky-400/55 bg-sky-500/20 text-sky-100 backdrop-blur-sm shadow-lg transition-transform duration-75 ${
          compact ? 'h-12 w-12 sm:h-14 sm:w-14' : 'h-16 w-16 sm:h-20 sm:w-20'
        }`}
        aria-label="Jump"
      >
        <ArrowUp className={compact ? 'h-5 w-5' : 'h-6 w-6 sm:h-7 sm:w-7'} />
        {!compact && (
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider mt-0.5">
            Jump
          </span>
        )}
      </button>

      <button
        ref={shootBtnRef}
        type="button"
        onPointerDown={(e) => {
          if (disabled || shootPointerId.current !== null) return;
          e.preventDefault();
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          shootPointerId.current = e.pointerId;
          inputManager.setVirtualKey(bindings.shoot, true);
          shootBtnRef.current?.classList.add('scale-95', 'ring-2', 'ring-amber-300', 'bg-amber-500/45');
          hapticTap();
        }}
        onPointerUp={(e) => {
          if (shootPointerId.current !== e.pointerId) return;
          e.preventDefault();
          shootPointerId.current = null;
          inputManager.setVirtualKey(bindings.shoot, false);
          shootBtnRef.current?.classList.remove('scale-95', 'ring-2', 'ring-amber-300', 'bg-amber-500/45');
        }}
        onPointerCancel={(e) => {
          if (shootPointerId.current !== e.pointerId) return;
          shootPointerId.current = null;
          inputManager.setVirtualKey(bindings.shoot, false);
          shootBtnRef.current?.classList.remove('scale-95', 'ring-2', 'ring-amber-300', 'bg-amber-500/45');
        }}
        className={`flex flex-col items-center justify-center rounded-full border-2 border-amber-400/65 bg-amber-500/25 text-amber-100 backdrop-blur-sm shadow-xl transition-transform duration-75 ${
          compact ? 'h-14 w-14 sm:h-16 sm:w-16' : 'h-20 w-20 sm:h-24 sm:w-24'
        }`}
        aria-label="Shoot"
      >
        <Crosshair className={compact ? 'h-5 w-5' : 'h-7 w-7 sm:h-8 sm:w-8'} />
        {!compact && (
          <span className="text-[11px] font-mono font-bold uppercase tracking-wider mt-0.5">
            Shoot
          </span>
        )}
      </button>
    </div>
  );
};

/**
 * Multi-touch Pointer Events overlay for mobile & tablet gameplay.
 * Supports 1P (spacious) and max 2P local split-touch layouts.
 */
export const TouchControls: React.FC<TouchControlsProps> = ({
  inputManager,
  bindings,
  p2Bindings,
  disabled = false,
}) => {
  if (p2Bindings) {
    return (
      <div className="touch-game-surface pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-end justify-between px-3 pb-3 sm:px-5 sm:pb-5">
        {/* Player 1 Left Half */}
        <div className="flex items-end gap-2.5">
          <JoystickPad
            inputManager={inputManager}
            bindings={bindings}
            disabled={disabled}
            compact
            label="P1"
            accent="sky"
          />
          <ActionButtons inputManager={inputManager} bindings={bindings} disabled={disabled} compact />
        </div>

        {/* Player 2 Right Half */}
        <div className="flex items-end gap-2.5">
          <ActionButtons inputManager={inputManager} bindings={p2Bindings} disabled={disabled} compact />
          <JoystickPad
            inputManager={inputManager}
            bindings={p2Bindings}
            disabled={disabled}
            compact
            label="P2"
            accent="rose"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="touch-game-surface pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-end justify-between px-4 pb-4 sm:px-6 sm:pb-6">
      <JoystickPad inputManager={inputManager} bindings={bindings} disabled={disabled} accent="sky" />
      <ActionButtons inputManager={inputManager} bindings={bindings} disabled={disabled} />
    </div>
  );
};
