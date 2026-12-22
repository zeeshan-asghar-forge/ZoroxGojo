'use client';

import React from 'react';
import { MotionConfig } from 'framer-motion';
import { ThemeProvider } from './ThemeProvider';
import { ToastProvider } from './ToastProvider';
import { SessionProvider } from './SessionContext';
import type { PersonId } from '@/lib/types';

export function Providers({
  children,
  initialPersonId = null,
}: {
  children: React.ReactNode;
  initialPersonId?: PersonId | null;
}) {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <ToastProvider>
          <SessionProvider initialPersonId={initialPersonId}>
            {children}
          </SessionProvider>
        </ToastProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
