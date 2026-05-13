'use client';

import React from 'react';

export type ModalPriority = 'critical' | 'high' | 'medium' | 'low';

export interface QueuedModal {
  id: string;
  priority: ModalPriority;
  component: React.ReactNode;
  dismissable: boolean;
  onDismiss?: () => void;
}

class ModalQueueManager {
  private queue: QueuedModal[] = [];
  private listeners: Set<() => void> = new Set();

  push(modal: QueuedModal) {
    // Insert by priority: critical first
    const priorityOrder: ModalPriority[] = ['critical', 'high', 'medium', 'low'];
    
    // Check if modal with same ID already exists to avoid duplicates
    if (this.queue.some(m => m.id === modal.id)) return;

    const insertAt = this.queue.findIndex(
      m => priorityOrder.indexOf(m.priority) > priorityOrder.indexOf(modal.priority)
    );
    
    if (insertAt === -1) {
      this.queue.push(modal);
    } else {
      this.queue.splice(insertAt, 0, modal);
    }
    this.notify();
  }

  dismiss(id: string) {
    const modal = this.queue.find(m => m.id === id);
    if (modal?.onDismiss) modal.onDismiss();
    this.queue = this.queue.filter(m => m.id !== id);
    this.notify();
  }

  get current(): QueuedModal | null {
    return this.queue[0] ?? null;   // ONLY the first one is visible
  }

  get count(): number {
    return this.queue.length;
  }

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private notify() {
    this.listeners.forEach(fn => fn());
  }
}

export const modalQueue = new ModalQueueManager();
