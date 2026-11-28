import React from 'react';
import { EquipmentLevel } from '../game/types';

interface EquipmentIconProps {
  level: EquipmentLevel;
  color: string;
  size?: number;
}

export const EquipmentIcon: React.FC<EquipmentIconProps> = ({
  level,
  color,
  size = 20,
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className="shrink-0"
      aria-hidden="true"
    >
      {level === 1 && (
        <>
          <rect x="4" y="9" width="11" height="6" rx="1" fill="#94A3B8" />
          <rect x="13" y="9" width="6" height="6" rx="1" fill={color} />
          <circle cx="16" cy="12" r="1.5" fill="#FFFFFF" />
        </>
      )}
      {level === 2 && (
        <>
          <rect x="3" y="7" width="6" height="10" rx="1" fill="#CBD5E1" />
          <rect x="9" y="7" width="11" height="3" rx="0.8" fill="#E2E8F0" />
          <rect x="9" y="14" width="11" height="3" rx="0.8" fill="#E2E8F0" />
          <rect x="10" y="10.5" width="7" height="3" rx="0.8" fill={color} />
        </>
      )}
      {level === 3 && (
        <>
          <polygon
            points="4,6 19,9 19,15 4,18"
            fill="#1E293B"
            stroke={color}
            strokeWidth="2"
          />
          <polygon points="8,6 13,2 16,7" fill={color} />
        </>
      )}
      {level === 4 && (
        <>
          <rect x="2" y="7" width="12" height="10" rx="1.5" fill="#334155" />
          <rect x="14" y="9.5" width="6" height="5" rx="1" fill="#94A3B8" />
          <rect x="5" y="5.5" width="2.5" height="13" fill={color} />
          <rect x="9.5" y="5.5" width="2.5" height="13" fill={color} />
          <ellipse cx="20.5" cy="12" rx="1.8" ry="5" stroke="#F5D0FE" strokeWidth="1.6" />
        </>
      )}
      {level === 5 && (
        <>
          <polygon points="8,4 12,1 16,4 12,6" fill={color} />
          <rect x="3" y="10" width="14" height="4" rx="1" fill="#F8FAFC" />
          <rect x="5" y="7.5" width="10" height="2" fill={color} />
          <rect x="5" y="14.5" width="10" height="2" fill={color} />
          <polygon points="17,8.5 23,12 17,15.5" fill={color} />
        </>
      )}
    </svg>
  );
};
