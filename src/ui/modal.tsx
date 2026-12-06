import * as DialogPrimitive from "@radix-ui/react-dialog";
import { forwardRef, type ComponentProps } from "react";
import { Icon } from "./icon";
import { cn } from "@/lib/utils";

export const Modal = DialogPrimitive.Root;
export const ModalTrigger = DialogPrimitive.Trigger;
export const ModalClose = DialogPrimitive.Close;
export const ModalPortal = DialogPrimitive.Portal;

export const ModalOverlay = forwardRef<
  HTMLDivElement,
  ComponentProps<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn("fig-overlay fixed inset-0 z-50 bg-scrim", className)}
    {...props}
  />
));
ModalOverlay.displayName = "ModalOverlay";

export interface ModalContentProps
  extends ComponentProps<typeof DialogPrimitive.Content> {
  size?: "sm" | "md";
  showClose?: boolean;
}

export const ModalContent = forwardRef<HTMLDivElement, ModalContentProps>(
  ({ className, size = "md", showClose = true, children, ...props }, ref) => (
    <ModalPortal>
      <ModalOverlay />
      <DialogPrimitive.Content
        ref={ref}
        className={cn(
          "fig-modal fixed left-1/2 top-1/2 z-50 flex w-[calc(100vw-32px)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-md bg-surface text-foreground shadow-4",
          size === "sm" ? "max-w-[360px]" : "max-w-[480px]",
          className,
        )}
        {...props}
      >
        {children}
        {showClose ? (
          <DialogPrimitive.Close className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-sm text-muted transition-colors duration-fast hover:bg-interactive-hover">
            <Icon name="close" size={20} />
            <span className="sr-only">关闭</span>
          </DialogPrimitive.Close>
        ) : null}
      </DialogPrimitive.Content>
    </ModalPortal>
  ),
);
ModalContent.displayName = "ModalContent";

export const ModalHeader = forwardRef<HTMLDivElement, ComponentProps<"div">>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn("flex items-center justify-between gap-3 px-4 pb-2 pt-4", className)}
      {...props}
    />
  ),
);
ModalHeader.displayName = "ModalHeader";

export const ModalTitle = forwardRef<
  HTMLHeadingElement,
  ComponentProps<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn("text-h4 text-foreground", className)}
    {...props}
  />
));
ModalTitle.displayName = "ModalTitle";

export const ModalDescription = forwardRef<
  HTMLParagraphElement,
  ComponentProps<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-body text-muted", className)}
    {...props}
  />
));
ModalDescription.displayName = "ModalDescription";

export const ModalBody = forwardRef<HTMLDivElement, ComponentProps<"div">>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn("px-4 py-3 text-body text-muted", className)} {...props} />
  ),
);
ModalBody.displayName = "ModalBody";

export const ModalFooter = forwardRef<HTMLDivElement, ComponentProps<"div">>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn("flex justify-end gap-2 px-4 pb-4 pt-3", className)}
      {...props}
    />
  ),
);
ModalFooter.displayName = "ModalFooter";