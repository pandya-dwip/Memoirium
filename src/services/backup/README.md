# services/backup

Backups are the only way data leaves the device, and only when the reader asks.

| File | Responsibility |
| --- | --- |
| `backup.format.ts` | The file format (version 1): types, member order, canonical JSON, the manifest that the integrity hash covers, the file name (`memoirium-backup-YYYY-MM-DD.json`). Read its header comment before changing anything. |
| `backup.export.ts` | Reads entries, photos (original + thumbnail) and preferences in one read transaction, encodes images as Base64 with SHA-256 per image, and writes the manifest hash. Never includes the PIN, its hash/salt, attempt counts or backup status. |
| `backup.file.ts` | Hands the file to the reader: `showSaveFilePicker` where available (Chromium), otherwise a download link. |
| `backup.validate.ts` | Checks an untrusted file completely before anything is shown: size, JSON, app/kind/version, every field and limit, dates, moods, inks, image types, and every hash. Returns a `ValidatedBackup` or throws a `BackupError` with a reader-facing message. |
| `backup.import.ts` | `planImport` compares a validated backup with the diary (new / identical / conflicting days, duplicate photos). `importBackup` applies **merge** (with a conflict policy: keep existing, use backup, keep both) or **replace**, in one IndexedDB transaction over all tables, so a failure leaves the diary untouched. |
| `backup.status.ts` | Last-backup time, whether a backup is due (weekly / monthly / never) and reminder snoozing. |

Rules:

- A restore is always previewed (`components/desk/RestoreSheet.tsx`) and refused while another
  tab is open (`database/tabs.ts`).
- Changing the file layout means a new `formatVersion`; readers refuse versions they do not know.
- The checksums detect accidental damage, not tampering. The file is not encrypted.
