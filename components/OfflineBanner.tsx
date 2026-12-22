'use client';

import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export function OfflineBanner() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  return (
    <AnimatePresence>
      {offline && (
        <motion.div
          initial={{ y: -48, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -48, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          className="fixed inset-x-0 top-0 z-[60] flex items-center justify-center gap-2 px-4 py-2.5"
          style={{
            background: 'var(--bg-raised)',
            borderBottom: '0.5px solid var(--separator)',
            color: 'var(--text-primary)',
            paddingTop: 'calc(10px + env(safe-area-inset-top, 0px))',
          }}
          role="status"
        >
          <WifiOff className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          <span className="text-[13px] font-semibold">You are offline. Changes will not save until you reconnect.</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
