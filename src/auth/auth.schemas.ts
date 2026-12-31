import { z } from 'zod';

const email = z
  .email()
  .max(254)
  .transform((value) => value.toLowerCase());
const password = z.string().min(12).max(1024);

export const registerSchema = z.strictObject({
  name: z.string().trim().min(1).max(200),
  email,
  password,
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.strictObject({
  email,
  password: z.string().min(1).max(1024),
});
export type LoginInput = z.infer<typeof loginSchema>;
