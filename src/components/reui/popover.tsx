import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '../../lib/utils';
import {
  computePopoverHorizontalLayout,
  type ReuiPopoverAlign,
} from '../../lib/reuiPopoverEngine';

export interface ReuiPopoverProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  align?: ReuiPopoverAlign;
  surface?: 'dark' | 'light';
  widthClassName?: string;
  trigger: (state: { open: boolean; toggle: () => void; close: () => void }) => React.ReactNode;
  children: React.ReactNode | ((helpers: { close: () => void }) => React.ReactNode);
  ariaLabel: string;
  className?: string;
  panelClassName?: string;
}

/**
 * ReUI Popover (Pop View) — accessible, viewport-clamped floating panel for topbar options.
 * Handles Escape key, outside click dismissal, and smooth ReUI entrance animation.
 */
export function Popover({
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  align = 'start',
  surface = 'dark',
  widthClassName = 'w-[320px] max-w-[calc(100vw-24px)]',
  trigger,
  children,
  ariaLabel,
  className,
  panelClassName,
}: ReuiPopoverProps) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isControlled = controlledOpen !== undefined;
  const isOpen = isControlled ? controlledOpen : internalOpen;

  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [leftOffset, setLeftOffset] = useState<number | null>(null);

  const setOpenState = useCallback(
    (next: boolean) => {
      if (!isControlled) {
        setInternalOpen(next);
      }
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange]
  );

  const close = useCallback(() => setOpenState(false), [setOpenState]);
  const toggle = useCallback(() => setOpenState(!isOpen), [isOpen, setOpenState]);

  // Dismiss on outside pointerdown or Escape key
  useEffect(() => {
    if (!isOpen) return;

    function handlePointerDown(event: MouseEvent | TouchEvent) {
      const target = event.target as Node | null;
      if (rootRef.current && target && !rootRef.current.contains(target)) {
        close();
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close();
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [close, isOpen]);

  // Clamp horizontal position against viewport edges whenever open or resized
  const recomputePosition = useCallback(() => {
    const rootEl = rootRef.current;
    const panelEl = panelRef.current;
    if (!rootEl || !panelEl) return;

    const triggerRect = rootEl.getBoundingClientRect();
    const panelWidth = panelEl.offsetWidth || 320;
    const layout = computePopoverHorizontalLayout({
      triggerLeft: triggerRect.left,
      triggerWidth: triggerRect.width,
      popoverWidth: panelWidth,
      viewportWidth: window.innerWidth,
      align,
      padding: 12,
    });
    setLeftOffset(layout.leftOffset);
  }, [align]);

  useLayoutEffect(() => {
    if (!isOpen) {
      setLeftOffset(null);
      return;
    }
    recomputePosition();
    window.addEventListener('resize', recomputePosition);
    return () => window.removeEventListener('resize', recomputePosition);
  }, [isOpen, recomputePosition]);

  const isLight = surface === 'light';

  return (
    <div ref={rootRef} data-slot="reui-popover" className={cn('relative inline-flex', className)}>
      {trigger({ open: isOpen, toggle, close })}

      {isOpen ? (
        <div
          ref={panelRef}
          role="dialog"
          aria-label={ariaLabel}
          data-slot="reui-popover-content"
          data-surface={surface}
          style={leftOffset !== null ? { left: `${leftOffset}px` } : undefined}
          className={cn(
            'absolute top-[calc(100%+10px)] z-50 rounded-xl border reui-pop-in overflow-hidden',
            leftOffset === null &&
              (align === 'end'
                ? 'right-0'
                : align === 'center'
                  ? 'left-1/2 -translate-x-1/2'
                  : 'left-0'),
            isLight
              ? 'bg-white text-slate-900 border-slate-200/95 shadow-[0_20px_48px_-12px_rgba(15,23,42,0.22)]'
              : 'bg-[#1B2229] text-[#F0F4F6] border-ace-400/35 shadow-[0_24px_56px_-12px_rgba(0,0,0,0.68)]',
            widthClassName,
            panelClassName
          )}
        >
          {typeof children === 'function' ? children({ close }) : children}
        </div>
      ) : null}
    </div>
  );
}

export function PopoverHeader({
  className,
  surface = 'dark',
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { surface?: 'dark' | 'light' }) {
  return (
    <div
      data-slot="reui-popover-header"
      className={cn(
        'px-4 py-3 border-b',
        surface === 'light'
          ? 'border-slate-200 bg-slate-50/75'
          : 'border-smoke-500/20 bg-[#161C22]/85',
        className
      )}
      {...props}
    />
  );
}

export function PopoverTitle({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      data-slot="reui-popover-title"
      className={cn('text-xs font-bold tracking-tight', className)}
      {...props}
    />
  );
}

export function PopoverDescription({
  className,
  surface = 'dark',
  ...props
}: React.HTMLAttributes<HTMLParagraphElement> & { surface?: 'dark' | 'light' }) {
  return (
    <p
      data-slot="reui-popover-description"
      className={cn(
        'mt-0.5 text-[11px] leading-snug',
        surface === 'light' ? 'text-slate-500' : 'text-smoke-300',
        className
      )}
      {...props}
    />
  );
}

export function PopoverFooter({
  className,
  surface = 'dark',
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { surface?: 'dark' | 'light' }) {
  return (
    <div
      data-slot="reui-popover-footer"
      className={cn(
        'px-4 py-2.5 border-t flex items-center justify-between gap-2',
        surface === 'light'
          ? 'border-slate-200 bg-slate-50/75'
          : 'border-smoke-500/20 bg-[#14191E]/85',
        className
      )}
      {...props}
    />
  );
}

export interface ReuiPopoverItemProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  surface?: 'dark' | 'light';
  active?: boolean;
  icon?: React.ReactNode;
  title: string;
  description?: string;
  trailing?: React.ReactNode;
}

export function PopoverItem({
  surface = 'dark',
  active = false,
  icon,
  title,
  description,
  trailing,
  className,
  type = 'button',
  ...props
}: ReuiPopoverItemProps) {
  const isLight = surface === 'light';
  return (
    <button
      type={type}
      data-slot="reui-popover-item"
      className={cn(
        'w-full text-left px-3 py-2.5 rounded-lg transition-colors flex items-start gap-2.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
        isLight
          ? active
            ? 'bg-slate-100 text-slate-950'
            : 'hover:bg-slate-100/80 text-slate-800'
          : active
            ? 'bg-ace-500/20 text-[#F0F4F6] border border-ace-400/30'
            : 'hover:bg-[#232D36] text-[#E4ECF1]',
        className
      )}
      {...props}
    >
      {icon ? (
        <span
          className={cn(
            'w-7 h-7 rounded-md flex items-center justify-center shrink-0 mt-0.5',
            isLight
              ? active
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600'
              : active
                ? 'bg-ace-300 text-[#12181D]'
                : 'bg-[#14191E] border border-smoke-500/30 text-ace-300'
          )}
        >
          {icon}
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold leading-snug">{title}</span>
        {description ? (
          <span
            className={cn(
              'block mt-0.5 text-[11px] leading-snug',
              isLight ? 'text-slate-500' : 'text-smoke-300'
            )}
          >
            {description}
          </span>
        ) : null}
      </span>
      {trailing ? <span className="shrink-0 self-center">{trailing}</span> : null}
    </button>
  );
}
