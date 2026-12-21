import { APP_CONFIG } from '@/app/app.config';
import { db } from '@/services/database/db';
import { updateSettings } from '@/services/database/settings.repository';
import type { AppSettings, BackupReminder } from '@/types/settings.types';

/**
 * Backup status and reminders. MEMOIRIUM only knows when it last finished writing a backup file
 * (`lastBackupAt`). It cannot know whether the file was kept, so nothing here claims that a
 * backup "exists".
 */

const DAY = 24 * 60 * 60 * 1000;

export const REMINDER_DAYS: Record<Exclude<BackupReminder, 'off'>, number> = {
  weekly: 7,
  monthly: 30,
  quarterly: 91,
};

type StatusSettings = Pick<AppSettings, 'backupReminder' | 'lastBackupAt' | 'backupReminderSnoozedUntil'>;

/**
 * Whether a backup is due: the reminder is on, the diary holds something, and the interval has
 * passed since the last backup file (or, if none was ever made, since the diary was first written in).
 */
export function isBackupDue(settings: StatusSettings, firstWrittenAt: string | null, now: number): boolean {
  if (settings.backupReminder === 'off' || firstWrittenAt === null) return false;
  const since = Date.parse(settings.lastBackupAt ?? firstWrittenAt);
  return Number.isNaN(since) || now - since >= REMINDER_DAYS[settings.backupReminder] * DAY;
}

/** Due and not recently dismissed. */
export function shouldRemind(settings: StatusSettings, firstWrittenAt: string | null, now: number): boolean {
  if (!isBackupDue(settings, firstWrittenAt, now)) return false;
  const snoozed = settings.backupReminderSnoozedUntil ? Date.parse(settings.backupReminderSnoozedUntil) : Number.NaN;
  return Number.isNaN(snoozed) || now >= snoozed;
}

/** When the diary was first written in (the earliest entry), or null for an empty diary. */
export async function firstWrittenAt(): Promise<string | null> {
  let earliest: string | null = null;
  await db.entries.each((entry) => {
    if (earliest === null || entry.createdAt < earliest) earliest = entry.createdAt;
  });
  return earliest;
}

/** Records a finished backup file. Call only after the file was actually written or handed to the browser. */
export async function recordBackup(at: string): Promise<void> {
  await updateSettings({ lastBackupAt: at, backupReminderSnoozedUntil: null });
}

export async function snoozeReminder(now: number): Promise<void> {
  await updateSettings({ backupReminderSnoozedUntil: new Date(now + APP_CONFIG.backup.snoozeDays * DAY).toISOString() });
}
