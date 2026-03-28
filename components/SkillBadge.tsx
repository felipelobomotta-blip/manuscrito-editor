"use client";

interface SkillBadgeProps {
  skill: string;
}

export function SkillBadge({ skill }: SkillBadgeProps) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-violet-900/40 border border-violet-700/50 text-violet-300 text-xs font-medium px-2 py-0.5">
      <span aria-hidden="true">\u26a1</span>
      {skill}
    </span>
  );
}
