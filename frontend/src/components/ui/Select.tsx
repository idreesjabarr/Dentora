import { forwardRef, type SelectHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { inputClasses, inputErrorClasses } from "./Field";

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({ className, hasError, children, ...props }, ref) {
  return (
    <select ref={ref} className={cn(inputClasses, "appearance-none pe-9", hasError && inputErrorClasses, className)} {...props}>
      {children}
    </select>
  );
});
