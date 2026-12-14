import React from 'react';
import { cn } from '../../lib/utils';

export interface ReuiInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  surface?: 'dark' | 'light';
}

export const Input = React.forwardRef<HTMLInputElement, ReuiInputProps>(
  ({ className, surface = 'dark', ...props }, ref) => {
    return (
      <input
        ref={ref}
        data-slot="reui-input"
        className={cn(
          'w-full rounded-lg border px-3.5 py-2.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ace-300/60 disabled:opacity-55',
          surface === 'dark'
            ? 'bg-[#14191E] border-smoke-500/35 text-[#F0F4F6] placeholder:text-smoke-400 focus:border-ace-300'
            : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-slate-700',
          className
        )}
        {...props}
      />
    );
  }
);
Input.displayName = 'ReuiInput';

export interface ReuiTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  surface?: 'dark' | 'light';
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, ReuiTextareaProps>(
  ({ className, surface = 'dark', ...props }, ref) => {
    return (
      <textarea
        ref={ref}
        data-slot="reui-textarea"
        className={cn(
          'w-full rounded-lg border px-3.5 py-2.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ace-300/60 disabled:opacity-55',
          surface === 'dark'
            ? 'bg-[#14191E] border-smoke-500/35 text-[#F0F4F6] placeholder:text-smoke-400 focus:border-ace-300'
            : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-slate-700',
          className
        )}
        {...props}
      />
    );
  }
);
Textarea.displayName = 'ReuiTextarea';

export function Label({
  className,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      data-slot="reui-label"
      className={cn('block text-xs font-medium text-smoke-200 mb-1.5', className)}
      {...props}
    />
  );
}
