"use client";

interface FloatingToolbarProps {
  rect: DOMRect;
  onEdit: () => void;
}

export function FloatingToolbar({ rect, onEdit }: FloatingToolbarProps) {
  const left = rect.left + rect.width / 2;

  return (
    <div
      className="fixed z-50 -translate-x-1/2"
      style={{ top: `${rect.top - 45}px`, left: `${left}px` }}
    >
      <button
        onClick={onEdit}
        className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-800 border border-zinc-700 rounded-full text-sm font-medium text-zinc-200 hover:bg-zinc-700 hover:text-white transition-colors shadow-lg"
      >
        <span>&#9999;&#65039;</span>
        <span>Editar</span>
      </button>
    </div>
  );
}
