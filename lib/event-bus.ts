// lib/event-bus.ts
// Module-level singleton — one EventEmitter instance per Node.js process.
// Import-cached by Node.js module system: safe to import from multiple Route Handlers.
// Source: RESEARCH.md "EventBus — Full Module"

import { EventEmitter } from "events";

export interface FileChangeEvent {
  path: string;   // absolute filesystem path to changed file
  type: "change" | "add" | "unlink";
}

// Single shared event channel for the entire server process.
// file-watcher.ts emits here; Phase 2 SSE route subscribes here.
export const eventBus = new EventEmitter();

// Cap at 50 listeners — one per concurrent SSE connection.
// Prevents Node.js memory-leak warning without hiding real leaks.
eventBus.setMaxListeners(50);
