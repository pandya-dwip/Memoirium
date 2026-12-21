# components/lock — M4

| File | Role |
| --- | --- |
| `LockScreen.tsx` | Engraved plate over the closed book asking for the PIN; shows the hint, wrong-PIN and pause messages. |
| `PinField.tsx` | Digits-only password field (4–8 digits). |

The lock keeps the app closed; it does **not** encrypt anything. See `src/services/lock/lock.service.ts`.
