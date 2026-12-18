import { forwardRef, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { inputClasses, inputErrorClasses } from "./Field";

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea({ className, hasError, ...props }, ref) {
  return <textarea ref={ref} className={cn(inputClasses, "min-h-24 py-2.5", hasError && inputErrorClasses, className)} {...props} />;
});
