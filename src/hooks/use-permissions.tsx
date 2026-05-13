'use client';

import React from 'react';
import { modalQueue } from '@/lib/ModalQueue';

export function usePermissions() {
  const requestPermission = (
    permission: string, 
    description: string, 
    onGrant: () => void, 
    onDeny?: () => void
  ) => {
    modalQueue.push({
      id: `perm-${permission}`,
      priority: 'high',
      dismissable: false,
      component: (
        <div className="permission-modal">
          <div className="perm-icon">🛡️</div>
          <h3>Permission Required</h3>
          <p className="perm-name">{permission}</p>
          <p className="perm-desc">{description}</p>
          
          <div className="perm-actions">
            <button className="btn-deny" onClick={() => {
              modalQueue.dismiss(`perm-${permission}`);
              if (onDeny) onDeny();
            }}>
              Deny
            </button>
            <button className="btn-grant" onClick={() => {
              modalQueue.dismiss(`perm-${permission}`);
              onGrant();
            }}>
              Allow Access
            </button>
          </div>

          <style jsx>{`
            .permission-modal { text-align: center; }
            .perm-icon { font-size: 3rem; margin-bottom: 1rem; }
            h3 { margin-bottom: 0.5rem; font-weight: 700; }
            .perm-name { font-weight: 600; color: var(--color-accent); margin-bottom: 1rem; text-transform: uppercase; letter-spacing: 0.1em; font-size: 0.8rem; }
            .perm-desc { color: rgba(255,255,255,0.6); font-size: 0.9rem; margin-bottom: 2rem; line-height: 1.5; }
            .perm-actions { display: flex; gap: 1rem; }
            .perm-actions button { flex: 1; padding: 0.75rem; border-radius: 8px; font-weight: 600; cursor: pointer; transition: opacity 0.2s; }
            .btn-deny { background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); color: #fff; }
            .btn-grant { background: var(--color-accent); border: none; color: #000; }
            button:hover { opacity: 0.8; }
          `}</style>
        </div>
      )
    });
  };

  return { requestPermission };
}
