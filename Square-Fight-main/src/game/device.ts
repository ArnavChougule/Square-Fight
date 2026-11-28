import { useEffect, useState } from 'react';

export interface DeviceInfo {
  isTouchDevice: boolean;
  isTablet: boolean;
  isPhone: boolean;
  isPortrait: boolean;
  viewportWidth: number;
  viewportHeight: number;
}

export function detectTouchCapability(): boolean {
  if (typeof window === 'undefined') return false;
  const coarsePointer = window.matchMedia?.('(pointer: coarse)')?.matches ?? false;
  const anyCoarse = window.matchMedia?.('(any-pointer: coarse)')?.matches ?? false;
  const hasTouchEvents = 'ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0;
  return coarsePointer || (hasTouchEvents && anyCoarse);
}

export function getDeviceSnapshot(): DeviceInfo {
  if (typeof window === 'undefined') {
    return {
      isTouchDevice: false,
      isTablet: false,
      isPhone: false,
      isPortrait: false,
      viewportWidth: 1280,
      viewportHeight: 800,
    };
  }
  const w = window.innerWidth;
  const h = window.innerHeight;
  const isTouchDevice = detectTouchCapability();
  const minDim = Math.min(w, h);
  const isTablet = isTouchDevice && minDim >= 600;
  const isPhone = isTouchDevice && !isTablet;
  return {
    isTouchDevice,
    isTablet,
    isPhone,
    isPortrait: h > w,
    viewportWidth: w,
    viewportHeight: h,
  };
}

export function useDeviceInfo(): DeviceInfo {
  const [info, setInfo] = useState<DeviceInfo>(() => getDeviceSnapshot());

  useEffect(() => {
    const update = () => {
      setInfo(getDeviceSnapshot());
    };

    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    const mq = window.matchMedia?.('(pointer: coarse)');
    mq?.addEventListener?.('change', update);

    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      mq?.removeEventListener?.('change', update);
    };
  }, []);

  return info;
}
