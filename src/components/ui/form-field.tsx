import { cn } from "@/lib/utils";
import { useId } from "react";

interface FormFieldProps {
  label: string;
  htmlFor?: string;
  optional?: boolean;
  helperText?: string;
  error?: string;
  invalid?: boolean;
  className?: string;
  children: React.ReactNode;
}

export function FormField({
  label,
  htmlFor,
  optional,
  helperText,
  error,
  invalid,
  className,
  children,
}: FormFieldProps) {
  const autoId = useId();
  const id = htmlFor ?? autoId;
  const helperId = `${id}-helper`;
  const errorId = `${id}-error`;

  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className="text-sm font-medium text-text">
          {label}
        </label>
        {optional && <span className="text-xs text-text-faint">Optional</span>}
      </div>
      {invalid ? <div aria-invalid="true">{children}</div> : children}
      {error ? (
        <p id={errorId} className="text-xs text-danger" role="alert">
          {error}
        </p>
      ) : helperText ? (
        <p id={helperId} className="text-xs text-text-muted">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}
