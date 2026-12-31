import { addMemberSchema, cursorSchema } from './groups.schemas.js';

describe('UUID ID schemas', () => {
  const uuid = '550e8400-e29b-41d4-a716-446655440000';
  const cuid = 'cmxz4myhl000131u8szx9tk5u';

  it('accepts UUIDs and rejects CUIDs for IDs and cursors', () => {
    expect(addMemberSchema.safeParse({ userId: uuid }).success).toBe(true);
    expect(addMemberSchema.safeParse({ userId: cuid }).success).toBe(false);
    expect(cursorSchema.safeParse(uuid).success).toBe(true);
    expect(cursorSchema.safeParse(cuid).success).toBe(false);
  });
});
