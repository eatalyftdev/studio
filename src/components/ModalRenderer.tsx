'use client';

import React, { useSyncExternalStore } from 'react';
import { modalQueue } from '@/lib/ModalQueue';
import { AnimatePresence, motion } from 'framer-motion';

export function ModalRenderer() {
  // Re-renders only when the queue changes
  const current = useSyncExternalStore(
    (callback) => modalQueue.subscribe(callback),
    () => modalQueue.current,
    () => null // Server-side snapshot
  );

  const count = useSyncExternalStore(
    (callback) => modalQueue.subscribe(callback),
    () => modalQueue.count,
    () => 0 // Server-side snapshot
  );


  return (
    <AnimatePresence mode="wait">
      {current && (
        <div key={current.id} className="modal-root">
          {/* Single backdrop — never stacked */}
          <motion.div
            key="backdrop"
            className="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => current.dismissable && modalQueue.dismiss(current.id)}
          />
          {/* Single modal container */}
          <motion.div
            key={current.id}
            className="modal-container"
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ duration: 0.18, ease: [0.4, 0, 0.2, 1] }}
          >
            {current.component}
            {count > 1 && (
              <div className="modal-queue-indicator">
                {count - 1} more notification{count > 2 ? 's' : ''} waiting
              </div>
            )}
          </motion.div>

          <style jsx>{`
            .modal-root {
              position: fixed;
              inset: 0;
              z-index: 1000;
              display: flex;
              align-items: center;
              justify-content: center;
              pointer-events: none;
            }
            .modal-backdrop {
              position: fixed;
              inset: 0;
              background: rgba(0,0,0,0.6);
              backdrop-filter: blur(4px);
              z-index: 1000;
              pointer-events: auto;
            }
            .modal-container {
              position: relative;
              z-index: 1001;
              width: min(92vw, 480px);
              background: #1a1a2e;
              border: 1px solid rgba(255,255,255,0.08);
              border-radius: 16px;
              padding: 2rem;
              box-shadow: 0 24px 64px rgba(0,0,0,0.5);
              pointer-events: auto;
            }
            .modal-queue-indicator {
              margin-top: 1rem;
              text-align: center;
              font-size: 0.75rem;
              color: rgba(255,255,255,0.3);
            }
          `}</style>
        </div>
      )}
    </AnimatePresence>
  );
}
