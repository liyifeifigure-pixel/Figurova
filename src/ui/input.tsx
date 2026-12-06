import { forwardRef, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const sizeClasses = {
  sm: "h-control-sm gap-1.5 rounded-sm px-2.5 text-caption",
  md: "h-control gap-2 rounded-md px-3 text-body",
  lg: "h-control-lg gap-2 rounded-lg px-4 text-lead",
} as const;

export type InputSize = keyof typeof sizeClasses;

export interface InputProps extends Omit<ComponentProps<"input">, "size"> {
  size?: InputSize;
  invalid?: boolean;
  leading?: ReactNode;
  trailing?: ReactNode;
  wrapClassName?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    { className, wrapClassName, size = "md", invalid, leading, trailing, disabled, ...props },
    ref,
  ) => (
    <span
      className={cn(
        "flex items-center border border-outline bg-surface text-foreground transition-[border-color,box-shadow] duration-fast",
        "hover:border-primary focus-within:border-primary focus-within:shadow-[0_0_0_2px_var(--ring)]",
        sizeClasses[size],
        invalid && "border-error focus-within:border-error focus-within:shadow-[0_0_0_2px_var(--color-error)]",
        disabled && "cursor-not-allowed border-outline-variant bg-surface-container text-muted",
        wrapClassName,
      )}
    >
      {leading ? <span className="shrink-0 text-muted">{leading}</span> : null}
      <input
        ref={ref}
        disabled={disabled}
        className={cn(
          "min-w-0 flex-1 border-none bg-transparent text-inherit outline-none placeholder:text-muted disabled:cursor-not-allowed",
          className,
        )}
        {...props}
      />
      {trailing ? <span className="shrink-0 text-muted">{trailing}</span> : null}
    </span>
  ),
);
Input.displayName = "Input";