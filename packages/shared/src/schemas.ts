import { z } from 'zod';

export const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(24, 'Username must be at most 24 characters')
    .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores'),
  displayName: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters')
    .max(32, 'Display name must be at most 32 characters'),
  email: z.string().trim().email('Valid email is required').max(120),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(100, 'Password is too long'),
});

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Username or email is required').max(120),
  password: z.string().min(1, 'Password is required').max(100),
});

export const createPredictionSchema = z.object({
  windowId: z.string().min(1, 'Prediction window ID is required'),
  selectedOption: z.string().min(1, 'Selected option is required').max(64),
  idempotencyKey: z.string().min(8).max(128).optional(),
});

export const createChatSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(280, 'Message cannot exceed 280 characters'),
  idempotencyKey: z.string().min(8).max(128),
});

export const askMatchSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, 'Question must be at least 2 characters')
    .max(300, 'Question cannot exceed 300 characters'),
});
