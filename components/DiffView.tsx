"use client";

import { diffWords } from "diff";

interface DiffViewProps {
  original: string;
  modified: string;
}

export function DiffView({ original, modified }: DiffViewProps) {
  const changes = diffWords(original, modified);

  return (
    <div className="text-sm leading-relaxed font-serif">
      {changes.map((change, i) => {
        if (change.added) {
          return (
            <span key={i} className="diff-add">
              {change.value}
            </span>
          );
        }
        if (change.removed) {
          return (
            <span key={i} className="diff-remove">
              {change.value}
            </span>
          );
        }
        return <span key={i}>{change.value}</span>;
      })}
    </div>
  );
}
