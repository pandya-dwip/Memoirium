import { CircleAlert, CircleCheck, LoaderCircle } from 'lucide-react';
import type { DatabaseStartupState } from '@/hooks/useDatabaseStartup';

interface FoundationStatusProps {
  database: DatabaseStartupState;
}

/** Developer-facing readout of the M1 foundation. Removed when the diary scene arrives. */
export function FoundationStatus({ database }: FoundationStatusProps) {
  return (
    <dl
      data-testid="foundation-status"
      data-db-status={database.status}
      className="parchment mt-8 space-y-2 p-5 text-left font-body text-sm shadow-page"
    >
      <StatusRow label="Interface" value="React rendered" ok />
      {database.status === 'loading' && (
        <div className="flex items-center gap-2 text-ink-sepia">
          <LoaderCircle aria-hidden className="size-4 animate-spin" />
          Opening the local archive…
        </div>
      )}
      {database.status === 'error' && (
        <StatusRow label="Database" value={`Unavailable: ${database.message}`} ok={false} />
      )}
      {database.status === 'ready' && (
        <>
          <StatusRow
            label="Database"
            value={`IndexedDB “${database.report.databaseName}” (schema v${database.report.schemaVersion})`}
            ok
          />
          <StatusRow label="Entries" value={String(database.report.entryCount)} ok />
          <StatusRow
            label="Settings"
            value={`ink: ${database.report.settings.selectedInkColor}, sound: ${
              database.report.settings.soundEffectsEnabled ? 'on' : 'off'
            }`}
            ok
          />
        </>
      )}
    </dl>
  );
}

interface StatusRowProps {
  label: string;
  value: string;
  ok: boolean;
}

function StatusRow({ label, value, ok }: StatusRowProps) {
  const Icon = ok ? CircleCheck : CircleAlert;
  return (
    <div className="flex items-start gap-2">
      <Icon aria-hidden className={`mt-0.5 size-4 shrink-0 ${ok ? 'text-ink-forest' : 'text-ink-oxblood'}`} />
      <dt className="font-semibold text-ink-900">{label}</dt>
      <dd className="text-ink-sepia">{value}</dd>
    </div>
  );
}
