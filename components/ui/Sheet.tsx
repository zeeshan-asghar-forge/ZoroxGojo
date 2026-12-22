'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  /** Max height of the sheet as a fraction of viewport height. */
  maxHeight?: string;
}

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setMatches(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [query]);
  return matches;
}

const SPRING = { type: 'spring', stiffness: 380, damping: 32 } as const;

/**
 * iOS-style sheet: bottom sheet with drag-to-dismiss on phones,
 * centered dialog on tablets and desktops. Escape closes, backdrop
 * fades, focus is trapped, body scroll is locked while open.
 */
export function Sheet({ open, onClose, title, children, maxHeight = '88dvh' }: SheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const dragControls = useDragControls();
  const isDialog = useMediaQuery('(min-width: 768px)');
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Lock body scroll while open, without layout shift.
  useEffect(() => {
    if (!open) return;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    const prevOverflow = document.body.style.overflow;
    const prevPadding = document.body.style.paddingRight;
    document.body.style.overflow = 'hidden';
    if (scrollbar > 0) document.body.style.paddingRight = `${scrollbar}px`;
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPadding;
    };
  }, [open]);

  // Focus the panel on open; trap Tab inside.
  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    if (!panel) return;
    const focusables = () =>
      Array.from(
        panel.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null);
    focusables()[0]?.focus();

    const onTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onTab);
    return () => document.removeEventListener('keydown', onTab);
  }, [open]);

  const header = (
    <div className="flex items-center justify-between px-5 pb-2 pt-1">
      <h2 className="text-[17px] font-semibold" style={{ color: 'var(--text-primary)' }}>
        {title ?? ''}
      </h2>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="flex h-9 w-9 items-center justify-center rounded-full transition active:scale-95"
        style={{ background: 'var(--bg-fill)', color: 'var(--text-secondary)' }}
      >
        <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  );

  const body = (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">
      {children}
    </div>
  );

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label={title}>
          <motion.div
            className="absolute inset-0"
            style={{ background: 'var(--sheet-backdrop)' }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            aria-hidden="true"
          />
          {isDialog ? (
            <div className="absolute inset-0 flex items-center justify-center p-4">
              <motion.div
                ref={panelRef}
                className="flex w-full max-w-[560px] flex-col overflow-hidden rounded-[20px]"
                style={{
                  maxHeight: 'min(85dvh, 720px)',
                  background: 'var(--bg-card)',
                  border: '0.5px solid var(--separator)',
                  boxShadow: 'var(--shadow-sheet, 0 24px 60px rgba(0,0,0,0.35))',
                }}
                initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
                animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
                exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
                transition={SPRING}
              >
                {header}
                {body}
              </motion.div>
            </div>
          ) : (
            <motion.div
              ref={panelRef}
              className="absolute inset-x-0 bottom-0 mx-auto flex w-full max-w-[720px] flex-col overflow-hidden rounded-t-[28px]"
              style={{
                maxHeight,
                background: 'var(--bg-card)',
                border: '0.5px solid var(--separator)',
                paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))',
                boxShadow: 'var(--shadow-sheet, 0 -12px 40px rgba(0,0,0,0.3))',
              }}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={SPRING}
              drag="y"
              dragListener={false}
              dragControls={dragControls}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.6 }}
              onDragEnd={(_, info) => {
                if (info.offset.y > 120 || info.velocity.y > 600) onClose();
              }}
            >
              <div
                className="flex cursor-grab touch-none justify-center pb-1 pt-2.5 active:cursor-grabbing"
                onPointerDown={(e) => dragControls.start(e)}
                aria-hidden="true"
              >
                <div
                  className="h-1.5 w-9 rounded-full"
                  style={{ background: 'var(--bg-fill-strong)' }}
                />
              </div>
              {header}
              {body}
            </motion.div>
          )}
        </div>
      )}
    </AnimatePresence>
  );
}
