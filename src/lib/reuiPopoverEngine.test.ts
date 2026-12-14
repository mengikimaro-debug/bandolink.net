import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePopoverHorizontalLayout,
  resolveNextOpenPopoverId,
} from './reuiPopoverEngine';

test('resolveNextOpenPopoverId opens, switches between topbar items, and closes on repeat or null', () => {
  assert.equal(resolveNextOpenPopoverId(null, 'plans'), 'plans');
  assert.equal(resolveNextOpenPopoverId('plans', 'pricing'), 'pricing');
  assert.equal(resolveNextOpenPopoverId('pricing', 'pricing'), null);
  assert.equal(resolveNextOpenPopoverId('pricing', null), null);
});

test('computePopoverHorizontalLayout aligns start/center/end cleanly inside wide viewports', () => {
  const start = computePopoverHorizontalLayout({
    triggerLeft: 400,
    triggerWidth: 100,
    popoverWidth: 320,
    viewportWidth: 1440,
    align: 'start',
  });
  assert.equal(start.leftOffset, 0);
  assert.equal(start.clamped, false);

  const center = computePopoverHorizontalLayout({
    triggerLeft: 400,
    triggerWidth: 100,
    popoverWidth: 300,
    viewportWidth: 1440,
    align: 'center',
  });
  assert.equal(center.leftOffset, -100);
  assert.equal(center.clamped, false);

  const end = computePopoverHorizontalLayout({
    triggerLeft: 400,
    triggerWidth: 100,
    popoverWidth: 300,
    viewportWidth: 1440,
    align: 'end',
  });
  assert.equal(end.leftOffset, -200);
  assert.equal(end.clamped, false);
});

test('computePopoverHorizontalLayout clamps popovers near right and left viewport edges', () => {
  const nearRight = computePopoverHorizontalLayout({
    triggerLeft: 1250,
    triggerWidth: 90,
    popoverWidth: 320,
    viewportWidth: 1440,
    align: 'start',
    padding: 16,
  });
  // Desired viewport left is 1250, max allowed is 1440 - 320 - 16 = 1104 -> offset = -146
  assert.equal(nearRight.leftOffset, -146);
  assert.equal(nearRight.clamped, true);

  const nearLeft = computePopoverHorizontalLayout({
    triggerLeft: 20,
    triggerWidth: 80,
    popoverWidth: 320,
    viewportWidth: 390,
    align: 'end',
    padding: 12,
  });
  // Desired viewport left is -220, clamped to 12 -> offset = -8
  assert.equal(nearLeft.leftOffset, -8);
  assert.equal(nearLeft.clamped, true);
});
