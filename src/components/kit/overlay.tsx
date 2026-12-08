"use client";

import { useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useDismissableOverlay } from "@/components/ui/use-focus-trap";
import { useMounted } from "@/components/ui/use-mounted";
import { IconButton } from "./button";
import { T } from "./layout";

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const mounted = useMounted();
  useDismissableOverlay(ref, open, onClose);

  if (!mounted || !open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined}>
      <div className="anim-fade absolute inset-0 bg-overlay/45" onClick={onClose} aria-hidden="true" />
      <div ref={ref} className={cn("anim-pop relative w-full max-w-[440px] rounded-xl bg-surface shadow-overlay", className)}>
        <div className="px-5 pt-5">
          <h2 className="text-base font-semibold text-fg">{title}</h2>
          {description && <p className="mt-1 text-[13.5px] leading-5 text-fg-muted">{description}</p>}
        </div>
        {children && <div className="px-5 pt-4">{children}</div>}
        <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3.5">{footer}</div>
      </div>
    </div>,
    document.body,
  );
}

export function Sheet({
  open,
  onClose,
  title,
  description,
  eyebrow,
  children,
  footer,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  eyebrow?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const mounted = useMounted();
  useDismissableOverlay(ref, open, onClose);

  if (!mounted || !open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined}>
      <div className="anim-fade absolute inset-0 bg-overlay/45" onClick={onClose} aria-hidden="true" />
      <div
        ref={ref}
        className={cn(
          "absolute inset-x-0 bottom-0 flex max-h-[92%] flex-col rounded-t-2xl bg-surface shadow-overlay anim-up",
          "md:inset-y-0 md:left-auto md:right-0 md:h-full md:max-h-none md:w-[460px] md:max-w-full md:rounded-none md:anim-left",
          className,
        )}
      >
        <span className="mx-auto mt-2 h-1 w-10 rounded-full bg-line-strong md:hidden" aria-hidden="true" />
        <div className="flex items-start gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            {eyebrow && <p className={cn(T.label, "mb-1")}>{eyebrow}</p>}
            <h2 className="text-base font-semibold text-fg">{title}</h2>
            {description && <p className="mt-0.5 text-[13px] leading-[18px] text-fg-muted">{description}</p>}
          </div>
          <IconButton icon={<X size={14} aria-hidden="true" />} label="Close" size="sm" onClick={onClose} />
        </div>
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer && <div className="border-t border-line bg-surface px-5 py-3.5">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
