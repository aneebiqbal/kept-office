"use client";

import {
  forwardRef,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { AlertTriangle, Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { TONE, type Tone } from "./status";

export function fieldClasses(error?: boolean, disabled?: boolean) {
  return cn(
    "w-full rounded-md border bg-surface text-sm text-fg outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-fg-faint",
    error
      ? "border-danger focus:border-danger focus:ring-2 focus:ring-danger/20"
      : "border-line hover:border-line-strong focus:border-ring focus:ring-2 focus:ring-ring/20",
    disabled && "cursor-not-allowed bg-surface-2 opacity-50",
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  optional,
  children,
  className,
}: {
  label?: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  optional?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {label && (
        <label htmlFor={htmlFor} className="flex items-center gap-1.5 text-[13px] font-medium text-fg">
          {label}
          {required && <span className="text-danger" aria-hidden="true">*</span>}
          {optional && <span className="font-normal text-fg-faint">Optional</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="flex items-center gap-1 text-xs text-danger" role="alert">
          <AlertTriangle size={12} aria-hidden="true" />
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs leading-4 text-fg-faint">{hint}</p>
      ) : null}
    </div>
  );
}

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  error?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ error, className, disabled, ...rest }, ref) => (
    <input
      ref={ref}
      disabled={disabled}
      className={cn(fieldClasses(error, disabled), "h-9 px-3", className)}
      {...rest}
    />
  ),
);
Input.displayName = "Input";

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ error, className, disabled, ...rest }, ref) => (
    <textarea
      ref={ref}
      disabled={disabled}
      className={cn(
        fieldClasses(error, disabled),
        "min-h-[88px] resize-y px-3 py-2 leading-5",
        className,
      )}
      {...rest}
    />
  ),
);
Textarea.displayName = "Textarea";

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  error?: boolean;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ error, className, disabled, children, ...rest }, ref) => (
    <div className="relative">
      <select
        ref={ref}
        disabled={disabled}
        className={cn(
          fieldClasses(error, disabled),
          "h-9 cursor-pointer appearance-none pl-3 pr-8",
          className,
        )}
        {...rest}
      >
        {children}
      </select>
      <ChevronDown
        size={14}
        className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-fg-faint"
        aria-hidden="true"
      />
    </div>
  ),
);
Select.displayName = "Select";

export function Checkbox({
  id,
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  id: string;
  checked: boolean;
  onChange?: (checked: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <label htmlFor={id} className={cn("flex cursor-pointer items-start gap-2.5", disabled && "cursor-not-allowed opacity-50")}>
      <span className="relative mt-0.5">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange?.(e.target.checked)}
          className="peer sr-only"
        />
        <span
          className={cn(
            "grid h-4 w-4 place-items-center rounded border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-1 peer-focus-visible:ring-offset-surface",
            checked ? "border-primary bg-primary text-primary-fg" : "border-line-strong bg-surface",
          )}
        >
          {checked && <Check size={11} strokeWidth={3} aria-hidden="true" />}
        </span>
      </span>
      <span className="flex flex-col">
        <span className="text-sm text-fg">{label}</span>
        {description && <span className="text-xs text-fg-faint">{description}</span>}
      </span>
    </label>
  );
}

export function Switch({
  id,
  checked,
  onChange,
  label,
  className,
  disabled,
}: {
  id: string;
  checked: boolean;
  onChange?: (checked: boolean) => void;
  label?: ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <label
      htmlFor={id}
      className={cn(
        "inline-flex cursor-pointer select-none items-center gap-2",
        disabled && "cursor-not-allowed opacity-50",
        className,
      )}
    >
      <span className="relative inline-flex">
        <input
          id={id}
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange?.(e.target.checked)}
          className="peer sr-only"
        />
        <span
          className={cn(
            "h-5 w-9 rounded-full transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-surface",
            checked ? "bg-primary" : "bg-line-strong",
          )}
        />
        <span
          className={cn(
            "absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-surface shadow transition-transform",
            checked && "translate-x-4",
          )}
        />
      </span>
      {label && <span className="text-[13px] font-medium text-fg">{label}</span>}
    </label>
  );
}

export interface SegmentedOption {
  value: string;
  label?: ReactNode;
  icon?: ReactNode;
  title?: string;
  hideLabelSm?: boolean;
}

export function Segmented({
  options,
  value,
  onChange,
  size = "md",
  ariaLabel,
  className,
}: {
  options: SegmentedOption[];
  value: string;
  onChange: (value: string) => void;
  size?: "sm" | "md";
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        "inline-flex items-center gap-0.5 rounded-lg border border-line bg-surface-2 p-0.5",
        className,
      )}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            title={o.title || (typeof o.label === "string" ? o.label : undefined)}
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-md font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
              size === "sm" ? "h-7 px-2 text-xs" : "h-8 px-2.5 text-[13px]",
              active
                ? "shadow-card ring-1 ring-line bg-surface text-fg"
                : "text-fg-muted hover:text-fg",
            )}
          >
            {o.icon}
            {o.label != null && (
              <span className={o.icon && o.hideLabelSm ? "hidden sm:inline" : ""}>{o.label}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function ChoiceCard({
  icon,
  tone,
  title,
  description,
  selected,
  onClick,
  disabled,
}: {
  icon?: ReactNode;
  tone?: Tone;
  title: ReactNode;
  description?: ReactNode;
  selected?: boolean;
  onClick?: () => void;
  disabled?: boolean;
}) {
  const t = tone ? TONE[tone] : null;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex items-start gap-3 rounded-lg border p-3 text-left outline-none transition-[border-color,background-color,box-shadow] focus-visible:ring-2 focus-visible:ring-ring",
        "disabled:cursor-not-allowed disabled:opacity-50",
        selected
          ? "border-primary bg-surface ring-1 ring-primary"
          : "border-line bg-surface hover:border-line-strong hover:bg-surface-2",
      )}
    >
      {icon && (
        <span
          className={cn(
            "grid h-7 w-7 shrink-0 place-items-center rounded-md",
            t ? t.soft : "bg-surface-2 text-fg-muted",
          )}
        >
          {icon}
        </span>
      )}
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-[13.5px] font-medium text-fg">{title}</span>
        {description && <span className="text-xs leading-4 text-fg-muted">{description}</span>}
      </span>
    </button>
  );
}
