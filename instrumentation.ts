import { getServerEnv, validatePinsIfPresent } from './lib/env';

export function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    if (process.env.NEXT_PHASE === 'phase-production-build') {
      validatePinsIfPresent();
      return;
    }
    getServerEnv();
  }
}
