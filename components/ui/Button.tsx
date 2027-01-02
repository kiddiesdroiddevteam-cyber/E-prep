
import React, { ReactNode } from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  variant?: 'primary' | 'secondary' | 'tertiary' | 'dash';
  isLoading?: boolean;
}

const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  isLoading = false,
  className = '',
  ...props
}) => {
  const baseClasses =
    'min-h-11 px-5 py-2.5 font-semibold rounded-xl transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2';

  const variantClasses = {
    primary:
      'bg-[#2E69BF] text-white shadow-sm hover:bg-[#1E4E90] focus:outline-none focus:ring-2 focus:ring-[#AFC4FF]',
    secondary:
      'bg-white border border-[#E2EAF5] text-[#172947] hover:bg-[#F4F7FC] hover:border-[#AFC4FF] focus:ring-[#EAF2FC]',
      tertiary:
      'bg-[#EAF2FC] text-[#1E4E90] hover:bg-[#DCEBFA]',
      dash:
      'bg-white text-[#172947] border border-[#E2EAF5]'
  };

  return (
    <button
      className={`${baseClasses} ${variantClasses[variant]} ${className}`}
      {...props}
      disabled={isLoading || props.disabled}
      aria-busy={isLoading || props['aria-busy']}
    >
      {children}
    </button>
  );
};

export default Button;
