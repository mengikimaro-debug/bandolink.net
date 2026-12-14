export type ReuiPopoverAlign = 'start' | 'center' | 'end';

export interface PopoverRectInput {
  triggerLeft: number;
  triggerWidth: number;
  popoverWidth: number;
  viewportWidth: number;
  align?: ReuiPopoverAlign;
  padding?: number;
}

export interface PopoverHorizontalLayout {
  leftOffset: number;
  clamped: boolean;
}

/**
 * Pure single-active popover toggle state reducer for topbar navigation groups.
 */
export function resolveNextOpenPopoverId(
  currentOpenId: string | null,
  targetId: string | null
): string | null {
  if (!targetId) return null;
  return currentOpenId === targetId ? null : targetId;
}

/**
 * Computes a viewport-safe horizontal offset (relative to trigger's left edge)
 * so ReUI Popovers never clip past the left or right viewport edges.
 */
export function computePopoverHorizontalLayout(
  input: PopoverRectInput
): PopoverHorizontalLayout {
  const {
    triggerLeft,
    triggerWidth,
    popoverWidth,
    viewportWidth,
    align = 'start',
    padding = 12,
  } = input;

  let desiredViewportLeft = triggerLeft;
  if (align === 'center') {
    desiredViewportLeft = triggerLeft + triggerWidth / 2 - popoverWidth / 2;
  } else if (align === 'end') {
    desiredViewportLeft = triggerLeft + triggerWidth - popoverWidth;
  }

  const maxLeft = Math.max(padding, viewportWidth - popoverWidth - padding);
  const clampedViewportLeft = Math.min(Math.max(desiredViewportLeft, padding), maxLeft);
  const clamped = Math.abs(clampedViewportLeft - desiredViewportLeft) > 0.5;

  return {
    leftOffset: Math.round(clampedViewportLeft - triggerLeft),
    clamped,
  };
}
