'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Delete } from 'lucide-react';
import { Sheet } from './ui/Sheet';
import { LogoMark, LogoWordmark } from './Logo';
import { useSession } from './SessionContext';
import { useToast } from './ToastProvider';
import type { PersonId, Profile } from '@/lib/types';

interface PinSheetProps {
  open: boolean;
  onClose: () => void;
  /** Called after a successful sign-in, before the sheet closes. */
  onSuccess?: (personId: PersonId) => void;
  profiles?: Profile[] | Record<PersonId, Profile>;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const;

function profileFor(
  profiles: PinSheetProps['profiles'],
  id: PersonId
): Profile | undefined {
  if (!profiles) return undefined;
  if (Array.isArray(profiles)) return profiles.find((p) => p.id === id);
  return profiles[id];
}

/**
 * iOS passcode-style PIN entry. State lives in PinPad, which only mounts
 * while the sheet is open, so every open starts fresh.
 */
function PinPad({
  onClose,
  onSuccess,
  profiles,
}: {
  onClose: () => void;
  onSuccess?: (personId: PersonId) => void;
  profiles?: PinSheetProps['profiles'];
}) {
  const { setPersonId } = useSession();
  const { pushToast } = useToast();
  const [personId, setSelected] = useState<PersonId>('a');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);

  const fail = useCallback((message: string) => {
    setError(message);
    setShakeKey((k) => k + 1);
    setPin('');
  }, []);

  const submit = useCallback(async () => {
    if (pin.length < 6 || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ personId, pin }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      if (!res.ok) {
        fail(data.error?.message ?? 'Incorrect PIN.');
        return;
      }
      setPersonId(personId);
      window.dispatchEvent(new Event('zxg-auth-changed'));
      onSuccess?.(personId);
      pushToast({ variant: 'success', title: 'Signed in.' });
      onClose();
    } catch {
      fail('Network error. Try again.');
    } finally {
      setSubmitting(false);
    }
  }, [pin, personId, submitting, fail, setPersonId, onSuccess, pushToast, onClose]);

  const press = useCallback(
    (key: string) => {
      if (submitting) return;
      setError(null);
      if (key === 'del') {
        setPin((p) => p.slice(0, -1));
      } else if (/^\d$/.test(key)) {
        setPin((p) => (p.length < 8 ? p + key : p));
      }
    },
    [submitting]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
      else if (e.key === 'Enter') void submit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [press, submit]);

  const profileA = profileFor(profiles, 'a');
  const profileB = profileFor(profiles, 'b');

  return (
    <div className="flex flex-col items-center pb-2 pt-2">
      <div className="mb-5 flex items-center gap-2.5" aria-hidden="true">
        <LogoMark size={30} />
        <LogoWordmark className="text-[19px] font-bold tracking-tight" />
      </div>
      {/* Player chips */}
      <div className="flex w-full max-w-[320px] gap-2">
        {(['a', 'b'] as const).map((id) => {
          const p = id === 'a' ? profileA : profileB;
          const active = personId === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setSelected(id);
                setPin('');
                setError(null);
              }}
              aria-pressed={active}
              className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-[14px] text-[15px] font-semibold transition active:scale-[0.98]"
              style={{
                background: active ? 'var(--accent-ui)' : 'var(--bg-fill)',
                color: active ? 'var(--accent-ui-contrast)' : 'var(--text-primary)',
              }}
            >
              <span
                className="h-3 w-3 rounded-full"
                style={{ background: p?.color ?? (id === 'a' ? '#FF9F0A' : '#0A84FF') }}
                aria-hidden="true"
              />
              {p?.display_name ?? (id === 'a' ? 'Player A' : 'Player B')}
            </button>
          );
        })}
      </div>

      {/* PIN dots */}
      <div className="mt-7 flex h-3 items-center gap-3" aria-live="polite">
        {Array.from({ length: 8 }).map((_, i) => (
          <motion.span
            key={i}
            className="h-3 w-3 rounded-full"
            animate={
              i < pin.length
                ? { scale: 1, backgroundColor: 'var(--text-primary)' }
                : { scale: 0.6, backgroundColor: 'var(--bg-fill-strong)' }
            }
            transition={{ type: 'spring', stiffness: 500, damping: 30 }}
          />
        ))}
      </div>
      <p className="mt-2 h-5 text-[13px]" style={{ color: 'var(--text-tertiary)' }}>
        {pin.length > 0 ? `${pin.length} digits` : 'Enter your PIN'}
      </p>

      {error && (
        <motion.p
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-[13px] font-medium"
          style={{ color: 'var(--destructive)' }}
          role="alert"
        >
          {error}
        </motion.p>
      )}

      {/* Keypad */}
      <motion.div
        key={shakeKey}
        animate={shakeKey > 0 ? { x: [0, -10, 10, -8, 8, -4, 4, 0] } : { x: 0 }}
        transition={{ duration: 0.4 }}
        className="mt-4 grid w-full max-w-[320px] grid-cols-3 gap-3"
      >
        {KEYS.map((key, i) => {
          if (key === '') return <div key={`empty-${i}`} />;
          if (key === 'del') {
            return (
              <button
                key="del"
                type="button"
                onClick={() => press('del')}
                aria-label="Delete"
                className="flex h-16 items-center justify-center rounded-[14px] transition active:scale-95"
                style={{ background: 'var(--bg-fill)', color: 'var(--text-primary)' }}
              >
                <Delete className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            );
          }
          return (
            <button
              key={key}
              type="button"
              onClick={() => press(key)}
              className="flex h-16 items-center justify-center rounded-[14px] text-[26px] font-medium tabular-nums transition active:scale-95"
              style={{ background: 'var(--bg-fill)', color: 'var(--text-primary)' }}
            >
              {key}
            </button>
          );
        })}
      </motion.div>

      <button
        type="button"
        onClick={() => void submit()}
        disabled={pin.length < 6 || submitting}
        className="mt-4 min-h-[48px] w-full max-w-[320px] rounded-[14px] text-[17px] font-semibold transition active:scale-[0.98] disabled:opacity-40"
        style={{ background: 'var(--accent-ui)', color: 'var(--accent-ui-contrast)' }}
      >
        {submitting ? 'Checking…' : 'Done'}
      </button>
    </div>
  );
}

export function PinSheet({ open, onClose, onSuccess, profiles }: PinSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title="Sign in">
      <PinPad onClose={onClose} onSuccess={onSuccess} profiles={profiles} />
    </Sheet>
  );
}
