"use client";

export function IconButton({
  label,
  danger,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string; danger?: boolean }) {
  return (
    <button
      {...props}
      type="button"
      title={label}
      aria-label={label}
      className={`rounded-md p-2 text-zinc-500 transition-colors disabled:opacity-40 ${
        danger
          ? "hover:bg-green-500/10 hover:text-green-400"
          : "hover:bg-panel-raised hover:text-zinc-200"
      }`}
    >
      {children}
    </button>
  );
}
