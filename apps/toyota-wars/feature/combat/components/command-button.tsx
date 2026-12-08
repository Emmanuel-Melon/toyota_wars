import type { ButtonHTMLAttributes, ReactNode } from "react";

import { cn } from "@/lib/utils";

export function Keycap({ children }: { children: ReactNode }) {
  return (
    <kbd className="hud-keycap hud-rust-small">
      {typeof children === "string" ? children.toUpperCase() : children}
    </kbd>
  );
}

type CommandButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  shortcut?: string;
  icon?: ReactNode;
  active?: boolean;
};

export function CommandButton({
  label,
  shortcut,
  icon,
  active,
  className,
  ...props
}: CommandButtonProps) {
  return (
    <button
      type="button"
      className={cn("hud-command", className)}
      data-active={Boolean(active)}
      aria-pressed={Boolean(active)}
      aria-keyshortcuts={shortcut}
      {...props}
    >
      {shortcut && <Keycap>{shortcut}</Keycap>}
      {icon && (
        <span className="hud-command-icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <span>{label}</span>
    </button>
  );
}
