import React, { useRef } from 'react';

interface TiltContainerProps {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;      // Maximum tilt rotation in degrees
  perspective?: number;  // 3D perspective distance in pixels
  scale?: number;        // Slighting scaling on hover
}

export const TiltContainer = ({
  children,
  className = '',
  maxTilt = 10,
  perspective = 1000,
  scale = 1.03,
}: TiltContainerProps) => {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;

    // Measure the stationary outer container so 3D rotation never shifts the hit target or causes edge flicker
    const rect = outer.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const normX = Math.max(-1, Math.min(1, ((e.clientX - rect.left) - rect.width / 2) / (rect.width / 2)));
    const normY = Math.max(-1, Math.min(1, ((e.clientY - rect.top) - rect.height / 2) / (rect.height / 2)));

    const rotateX = -normY * maxTilt;
    const rotateY = normX * maxTilt;

    inner.style.transition = 'transform 75ms ease-out';
    inner.style.transform = `perspective(${perspective}px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) scale3d(${scale}, ${scale}, ${scale})`;
  };

  const handleMouseLeave = () => {
    const inner = innerRef.current;
    if (!inner) return;
    inner.style.transition = 'transform 250ms cubic-bezier(0.23, 1, 0.32, 1)';
    inner.style.transform = `perspective(${perspective}px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)`;
  };

  return (
    <div
      ref={outerRef}
      className={className}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      <div
        ref={innerRef}
        className="w-full h-full will-change-transform"
        style={{ transformStyle: 'preserve-3d' }}
      >
        {children}
      </div>
    </div>
  );
};
