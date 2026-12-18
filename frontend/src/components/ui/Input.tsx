import { forwardRef, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { inputClasses, inputErrorClasses } from "./Field";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ className, hasError, ...props }, ref) {
  return <input ref={ref} className={cn(inputClasses, hasError && inputErrorClasses, className)} {...props} />;
});
