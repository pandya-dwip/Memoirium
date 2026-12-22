import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { PageSlip } from '@/components/common/PageSlip';
import { PinField } from '@/components/lock/PinField';
import { formatWait } from '@/utils/formatting.utils';
import { useAtmosphere } from '@/hooks/useAtmosphere';
import { changePin, disableLock, enableLock, isValidPin, type PinCheck } from '@/services/lock/lock.service';
import { useSettings } from '@/store/settings.context';
import { AMBIENT_SOUNDS, type AmbientSound, type AtmospherePreference } from '@/types/settings.types';

interface PreferencesSlipProps {
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  onLockEnabled: () => void;
}

const ATMOSPHERES: ReadonlyArray<[AtmospherePreference, string]> = [
  ['auto', 'By the clock'],
  ['morning', 'Morning'],
  ['afternoon', 'Afternoon'],
  ['evening', 'Evening'],
  ['night', 'Night'],
];

const AMBIENT_LABELS: Record<AmbientSound, string> = {
  rain: 'Rain',
  wind: 'Wind',
  fireplace: 'Fireplace',
  night: 'Night',
};

const PERIOD_LABEL = { morning: 'morning', afternoon: 'afternoon', evening: 'evening', night: 'night' } as const;

/** The preferences: the room's light, the sounds, and the PIN lock. Saved as they change. */
export function PreferencesSlip({ anchorRef, onClose, onLockEnabled }: PreferencesSlipProps) {
  const { settings, update } = useSettings();
  const clockPeriod = useAtmosphere('auto');

  return (
    <PageSlip label="Preferences" className="desk-slip desk-slip--prefs" anchorRef={anchorRef} onClose={onClose}>
      <Section title="The light">
        <div className="choice-row" role="radiogroup" aria-label="Light in the room">
          {ATMOSPHERES.map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={settings.atmosphere === value}
              className="choice"
              data-autofocus={settings.atmosphere === value ? '' : undefined}
              onClick={() => void update({ atmosphere: value })}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="prefs__note">
          {settings.atmosphere === 'auto'
            ? `Follows your clock: it is ${PERIOD_LABEL[clockPeriod]} now.`
            : 'Fixed until you choose “By the clock” again.'}
        </p>
      </Section>

      <Section title="Sounds">
        <Switch label="Book sounds" checked={settings.soundEffectsEnabled} onChange={(v) => void update({ soundEffectsEnabled: v })} />
        <Volume
          label="Book sounds volume"
          value={settings.effectsVolume}
          disabled={!settings.soundEffectsEnabled}
          onChange={(v) => void update({ effectsVolume: v })}
        />
        <Switch
          label="Pen on paper"
          checked={settings.penSoundEnabled}
          disabled={!settings.soundEffectsEnabled}
          onChange={(v) => void update({ penSoundEnabled: v })}
        />
        <Switch label="Ambience" checked={settings.ambientAudioEnabled} onChange={(v) => void update({ ambientAudioEnabled: v })} />
        <div className="choice-row" role="radiogroup" aria-label="Ambient sound">
          {AMBIENT_SOUNDS.map((sound) => (
            <button
              key={sound}
              type="button"
              role="radio"
              aria-checked={settings.ambientSound === sound}
              className="choice"
              onClick={() => void update({ ambientSound: sound, ambientAudioEnabled: true })}
            >
              {AMBIENT_LABELS[sound]}
            </button>
          ))}
        </div>
        <Volume
          label="Ambience volume"
          value={settings.ambientVolume}
          disabled={!settings.ambientAudioEnabled}
          onChange={(v) => void update({ ambientVolume: v })}
        />
      </Section>

      <Section title="Privacy">
        <LockSettings onLockEnabled={onLockEnabled} />
      </Section>
    </PageSlip>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="prefs__section">
      <h3 className="slip__title prefs__heading">{title}</h3>
      {children}
    </section>
  );
}

function Switch({ label, checked, disabled = false, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} className="switch" disabled={disabled} onClick={() => onChange(!checked)}>
      <span className="switch__label">{label}</span>
      <span className="switch__track" aria-hidden>
        <span className="switch__knob" />
      </span>
    </button>
  );
}

function Volume({ label, value, disabled, onChange }: { label: string; value: number; disabled: boolean; onChange: (v: number) => void }) {
  return (
    <label className="volume" data-disabled={disabled || undefined}>
      <span className="sr-only">{label}</span>
      <span className="volume__end" aria-hidden>
        soft
      </span>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={Math.round(value * 100)}
        disabled={disabled}
        aria-valuetext={`${Math.round(value * 100)}%`}
        onChange={(event) => onChange(Number(event.target.value) / 100)}
      />
      <span className="volume__end" aria-hidden>
        loud
      </span>
    </label>
  );
}

type LockForm = 'enable' | 'change' | 'disable' | null;

function LockSettings({ onLockEnabled }: { onLockEnabled: () => void }) {
  const { settings, reload } = useSettings();
  const [form, setForm] = useState<LockForm>(null);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [hint, setHint] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const actions = useRef<HTMLDivElement>(null);

  // When a form closes, the field that had focus is gone: give focus to the next action instead
  // of letting it fall to the page (where Escape would close the diary rather than this slip).
  useEffect(() => {
    if (form !== null) return;
    const active = document.activeElement;
    if (!active || active === document.body) actions.current?.querySelector<HTMLElement>('button')?.focus();
  }, [form]);
  const enabled = settings.lock.enabled;

  const reset = (to: LockForm) => {
    setForm(to);
    setCurrent('');
    setNext('');
    setConfirm('');
    setHint('');
    setMessage(null);
  };

  const explain = (check: PinCheck): string | null =>
    check.ok ? null : check.retryInMs > 0 ? `That is not the PIN. Try again in ${formatWait(check.retryInMs)}.` : 'That is not the PIN.';

  const needsNew = form === 'enable' || form === 'change';
  const newProblem = !needsNew ? null : !isValidPin(next) ? 'A PIN is 4 to 8 digits.' : next !== confirm ? 'The two PINs differ.' : null;
  const canSubmit = !busy && (!needsNew || newProblem === null) && (form === 'enable' || isValidPin(current));

  const submit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    try {
      if (form === 'enable') {
        await enableLock(next, hint);
        onLockEnabled();
        await reload();
        reset(null);
        setMessage('The diary now asks for this PIN when it is opened.');
      } else if (form === 'change') {
        const check = await changePin(current, next, hint || settings.lock.hint);
        await reload();
        if (check.ok) {
          reset(null);
          setMessage('The PIN has been changed.');
        } else setMessage(explain(check));
      } else if (form === 'disable') {
        const check = await disableLock(current);
        await reload();
        if (check.ok) {
          reset(null);
          setMessage('The PIN has been removed. Your diary is unchanged.');
        } else setMessage(explain(check));
      }
    } catch (error) {
      console.error('[memoirium] Lock change failed', error);
      setMessage('That could not be saved. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="lock-settings">
      <p className="prefs__note">
        {enabled ? 'The diary asks for your PIN each time it is opened.' : 'Anyone at this computer can open the diary.'}
      </p>
      {form === null ? (
        <div ref={actions} className="lock-settings__actions">
          {enabled ? (
            <>
              <button type="button" className="brass-button" onClick={() => reset('change')}>
                Change PIN…
              </button>
              <button type="button" className="slip__quiet-action" onClick={() => reset('disable')}>
                Remove PIN…
              </button>
            </>
          ) : (
            <button type="button" className="brass-button" onClick={() => reset('enable')}>
              Lock with a PIN…
            </button>
          )}
        </div>
      ) : (
        <form
          className="lock-settings__form"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          {form !== 'enable' && <PinField label="Current PIN" value={current} onChange={setCurrent} autoFocus />}
          {needsNew && (
            <>
              <PinField label={form === 'change' ? 'New PIN (4–8 digits)' : 'PIN (4–8 digits)'} value={next} onChange={setNext} autoFocus={form === 'enable'} />
              <PinField label="Once more" value={confirm} onChange={setConfirm} />
              <label className="pin-field">
                <span className="pin-field__label">Hint (optional, shown when locked)</span>
                <input className="pin-field__input pin-field__input--text" value={hint} maxLength={60} onChange={(e) => setHint(e.target.value)} />
              </label>
            </>
          )}
          {needsNew && next.length > 0 && confirm.length > 0 && newProblem && <p className="prefs__problem">{newProblem}</p>}
          <div className="lock-settings__actions">
            <button type="button" className="slip__quiet-action" onClick={() => reset(null)}>
              Cancel
            </button>
            <button type="submit" className="brass-button" disabled={!canSubmit}>
              {form === 'enable' ? 'Set PIN' : form === 'change' ? 'Change PIN' : 'Remove PIN'}
            </button>
          </div>
        </form>
      )}
      {message && (
        <p className="prefs__message" role="status">
          {message}
        </p>
      )}
      <p className="prefs__fineprint">
        The PIN keeps MEMOIRIUM closed. It does not encrypt your entries or photographs, which stay stored in this
        browser as before. Only a salted PBKDF2 hash of the PIN is kept, never the PIN itself.
      </p>
    </div>
  );
}
