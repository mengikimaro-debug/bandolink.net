import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const alertVariants = cva(
  'flex items-start gap-3 rounded-xl border px-4 py-3 text-xs sm:text-sm',
  {
    variants: {
      variant: {
        default: 'bg-[#1B2229] border-smoke-500/30 text-[#DCE4EA]',
        info: 'bg-ace-500/12 border-ace-400/35 text-ace-100',
        success: 'bg-emerald-500/12 border-emerald-400/35 text-emerald-200',
        warning: 'bg-amber-500/12 border-amber-400/35 text-amber-200',
        destructive: 'bg-rose-500/12 border-rose-500/40 text-rose-200',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface ReuiAlertProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {}

export function Alert({ className, variant, role = 'status', ...props }: ReuiAlertProps) {
  return (
    <div
      data-slot="reui-alert"
      role={variant === 'destructive' ? 'alert' : role}
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  );
}

export function AlertIcon({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="reui-alert-icon"
      className={cn('shrink-0 mt-0.5', className)}
      {...props}
    />
  );
}

export function AlertContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="reui-alert-content"
      className={cn('flex-1 min-w-0 space-y-0.5', className)}
      {...props}
    />
  );
}

export function AlertTitle({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      data-slot="reui-alert-title"
      className={cn('font-semibold leading-snug', className)}
      {...props}
    />
  );
}

export function AlertDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      data-slot="reui-alert-description"
      className={cn('text-xs opacity-90 leading-relaxed', className)}
      {...props}
    />
  );
}

export function AlertToolbar({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="reui-alert-toolbar"
      className={cn('shrink-0 flex items-center gap-2', className)}
      {...props}
    />
  );
}
