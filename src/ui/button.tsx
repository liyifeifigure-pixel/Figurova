import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap font-semibold transition-colors duration-fast disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        solid: "bg-primary text-primary-foreground hover:bg-primary-hover",
        soft: "bg-secondary-container text-secondary-foreground hover:bg-surface-container-high",
        outline:
          "border border-outline bg-transparent text-foreground hover:bg-surface-container",
        ghost: "bg-transparent text-foreground hover:bg-surface-container",
        danger: "bg-error text-error-foreground hover:opacity-90",
      },
      size: {
        sm: "h-control-sm min-w-control-sm px-3 text-caption",
        md: "h-control min-w-control px-4 text-body",
        lg: "h-control-lg min-w-control-lg px-5 text-lead",
      },
      shape: {
        rounded: "rounded-md",
        pill: "rounded-full",
      },
      iconOnly: {
        true: "min-w-0 px-0",
        false: "",
      },
    },
    compoundVariants: [
      { iconOnly: true, size: "sm", class: "w-control-sm" },
      { iconOnly: true, size: "md", class: "w-control" },
      { iconOnly: true, size: "lg", class: "w-control-lg" },
    ],
    defaultVariants: { variant: "solid", size: "md", shape: "rounded", iconOnly: false },
  },
);

export interface ButtonProps
  extends ComponentProps<"button">,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, shape, iconOnly, asChild = false, type, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : (type ?? "button")}
        className={cn(buttonVariants({ variant, size, shape, iconOnly }), className)}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";