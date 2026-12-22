import { z } from 'zod';

const pinSchema = z
  .string()
  .regex(/^\d{6,}$/, 'PIN must be at least 6 numeric digits.');

const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z
    .string()
    .url('NEXT_PUBLIC_SUPABASE_URL must be a valid URL.'),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z
    .string()
    .min(20, 'NEXT_PUBLIC_SUPABASE_ANON_KEY is missing or invalid.'),
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: z.string().min(1).optional(),
});

const serverEnvSchema = publicEnvSchema
  .extend({
    SUPABASE_SERVICE_ROLE_KEY: z
      .string()
      .min(20, 'SUPABASE_SERVICE_ROLE_KEY is missing or invalid.'),
    SESSION_SECRET: z
      .string()
      .min(32, 'SESSION_SECRET must be at least 32 characters long.'),
    PIN_A: pinSchema,
    PIN_B: pinSchema,
    VAPID_PRIVATE_KEY: z.string().min(1).optional(),
    VAPID_SUBJECT: z.string().min(1).optional(),
  })
  .refine((data) => data.PIN_A !== data.PIN_B, {
    message: 'PIN_A and PIN_B must be different.',
    path: ['PIN_B'],
  });

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function getPublicEnv(): PublicEnv {
  const parsed = publicEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join('.') || 'env'}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid public environment configuration: ${details}`);
  }

  return parsed.data;
}

export function getServerEnv(): ServerEnv {
  if (typeof window !== 'undefined') {
    throw new Error('getServerEnv() must never be called in browser code.');
  }

  const parsed = serverEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    SESSION_SECRET: process.env.SESSION_SECRET,
    PIN_A: process.env.PIN_A,
    PIN_B: process.env.PIN_B,
    VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY,
    VAPID_SUBJECT: process.env.VAPID_SUBJECT,
  });

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join('.') || 'env'}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid server environment configuration: ${details}`);
  }

  return parsed.data;
}

/**
 * Validates PIN rules even during build if PIN_A or PIN_B are set in the environment.
 */
export function validatePinsIfPresent(): void {
  const pinA = process.env.PIN_A;
  const pinB = process.env.PIN_B;
  if (pinA === undefined && pinB === undefined) return;

  const partial = z
    .object({
      PIN_A: pinSchema,
      PIN_B: pinSchema,
    })
    .refine((d) => d.PIN_A !== d.PIN_B, {
      message: 'PIN_A and PIN_B must be different.',
    })
    .safeParse({ PIN_A: pinA, PIN_B: pinB });

  if (!partial.success) {
    const details = partial.error.issues.map((i) => i.message).join('; ');
    throw new Error(`Invalid PIN configuration: ${details}`);
  }
}
