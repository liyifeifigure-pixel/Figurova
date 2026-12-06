import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type ComponentProps } from "react";
import { Icon, type IconName } from "./icon";
import { cn } from "@/lib/utils";

/** 竖向侧栏容器（应用外壳左侧导航）。 */
export const NavRail = forwardRef<HTMLElement, ComponentProps<"nav">>(
  ({ className, ...props }, ref) => (
    <nav
      ref={ref}
      className={cn(
        "flex w-sidebar shrink-0 flex-col gap-4 border-r border-outline bg-sidebar p-4",
        className,
      )}
      {...props}
    />
  ),
);
NavRail.displayName = "NavRail";

/** 横向导航条（Figuric `.nav`）。 */
export const NavBar = forwardRef<HTMLElement, ComponentProps<"nav">>(
  ({ className, ...props }, ref) => (
    <nav
      ref={ref}
      className={cn(
        "flex min-w-0 flex-1 items-center gap-4 rounded-md border border-outline bg-surface px-4 py-2",
        className,
      )}
      {...props}
    />
  ),
);
NavBar.displayName = "NavBar";

export const NavBrand = forwardRef<HTMLAnchorElement, ComponentProps<"a">>(
  ({ className, ...props }, ref) => (
    <a
      ref={ref}
      className={cn(
        "inline-flex items-center gap-2 whitespace-nowrap font-bold text-foreground no-underline",
        className,
      )}
      {...props}
    />
  ),
);
NavBrand.displayName = "NavBrand";

export interface NavListProps extends ComponentProps<"ul"> {
  direction?: "row" | "column";
}

export const NavList = forwardRef<HTMLUListElement, NavListProps>(
  ({ className, direction = "column", ...props }, ref) => (
    <ul
      ref={ref}
      className={cn(
        "flex min-w-0 flex-1 list-none",
        direction === "column" ? "flex-col items-stretch gap-0.5" : "items-center gap-1",
        className,
      )}
      {...props}
    />
  ),
);
NavList.displayName = "NavList";

export const navItemVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-body leading-none no-underline transition-colors duration-fast",
  {
    variants: {
      active: {
        true: "bg-primary text-primary-foreground hover:bg-primary-hover",
        false: "text-foreground hover:bg-interactive-hover",
      },
    },
    defaultVariants: { active: false },
  },
);

export interface NavItemProps
  extends ComponentProps<"a">,
    VariantProps<typeof navItemVariants> {
  icon?: IconName;
  asChild?: boolean;
}

export const NavItem = forwardRef<HTMLAnchorElement, NavItemProps>(
  ({ className, icon, active, asChild = false, children, ...props }, ref) => {
    const Comp = asChild ? Slot : "a";
    return (
      <Comp
        ref={ref}
        aria-current={active ? "page" : undefined}
        className={cn(navItemVariants({ active }), className)}
        {...props}
      >
        {icon ? <Icon name={icon} size={20} className="shrink-0" /> : null}
        {children}
      </Comp>
    );
  },
);
NavItem.displayName = "NavItem";

export const NavLabel = forwardRef<HTMLDivElement, ComponentProps<"div">>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn("px-4 pb-1 pt-3 text-eyebrow uppercase text-muted", className)}
      {...props}
    />
  ),
);
NavLabel.displayName = "NavLabel";

export const NavActions = forwardRef<HTMLDivElement, ComponentProps<"div">>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn("ml-auto inline-flex items-center gap-2", className)} {...props} />
  ),
);
NavActions.displayName = "NavActions";