import React from 'react';
import { Bouncy } from 'ldrs/react';
import 'ldrs/react/Bouncy.css';

interface LoadingIndicatorProps {
  size?: string | number;
  speed?: string | number;
  color?: string;
  className?: string;
}

const LoadingIndicator: React.FC<LoadingIndicatorProps> = ({
  size = '45',
  speed = '1.75',
  color = 'var(--iw-ink)',
  className = '',
}) => (
  <span className={`bouncy-loading-indicator inline-flex shrink-0 items-center justify-center ${className}`} aria-hidden="true">
    <Bouncy size={size} speed={speed} color={color} />
  </span>
);

export default LoadingIndicator;
