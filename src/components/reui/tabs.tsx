import React, { createContext, useContext } from 'react';
import { cn } from '../../lib/utils';

interface TabsContextValue {
  value: string;
  onValueChange: (val: string) => void;
  variant: 'segmented' | 'line';
}

const TabsContext = createContext<TabsContextValue | null>(null);

export interface ReuiTabsProps {
  value: string;
  onValueChange: (val: string) => void;
  variant?: 'segmented' | 'line';
  className?: string;
  children: React.ReactNode;
}

export function Tabs({
  value,
  onValueChange,
  variant = 'segmented',
  className,
  children,
}: ReuiTabsProps) {
  return (
    <TabsContext.Provider value={{ value, onValueChange, variant }}>
      <div data-slot="reui-tabs" className={cn('w-full', className)}>
        {children}
      </div>
    </TabsContext.Provider>
  );
}

export function TabsList({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const ctx = useContext(TabsContext);
  const variant = ctx?.variant || 'segmented';
  return (
    <div
      role="tablist"
      data-slot="reui-tabs-list"
      className={cn(
        variant === 'segmented'
          ? 'inline-flex items-center gap-1 p-1 rounded-lg bg-[#14191E] border border-smoke-500/25'
          : 'flex items-center gap-5 border-b border-smoke-500/25',
        className
      )}
      {...props}
    />
  );
}

export interface ReuiTabsTriggerProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  value: string;
}

export function TabsTrigger({
  value,
  className,
  children,
  ...props
}: ReuiTabsTriggerProps) {
  const ctx = useContext(TabsContext);
  const isActive = ctx?.value === value;
  const variant = ctx?.variant || 'segmented';

  return (
    <button
      type="button"
      role="tab"
      aria-selected={isActive}
      data-slot="reui-tabs-trigger"
      data-state={isActive ? 'active' : 'inactive'}
      onClick={() => ctx?.onValueChange(value)}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ace-300/70',
        variant === 'segmented'
          ? cn(
              'px-3 py-1.5 rounded-md text-xs sm:text-sm',
              isActive
                ? 'bg-ace-300 text-[#12181D]'
                : 'text-smoke-300 hover:text-[#F0F4F6]'
            )
          : cn(
              'pb-2.5 text-sm border-b-2 -mb-px',
              isActive
                ? 'border-ace-300 text-[#F0F4F6]'
                : 'border-transparent text-smoke-300 hover:text-[#F0F4F6]'
            ),
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export interface ReuiTabsContentProps extends React.HTMLAttributes<HTMLDivElement> {
  value: string;
}

export function TabsContent({ value, className, children, ...props }: ReuiTabsContentProps) {
  const ctx = useContext(TabsContext);
  if (ctx?.value !== value) return null;
  return (
    <div role="tabpanel" data-slot="reui-tabs-content" className={cn(className)} {...props}>
      {children}
    </div>
  );
}
