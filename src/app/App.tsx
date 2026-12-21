import { motion } from 'framer-motion';
import { BookLock } from 'lucide-react';
import { APP_CONFIG } from './app.config';
import { FoundationStatus } from '@/components/common/FoundationStatus';
import { useDatabaseStartup } from '@/hooks/useDatabaseStartup';

/**
 * M1 placeholder. Confirms React, Tailwind tokens, fonts, Framer Motion, Lucide and IndexedDB
 * are all wired. Replaced by the desk scene and diary in M2.
 */
export function App() {
  const database = useDatabaseStartup();

  return (
    <main className="grid min-h-full place-items-center p-6">
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8 }}
        className="w-full max-w-md text-center"
      >
        <BookLock aria-hidden className="mx-auto size-12 text-gold-400" strokeWidth={1.25} />
        <h1 className="text-display-title mt-4 text-4xl text-gold-300">{APP_CONFIG.name}</h1>
        <p className="mt-2 font-hand text-2xl text-parchment-200">Every day deserves a page.</p>
        <p className="mt-6 font-body text-sm tracking-wide text-bronze-400">
          {APP_CONFIG.milestone} · v{APP_CONFIG.version}
        </p>
        <FoundationStatus database={database} />
      </motion.section>
    </main>
  );
}
