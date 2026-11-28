import React from 'react';

interface CreatorCreditProps {
  className?: string;
}

export const CreatorCredit: React.FC<CreatorCreditProps> = ({ className = '' }) => {
  return (
    <div
      className={`pointer-events-none select-none font-mono text-[11px] tracking-wide text-slate-400/75 ${className}`}
    >
      made by arnav chougule
    </div>
  );
};
