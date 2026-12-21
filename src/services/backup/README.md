# services/backup — M5

- `export.service.ts` — serialize all entries + settings to a versioned JSON file and download it.
- `import.service.ts` — validate a backup file (`validation.utils`), then merge or replace inside one Dexie transaction.

Backups are the only way data leaves the device, and only when the user asks.
