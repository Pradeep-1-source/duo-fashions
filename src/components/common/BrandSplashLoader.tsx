import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

export function BrandSplashLoader() {
  const [show, setShow] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reduced) return false;
    }
    return true;
  });

  useEffect(() => {
    if (!show) return;
    const timer = window.setTimeout(() => setShow(false), 950);
    return () => window.clearTimeout(timer);
  }, [show]);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="df-brand-splash"
          data-testid="brand-splash-loader"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.42, ease: [0.22, 1, 0.36, 1] } }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#141414] text-white px-6 select-none"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col items-center text-center space-y-5"
          >
            {/* Golden Aura & DUO FASHIONS Emblem */}
            <div className="relative flex items-center justify-center">
              <motion.div
                animate={{ scale: [1, 1.08, 1], opacity: [0.45, 0.85, 0.45] }}
                transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute -inset-3 rounded-[30px] border border-[#C8AE86]/45"
              />
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-[24px] bg-white p-2 shadow-[0_18px_50px_rgba(200,174,134,0.28)] overflow-hidden flex items-center justify-center">
                <img
                  src="/images/duo-logo.jpg"
                  alt="DUO FASHIONS"
                  className="w-full h-full object-contain"
                />
              </div>
            </div>

            {/* Brand Wordmark */}
            <div className="space-y-1.5">
              <p className="font-display text-xl sm:text-2xl font-bold uppercase tracking-[0.28em] text-white">
                DUO <span className="text-[#DFC18D]">FASHIONS</span>
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#A89F91]">
                Plain Tees · Unique Tees
              </p>
            </div>

            {/* Refined Gold Progress Sweep */}
            <div className="w-40 h-[2px] rounded-full bg-white/15 overflow-hidden">
              <motion.div
                initial={{ x: '-100%' }}
                animate={{ x: '0%' }}
                transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
                className="w-full h-full bg-gradient-to-r from-[#9E7E52] via-[#DFC18D] to-[#9E7E52]"
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
