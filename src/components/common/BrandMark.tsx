import React from 'react';

export const BrandMark: React.FC<{ className?: string }> = ({ className = '' }) => (
  <img
    src="/quizsphere-brand-mark.png"
    alt=""
    aria-hidden="true"
    className={`block object-contain ${className}`}
    draggable={false}
  />
);
