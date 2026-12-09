import type { ButtonHTMLAttributes, ReactNode } from "react";

import { cn } from "@/lib/utils";

import styles from "./menu-shell.module.css";

type MenuWidth = "default" | "wide" | "missions" | "map";
type MenuAlign = "center" | "corner";

type MenuShellProps = {
  children: ReactNode;
  label?: string;
  width?: MenuWidth;
  align?: MenuAlign;
  status?: ReactNode;
  fadeIn?: boolean;
  panelClassName?: string;
};

const PANEL_WIDTHS: Record<MenuWidth, string> = {
  default: "max-w-[560px]",
  wide: "max-w-[920px]",
  missions: "max-w-[760px]",
  map: "max-w-[1320px]",
};

export function MenuShell({
  children,
  label,
  width = "default",
  align = "center",
  status,
  fadeIn = false,
  panelClassName,
}: MenuShellProps) {
  const corner = align === "corner";

  return (
    <div
      className={cn(
        styles.overlay,
        fadeIn && styles.fadeIn,
        "absolute inset-0 z-10 flex overflow-y-auto px-6 pb-[max(24px,env(safe-area-inset-bottom))] min-[920px]:px-8",
        status
          ? "pt-[max(72px,calc(env(safe-area-inset-top)+56px))]"
          : "pt-[max(24px,env(safe-area-inset-top))]",
        corner
          ? "items-end justify-start min-[920px]:px-[72px] min-[920px]:pb-[72px]"
          : "items-center justify-center",
      )}
      role="dialog"
      aria-modal="true"
      aria-label={label}
    >
      <FeedCorners />
      {corner && <MenuReticle />}
      {status}
      <div
        className={cn(
          styles.panel,
          "relative w-full",
          corner ? "text-left" : "text-center",
          PANEL_WIDTHS[width],
          panelClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}

function FeedCorners() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0">
      <span className={cn(styles.corner, styles.topLeft)} />
      <span className={cn(styles.corner, styles.topRight)} />
      <span className={cn(styles.corner, styles.bottomLeft)} />
      <span className={cn(styles.corner, styles.bottomRight)} />
    </div>
  );
}

/** Dissolves the menu backdrop when the pause menu closes into gameplay. */
export function MenuResumeVeil() {
  return (
    <div aria-hidden="true" className={cn(styles.overlay, styles.resumeVeil)} />
  );
}

function MenuReticle() {
  return (
    <div
      aria-hidden="true"
      className={cn(styles.reticle, "max-[919px]:hidden")}
    >
      <span className={cn(styles.corner, styles.topLeft)} />
      <span className={cn(styles.corner, styles.topRight)} />
      <span className={cn(styles.corner, styles.bottomLeft)} />
      <span className={cn(styles.corner, styles.bottomRight)} />
    </div>
  );
}

export function MenuStatusBar({
  items,
  children,
}: {
  items: string[];
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        styles.statusBar,
        "fixed inset-x-0 top-0 z-[1] flex min-h-14 items-center gap-6 px-6 pt-[env(safe-area-inset-top)] font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-ui-text/75 min-[920px]:gap-8 min-[920px]:px-10",
      )}
    >
      {items.map((item, index) => (
        <span
          key={item}
          className={cn(
            "flex items-center gap-2.5 whitespace-nowrap",
            index === 0 && "text-ui-primary",
            index > 1 && "max-[719px]:hidden",
          )}
        >
          {index === 0 && <span className={styles.liveDot} />}
          {item}
        </span>
      ))}
      {children ? (
        <span className="ml-auto flex items-center gap-5 max-[719px]:hidden">
          {children}
        </span>
      ) : null}
    </div>
  );
}

export function MenuKey({
  keys,
  children,
}: {
  keys: string;
  children: ReactNode;
}) {
  return (
    <span className="flex items-center gap-2 whitespace-nowrap">
      <kbd className={styles.key}>{keys}</kbd>
      {children}
    </span>
  );
}

export function MenuPanel({ children }: { children: ReactNode }) {
  return (
    <div
      className={cn(
        styles.cornerPanel,
        "w-full max-w-[520px] p-6 min-[920px]:p-9",
      )}
    >
      {children}
    </div>
  );
}

export function MenuHeading({
  kicker,
  title,
  subtitle,
  small = false,
}: {
  kicker?: string;
  title: string;
  subtitle?: string;
  small?: boolean;
}) {
  return (
    <>
      {kicker ? (
        <div className="font-mono text-[11px] font-semibold uppercase leading-[1.2] tracking-[0.24em] text-ui-text/70">
          {`// ${kicker}`}
        </div>
      ) : null}
      <h1
        className={cn(
          "mb-1.5 mt-3 font-bold uppercase leading-[0.86] tracking-[0.02em] text-hud-bone text-[clamp(56px,8vw,96px)]",
          small && "text-[clamp(32px,5vw,52px)]",
        )}
      >
        {title}
      </h1>
      {subtitle ? (
        <p className="mb-7 font-mono text-[12px] uppercase leading-[1.5] tracking-[0.16em] opacity-75">
          {subtitle}
        </p>
      ) : null}
    </>
  );
}

export function MenuActions({
  children,
  row = false,
  stretch = false,
}: {
  children: ReactNode;
  row?: boolean;
  stretch?: boolean;
}) {
  return (
    <div
      className={cn(
        "mt-[26px] flex flex-col gap-2.5",
        stretch ? "items-stretch" : "items-center",
        row && "flex-row flex-wrap justify-center",
      )}
    >
      {children}
    </div>
  );
}

type MenuButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  active?: boolean;
  detail?: string;
};

export function MenuButton({
  active = false,
  detail,
  type = "button",
  className,
  children,
  ...props
}: MenuButtonProps) {
  return (
    <button
      {...props}
      type={type}
      data-active={active}
      className={cn(styles.menuButton, className)}
    >
      <span aria-hidden="true" className={styles.marker}>
        ▸
      </span>
      <span className="flex-1">{children}</span>
      {detail ? (
        <span className="text-[10px] tracking-[0.12em] opacity-80">
          {detail}
        </span>
      ) : null}
    </button>
  );
}

export function MenuHint({ children }: { children: ReactNode }) {
  return (
    <div className="mt-[22px] font-mono text-[11px] uppercase leading-[1.6] tracking-[0.16em] opacity-60">
      {children}
    </div>
  );
}

export function StatBar({
  label,
  value,
  fill,
}: {
  label: string;
  value: string;
  fill: number;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 font-mono text-[10px] font-semibold leading-none tracking-[0.14em]">
        <span>{label}</span>
        <span className="tracking-[0.06em] opacity-85">{value}</span>
      </div>
      <div className="mt-[7px] h-1 bg-ui-secondary/25">
        <span
          className="block h-full bg-gradient-to-r from-ui-primary/80 to-ui-primary transition-[width] duration-[180ms] ease-out"
          style={{ width: `${fill * 100}%` }}
        />
      </div>
    </div>
  );
}
