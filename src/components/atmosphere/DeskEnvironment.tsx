import type { CSSProperties, ReactNode } from 'react';
import { useAtmosphere } from '@/hooks/useAtmosphere';
import { ASSETS } from '@/services/assets/asset.manifest';
import { useSettings } from '@/store/settings.context';
import { Lighting } from './Lighting';

interface DeskEnvironmentProps {
  /** The diary: lit by the room. */
  children: ReactNode;
  /** Things kept within reach above the room's shading (desk tools, the lock), so they stay legible. */
  overlay?: ReactNode;
}

const deskStyle = { '--tex-wood': `url("${ASSETS.textures.deskWood}")` } as CSSProperties;

/**
 * The old walnut desk the diary rests on, lit for the time of day. Layers, bottom to top:
 * wood grain → daylight from the window (morning, afternoon) → candlelight pool (evening, night)
 * → [the diary and desk tools] → the room's shading and warmth → vignette → dust motes.
 *
 * The time of day is a `data-atmosphere` attribute; each light layer is always present and only
 * its opacity changes, with a slow CSS cross-fade (instant with reduced motion). No layer is
 * animated except the candle's flicker, and only when a candle is lit.
 */
export function DeskEnvironment({ children, overlay }: DeskEnvironmentProps) {
  const { settings } = useSettings();
  const period = useAtmosphere(settings.atmosphere);

  return (
    <main className="desk" style={deskStyle} data-atmosphere={period}>
      <div className="desk-surface" aria-hidden />
      <div className="desk-light desk-light--morning" aria-hidden />
      <div className="desk-light desk-light--afternoon" aria-hidden />
      <div className="desk-candlelight" aria-hidden>
        <div className="desk-candlelight__flame" />
      </div>
      <div className="desk-stage">{children}</div>
      <Lighting />
      {overlay && <div className="desk-overlay">{overlay}</div>}
    </main>
  );
}
