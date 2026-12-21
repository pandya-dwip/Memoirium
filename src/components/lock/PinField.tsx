import type { Ref } from 'react';

interface PinFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
  ref?: Ref<HTMLInputElement>;
}

/** A PIN typed on an engraved line: digits only, 4–8, never shown. */
export function PinField({ label, value, onChange, autoFocus = false, ref }: PinFieldProps) {
  return (
    <label className="pin-field">
      <span className="pin-field__label">{label}</span>
      <input
        ref={ref}
        className="pin-field__input"
        type="password"
        inputMode="numeric"
        autoComplete="off"
        pattern="[0-9]{4,8}"
        maxLength={8}
        value={value}
        data-autofocus={autoFocus ? '' : undefined}
        autoFocus={autoFocus}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, 8))}
      />
    </label>
  );
}
