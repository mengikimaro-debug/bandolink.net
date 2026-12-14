import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const cardVariants = cva('rounded-xl border transition-colors', {
  variants: {
    surface: {
      dark: 'bg-[#1B2229] text-[#F0F4F6] border-smoke-500/25',
      elevated: 'bg-[#192329] text-[#F0F4F6] border-ace-400/35',
      light: 'bg-white text-slate-900 border-slate-200',
    },
  },
  defaultVariants: {
    surface: 'dark',
  },
});

export interface ReuiCardProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof cardVariants> {}

export function Card({ className, surface, ...props }: ReuiCardProps) {
  return (
    <div
      data-slot="reui-card"
      className={cn(cardVariants({ surface }), className)}
      {...props}
    />
  );
}

export function CardHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="reui-card-header"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-current/10',
        className
      )}
      {...props}
    />
  );
}

export function CardHeading({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="reui-card-heading"
      className={cn('space-y-0.5 min-w-0', className)}
      {...props}
    />
  );
}

export function CardTitle({
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2
      data-slot="reui-card-title"
      className={cn('text-sm sm:text-base font-bold tracking-tight leading-snug', className)}
      {...props}
    />
  );
}

export function CardDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      data-slot="reui-card-description"
      className={cn('text-xs opacity-75 leading-relaxed', className)}
      {...props}
    />
  );
}

export function CardToolbar({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="reui-card-toolbar"
      className={cn('flex flex-wrap items-center gap-2 shrink-0', className)}
      {...props}
    />
  );
}

export function CardContent({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="reui-card-content"
      className={cn('p-5', className)}
      {...props}
    />
  );
}

export function CardTable({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="reui-card-table"
      className={cn('overflow-x-auto', className)}
      {...props}
    />
  );
}

export function CardFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="reui-card-footer"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-current/10',
        className
      )}
      {...props}
    />
  );
}
