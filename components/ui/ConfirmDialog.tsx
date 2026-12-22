'use client';

import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Button } from './Button';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Small centered confirmation dialog for destructive or discarding actions. */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const reduceMotion = useReducedMotion();

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-6"
          role="alertdialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            className="absolute inset-0"
            style={{ background: 'var(--sheet-backdrop)' }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onCancel}
            aria-hidden="true"
          />
          <motion.div
            className="relative w-full max-w-[340px] rounded-[20px] p-5"
            style={{
              background: 'var(--bg-raised)',
              border: '0.5px solid var(--separator)',
              boxShadow: 'var(--shadow-sheet, 0 16px 48px rgba(0,0,0,0.35))',
            }}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 10 }}
            animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          >
            <h3 className="text-[17px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              {title}
            </h3>
            {message && (
              <p className="mt-1 text-[14px]" style={{ color: 'var(--text-secondary)' }}>
                {message}
              </p>
            )}
            <div className="mt-4 flex gap-2">
              <Button variant="tonal" onClick={onCancel} disabled={busy} className="flex-1">
                {cancelLabel}
              </Button>
              <Button
                variant={destructive ? 'destructive' : 'primary'}
                onClick={onConfirm}
                disabled={busy}
                className="flex-1"
              >
                {confirmLabel}
              </Button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
