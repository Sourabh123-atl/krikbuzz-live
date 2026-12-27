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
    .min(6, 'Password must be at least 6 characters')
    .max(100, 'Password is too long'),
});

export const signupSchema = z.object({
  email: z.string().trim().email('Valid email is required').max(120),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters')
    .max(100, 'Password is too long'),
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(60, 'Name is too long'),
});

export const loginSchema = z
  .object({
    identifier: z.string().trim().max(120).optional(),
    email: z.string().trim().max(120).optional(),
    password: z.string().min(1, 'Password is required').max(100),
  })
  .refine((d) => Boolean((d.identifier && d.identifier.length > 0) || (d.email && d.email.length > 0)), {
    message: 'Email or username is required',
  });

export const createPredictionSchema = z.object({
  windowId: z.string().min(1, 'Prediction window ID is required'),
  selectedOption: z.string().min(1, 'Selected option is required').max(64),
  idempotencyKey: z.string().min(8).max(128).optional(),
});

export const contractPredictionSchema = z.object({
  innings: z.coerce.number().int().min(1).max(2),
  over: z.coerce.number().int().min(1).max(20),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

export const createChatSchema = z
  .object({
    content: z.string().trim().max(280, 'Message cannot exceed 280 characters').optional(),
    text: z.string().trim().max(280, 'Message cannot exceed 280 characters').optional(),
    idempotencyKey: z.string().min(4).max(128).optional(),
  })
  .refine((d) => Boolean((d.content && d.content.length > 0) || (d.text && d.text.length > 0)), {
    message: 'Message text cannot be empty',
  });

export const askMatchSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, 'Question must be at least 2 characters')
    .max(300, 'Question cannot exceed 300 characters'),
});
