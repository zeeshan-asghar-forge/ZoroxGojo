'use client';

import React from 'react';
import { motion } from 'framer-motion';

type ButtonVariant = 'primary' | 'tonal' | 'plain' | 'destructive';

// Omit handlers whose types collide with framer-motion's motion.button props.
type NativeButtonProps = Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  | 'onAnimationStart'
  | 'onAnimationEnd'
  | 'onAnimationIteration'
  | 'onDrag'
  | 'onDragStart'
  | 'onDragEnd'
  | 'onDragEnter'
  | 'onDragExit'
  | 'onDragLeave'
  | 'onDragOver'
  | 'onDrop'
>;

interface ButtonProps extends NativeButtonProps {
  variant?: ButtonVariant;
  size?: 'md' | 'lg';
}

const VARIANT_STYLES: Record<ButtonVariant, React.CSSProperties> = {
  primary: {
    background: 'var(--accent-ui)',
    color: 'var(--accent-ui-contrast)',
  },
  tonal: {
    background: 'var(--bg-fill)',
    color: 'var(--accent-ui-ink)',
  },
  plain: {
    background: 'transparent',
    color: 'var(--accent-ui-ink)',
  },
  destructive: {
    background: 'var(--bg-fill)',
    color: 'var(--destructive)',
  },
};

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  style,
  children,
  ...rest
}: ButtonProps) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 500, damping: 30 }}
      className={`flex w-full items-center justify-center gap-2 rounded-[14px] font-semibold transition-opacity disabled:opacity-40 ${
        size === 'lg' ? 'min-h-[56px] px-5 text-[17px]' : 'min-h-[44px] px-4 text-[15px]'
      } ${className}`}
      style={{ ...VARIANT_STYLES[variant], ...style }}
      {...rest}
    >
      {children}
    </motion.button>
  );
}
