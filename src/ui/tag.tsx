import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type ComponentProps } from "react";
import { Icon } from "./icon";
import { cn } from "@/lib/utils";

const tagVariants = cva(
  "inline-flex h-chip shrink-0 items-center justify-center gap-1 whitespace-nowrap border border-transparent px-2 text-caption transition-colors duration-fast",
  {
    variants: {
      variant: {
        soft: "rounded-full bg-secondary-container text-secondary-foreground",
        solid: "rounded-sm bg-primary text-primary-foreground",
        outline: "rounded-sm border-outline text-foreground",
      },
    },
    defaultVariants: { variant: "soft" },
  },
);

export interface TagProps
  extends ComponentProps<"span">,
    VariantProps<typeof tagVariants> {
  onDismiss?: () => void;
  dismissLabel?: string;
}

export const Tag = forwardRef<HTMLSpanElement, TagProps>(
  ({ className, variant, children, onDismiss, dismissLabel = "移除", ...props }, ref) => (
    <span ref={ref} className={cn(tagVariants({ variant }), className)} {...props}>
      {children}
      {onDismiss ? (
        <button
          type="button"
          aria-label={dismissLabel}
          onClick={onDismiss}
          className="ml-0.5 inline-flex h-3.5 w-3.5 items-center justify-center rounded-full hover:bg-interactive-hover"
        >
          <Icon name="close" size={12} />
        </button>
      ) : null}
    </span>
  ),
);
Tag.displayName = "Tag";