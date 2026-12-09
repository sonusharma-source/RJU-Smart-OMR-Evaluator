import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { users } from './schema.ts';

export type UserRole = 'super_admin' | 'exam_admin' | 'examiner' | 'student';

const INITIAL_SUPER_ADMINS = new Set(['sonuvishwakarmaa29@gmail.com']);

export async function getOrCreateUser(uid: string, email: string, fullName?: string) {
  try {
    const normalizedEmail = email.trim().toLowerCase();
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);

    if (existing.length > 0) {
      const current = existing[0];
      const nextRole =
        INITIAL_SUPER_ADMINS.has(normalizedEmail) && current.role !== 'super_admin'
          ? 'super_admin'
          : current.role;

      const updated = await db
        .update(users)
        .set({
          email: normalizedEmail,
          fullName: fullName || current.fullName,
          role: nextRole,
        })
        .where(eq(users.uid, uid))
        .returning();
      return updated[0];
    }

    const existingAll = await db.select({ id: users.id }).from(users).limit(1);
    const defaultRole: UserRole =
      INITIAL_SUPER_ADMINS.has(normalizedEmail) || existingAll.length === 0
        ? 'super_admin'
        : 'examiner';

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        fullName: fullName || normalizedEmail.split('@')[0],
        role: defaultRole,
        isActive: true,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: normalizedEmail,
          fullName: fullName || normalizedEmail.split('@')[0],
        },
      })
      .returning();

    return inserted[0];
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}
