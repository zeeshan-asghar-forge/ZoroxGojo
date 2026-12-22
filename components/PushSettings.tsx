'use client';

import React, { useEffect, useState } from 'react';
import { Bell, BellOff } from 'lucide-react';
import { Button } from './ui/Button';
import { useToast } from './ToastProvider';
import { useSession } from './SessionContext';

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function isIosNonStandalone(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const isIos = /iphone|ipad|ipod/i.test(ua);
  return isIos && !isStandaloneMode();
}

/** "Enable notifications" control for the Settings sheet. */
export function PushSettings() {
  const { pushToast } = useToast();
  const { personId } = useSession();
  const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const [state, setState] = useState<'unknown' | 'enabled' | 'denied' | 'unsupported'>('unknown');
  const [busy, setBusy] = useState(false);
  const [iosHint, setIosHint] = useState(false);

  useEffect(() => {
    const init = async () => {
      if (!vapidKey || !('serviceWorker' in navigator) || !('PushManager' in window)) {
        setState('unsupported');
        return;
      }
      if (Notification.permission === 'denied') {
        setState('denied');
        return;
      }
      try {
        const reg = await navigator.serviceWorker.getRegistration('/sw.js');
        if (!reg) return;
        const sub = await reg.pushManager.getSubscription();
        if (sub) setState('enabled');
      } catch {
        // Ignore
      }
    };
    void init();
  }, [vapidKey]);

  if (!vapidKey) return null; // VAPID not configured — hide push controls entirely.

  const enable = async () => {
    if (isIosNonStandalone()) {
      setIosHint(true);
      return;
    }
    if (!personId) {
      pushToast({ variant: 'info', title: 'Sign in first to enable notifications.' });
      return;
    }
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'denied' : 'unknown');
        return;
      }
      const reg = await navigator.serviceWorker.register('/sw.js');
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
      });
      const json = sub.toJSON() as {
        endpoint?: string;
        keys?: { p256dh?: string; auth?: string };
      };
      const res = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: { p256dh: json.keys?.p256dh, auth: json.keys?.auth },
          userAgent: navigator.userAgent,
        }),
      });
      if (!res.ok) throw new Error('subscribe failed');
      setState('enabled');
      pushToast({ variant: 'success', title: 'Notifications enabled.' });
    } catch {
      pushToast({ variant: 'error', title: 'Could not enable notifications.' });
    } finally {
      setBusy(false);
    }
  };

  if (state === 'unsupported') return null;

  return (
    <div>
      {iosHint && (
        <p
          className="mb-2 rounded-[12px] px-3.5 py-2.5 text-[13px] leading-snug"
          style={{ background: 'var(--bg-fill)', color: 'var(--text-secondary)' }}
        >
          On iPhone, open the Share menu, choose Add to Home Screen, then open
          ZoroxGojo from the Home Screen and enable notifications here.
        </p>
      )}
      {state === 'enabled' ? (
        <div
          className="flex items-center gap-2.5 rounded-[12px] px-3.5 py-3"
          style={{ background: 'var(--bg-fill)' }}
        >
          <Bell className="h-4.5 w-4.5" style={{ color: 'var(--accent-ui)' }} strokeWidth={1.75} aria-hidden="true" />
          <span className="text-[15px]" style={{ color: 'var(--text-primary)' }}>
            Notifications are on
          </span>
        </div>
      ) : state === 'denied' ? (
        <div
          className="flex items-center gap-2.5 rounded-[12px] px-3.5 py-3"
          style={{ background: 'var(--bg-fill)' }}
        >
          <BellOff className="h-4.5 w-4.5" style={{ color: 'var(--text-tertiary)' }} strokeWidth={1.75} aria-hidden="true" />
          <span className="text-[15px]" style={{ color: 'var(--text-secondary)' }}>
            Notifications are blocked in browser settings
          </span>
        </div>
      ) : (
        <Button variant="tonal" onClick={enable} disabled={busy}>
          {busy ? 'Enabling…' : 'Enable notifications'}
        </Button>
      )}
    </div>
  );
}
