import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

export const reuiButtonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ace-300/70 focus-visible:ring-offset-1 focus-visible:ring-offset-transparent disabled:pointer-events-none disabled:opacity-55 cursor-pointer select-none',
  {
    variants: {
      variant: {
        primary: 'bg-ace-300 text-[#12181D] hover:bg-ace-200',
        secondary: 'bg-[#222A32] text-[#F0F4F6] border border-smoke-500/35 hover:bg-[#2B353F]',
        outline: 'bg-transparent text-[#E4ECF1] border border-smoke-500/40 hover:bg-[#222B33]',
        ghost: 'bg-transparent text-smoke-200 hover:bg-[#222B33] hover:text-[#F0F4F6]',
        destructive: 'bg-rose-500/15 text-rose-200 border border-rose-500/40 hover:bg-rose-500/25',
        success: 'bg-emerald-400 text-[#0F171A] hover:bg-emerald-300',
        lightOutline: 'bg-white text-slate-800 border border-slate-300 hover:bg-slate-50',
        lightPrimary: 'bg-slate-900 text-white hover:bg-slate-800',
      },
      size: {
        sm: 'h-8 px-3 text-xs',
        md: 'h-10 px-4 text-sm',
        lg: 'h-11 px-5 text-sm',
        icon: 'h-9 w-9 p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
);

export interface ReuiButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof reuiButtonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ReuiButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        data-slot="reui-button"
        className={cn(reuiButtonVariants({ variant, size }), className)}
        {...props}
      />
    );
  }
);

Button.displayName = 'ReuiButton';
