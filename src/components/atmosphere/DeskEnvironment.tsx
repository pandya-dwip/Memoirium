import type { CSSProperties, ReactNode } from 'react';
import { ASSETS } from '@/services/assets/asset.manifest';
import { Lighting } from './Lighting';

interface DeskEnvironmentProps {
  children: ReactNode;
}

const deskStyle = { '--tex-wood': `url("${ASSETS.textures.deskWood}")` } as CSSProperties;

/**
 * The old walnut desk the diary rests on. Layers, bottom to top:
 * wood grain → varnish sheen and wear → candlelight pool → [the diary] → vignette → dust motes.
 * The diary sits between the light and the vignette, so it is lit by the same light as the wood.
 */
export function DeskEnvironment({ children }: DeskEnvironmentProps) {
  return (
    <main className="desk" style={deskStyle}>
      <div className="desk-surface" aria-hidden />
      <div className="desk-candlelight" aria-hidden />
      <div className="desk-stage">{children}</div>
      <Lighting />
    </main>
  );
}
