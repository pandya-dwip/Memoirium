import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { checkPin, pendingLockout } from '@/services/lock/lock.service';
import { formatWait } from '@/utils/formatting.utils';
import { PinField } from './PinField';

interface LockScreenProps {
  hint: string | null;
  onUnlocked: () => void;
  onCancel: () => void;
}

/**
 * Asked for when the clasp of a locked diary is touched: a small engraved plate over the closed
 * book. Wrong PINs are counted; after five, attempts pause (30 s, then longer), even across
 * reloads. Nothing about the diary is shown until the PIN is right.
 */
export function LockScreen({ hint, onUnlocked, onCancel }: LockScreenProps) {
  const [pin, setPin] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [waitUntil, setWaitUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [checking, setChecking] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
  }, []);

  // A pause begun before this plate appeared (or before a reload) is shown at once.
  useEffect(() => {
    let cancelled = false;
    pendingLockout()
      .then((ms) => {
        if (cancelled || ms <= 0) return;
        setNow(Date.now());
        setWaitUntil(Date.now() + ms);
        setMessage('Too many wrong PINs.');
      })
      .catch((error: unknown) => console.error('[memoirium] Could not read the lock state', error));
    return () => {
      cancelled = true;
    };
  }, []);

  // A one-second tick only while a pause is running.
  const waiting = Math.max(0, waitUntil - now);
  useEffect(() => {
    if (waitUntil <= Date.now()) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waitUntil]);

  const submit = async () => {
    if (checking || waiting > 0 || pin.length < 4) return;
    setChecking(true);
    const result = await checkPin(pin).catch((error: unknown) => {
      console.error('[memoirium] Could not check the PIN', error);
      return null;
    });
    setChecking(false);
    setPin('');
    if (!result) {
      setMessage('The PIN could not be checked. Please try again.');
      return;
    }
    if (result.ok) {
      onUnlocked();
      return;
    }
    setNow(Date.now());
    setWaitUntil(Date.now() + result.retryInMs);
    setMessage(result.reason === 'throttled' ? 'Too many wrong PINs.' : result.retryInMs > 0 ? 'That is not the PIN. Too many wrong PINs.' : 'That is not the PIN.');
    input.current?.focus();
  };

  return (
    <div className="lock-screen" data-diary-control>
      <motion.form
        className="lock-plate"
        role="dialog"
        aria-modal="true"
        aria-labelledby="lock-title"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            onCancel();
          }
        }}
      >
        <p id="lock-title" className="lock-plate__title">
          This diary is locked
        </p>
        <PinField ref={input} label="Enter your PIN" value={pin} onChange={setPin} />
        {hint && <p className="lock-plate__hint">Hint: {hint}</p>}
        <p className="lock-plate__message" role="alert">
          {message}
          {waiting > 0 && ` Try again in ${formatWait(waiting)}.`}
        </p>
        <div className="lock-plate__actions">
          <button type="button" className="slip__quiet-action" onClick={onCancel}>
            Not now
          </button>
          <button type="submit" className="brass-button" disabled={checking || waiting > 0 || pin.length < 4}>
            {checking ? 'Checking…' : 'Open'}
          </button>
        </div>
      </motion.form>
    </div>
  );
}
