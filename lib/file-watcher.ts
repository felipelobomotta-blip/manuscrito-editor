// lib/file-watcher.ts
// chokidar singleton for watching manuscript book directories.
// Module-level watcher and watchedPaths MUST be at module scope — never inside a function.
// Emits "file-change" events on eventBus when .md files change.
// Source: RESEARCH.md "File Watcher — Full Module" + CONTEXT.md D-06, D-07 + PITFALLS.md P9, P10

import chokidar from "chokidar";
import { eventBus, type FileChangeEvent } from "./event-bus";

// Module-scope variables — critical: never re-declare inside a function (Pitfall 4).
let watcher: ReturnType<typeof chokidar.watch> | null = null;
const watchedPaths = new Set<string>();

function onFsEvent(type: FileChangeEvent["type"]) {
  return (filePath: string): void => {
    // Only emit for .md files — ignore lock files, .git metadata, temp files.
    if (!filePath.endsWith(".md")) return;
    eventBus.emit("file-change", { path: filePath, type } satisfies FileChangeEvent);
  };
}

/**
 * Start watching a book directory for .md file changes.
 * Per D-06: only the active book is watched. Call unwatchBook before switching books.
 * Idempotent: calling watchBook(path) twice does nothing the second time.
 *
 * awaitWriteFinish.stabilityThreshold=300 prevents false positives from Windows
 * LastAccessTime updates (Pitfall 2) and partial-write reads (Pitfall 3).
 */
export function watchBook(bookPath: string): void {
  if (watchedPaths.has(bookPath)) return;
  watchedPaths.add(bookPath);

  if (!watcher) {
    watcher = chokidar.watch(bookPath, {
      ignoreInitial: true,          // do not emit for existing files at startup
      depth: 3,                     // watch up to 3 directory levels deep
      awaitWriteFinish: {
        stabilityThreshold: 300,   // ms file must be stable before emitting — Windows guard
        pollInterval: 100,
      },
      ignored: /(^|[/\\])\..|(node_modules)/, // ignore dotfiles and node_modules
    });
    watcher.on("change", onFsEvent("change"));
    watcher.on("add",    onFsEvent("add"));
    watcher.on("unlink", onFsEvent("unlink"));
  } else {
    // Watcher already running — add new path to existing instance.
    watcher.add(bookPath);
  }
}

/**
 * Stop watching a book directory.
 * Call when the user switches to a different book (per D-06).
 */
export function unwatchBook(bookPath: string): void {
  if (!watcher || !watchedPaths.has(bookPath)) return;
  watcher.unwatch(bookPath);
  watchedPaths.delete(bookPath);
}

/**
 * Close the chokidar watcher entirely and reset state.
 * Called on server shutdown from session-store.ts cleanupAll or test teardown.
 */
export async function closeWatcher(): Promise<void> {
  if (watcher) {
    await watcher.close();
    watcher = null;
    watchedPaths.clear();
  }
}
