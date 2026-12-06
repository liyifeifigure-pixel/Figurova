import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type ComponentProps } from "react";
import { cn } from "@/lib/utils";

const cardVariants = cva(
  "flex min-w-0 flex-col rounded-lg border border-outline bg-card transition-[filter] duration-fast",
  {
    variants: {
      elevation: {
        elevated: "shadow-1",
        flat: "shadow-none",
      },
      density: {
        comfortable: "gap-4 p-5",
        compact: "gap-3 p-4",
      },
      interactive: {
        true: "cursor-pointer hover:brightness-[0.97]",
        false: "",
      },
    },
    defaultVariants: { elevation: "elevated", density: "comfortable", interactive: false },
  },
);

export interface CardProps
  extends ComponentProps<"div">,
    VariantProps<typeof cardVariants> {}

export const Card = forwardRef<HTMLDivElement, CardProps>(
  ({ className, elevation, density, interactive, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(cardVariants({ elevation, density, interactive }), className)}
      {...props}
    />
  ),
);
Card.displayName = "Card";

export const CardHeader = forwardRef<HTMLDivElement, ComponentProps<"div">>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn("flex min-w-0 flex-col gap-1", className)} {...props} />
  ),
);
CardHeader.displayName = "CardHeader";

export const CardTitle = forwardRef<HTMLHeadingElement, ComponentProps<"h3">>(
  ({ className, ...props }, ref) => (
    <h3
      ref={ref}
      className={cn("truncate text-h4 text-foreground", className)}
      {...props}
    />
  ),
);
CardTitle.displayName = "CardTitle";

export const CardSubtitle = forwardRef<HTMLSpanElement, ComponentProps<"span">>(
  ({ className, ...props }, ref) => (
    <span ref={ref} className={cn("truncate text-caption text-muted", className)} {...props} />
  ),
);
CardSubtitle.displayName = "CardSubtitle";

export const CardContent = forwardRef<HTMLDivElement, ComponentProps<"div">>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn("text-body text-foreground [overflow-wrap:break-word]", className)}
      {...props}
    />
  ),
);
CardContent.displayName = "CardContent";

export const CardFooter = forwardRef<HTMLDivElement, ComponentProps<"div">>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn("flex min-w-0 items-center gap-3", className)} {...props} />
  ),
);
CardFooter.displayName = "CardFooter";