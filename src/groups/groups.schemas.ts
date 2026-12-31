import { z } from 'zod';

export const idSchema = z.uuid();
const name = z.string().trim().min(1).max(200);
const money = z.string().regex(/^(?:0|[1-9]\d{0,15})(?:\.\d{1,2})?$/);
const datetime = z.iso.datetime({ offset: true });
export const cursorSchema = idSchema.optional();

export const createGroupSchema = z.strictObject({
  name,
  currency: z.string().regex(/^[A-Z]{3}$/),
});
export type CreateGroupInput = z.infer<typeof createGroupSchema>;

export const updateGroupSchema = z.strictObject({ name });
export type UpdateGroupInput = z.infer<typeof updateGroupSchema>;

export const addMemberSchema = z.strictObject({ userId: idSchema });
export type AddMemberInput = z.infer<typeof addMemberSchema>;

export const expenseSchema = z.strictObject({
  name,
  paidById: idSchema,
  amount: money,
  occurredAt: datetime.optional(),
  note: z.string().max(2000).nullable().optional(),
  receiptUrl: z.string().max(2048).nullable().optional(),
  shares: z
    .array(z.strictObject({ userId: idSchema, amount: money }))
    .min(1)
    .max(100),
});
export type ExpenseInput = z.infer<typeof expenseSchema>;

export const settlementSchema = z.strictObject({
  fromUserId: idSchema,
  toUserId: idSchema,
  amount: money,
  occurredAt: datetime.optional(),
});
export type SettlementInput = z.infer<typeof settlementSchema>;

export const inviteSchema = z.strictObject({ expiresAt: datetime.optional() });
export type InviteInput = z.infer<typeof inviteSchema>;

export const smsInviteSchema = z.strictObject({
  countryCode: z.string().regex(/^[A-Z]{2}$/),
  phoneNumbers: z
    .array(z.string().trim().min(1).max(32))
    .min(1)
    .max(10),
  expiresAt: datetime.optional(),
});
export type SmsInviteInput = z.infer<typeof smsInviteSchema>;

export const redeemInviteSchema = z.strictObject({
  token: z.string().min(1).max(256),
});
export type RedeemInviteInput = z.infer<typeof redeemInviteSchema>;
