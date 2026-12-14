import React from 'react';
import { Check } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface ReuiStepDefinition {
  step: number;
  title: string;
  description?: string;
}

export interface ReuiStepperProps {
  steps: ReuiStepDefinition[];
  activeStep: number;
  onStepSelect?: (step: number) => void;
  canSelectStep?: (step: number) => boolean;
  className?: string;
}

/**
 * ReUI Stepper component for multi-step setup wizards & onboarding flows.
 */
export function Stepper({
  steps,
  activeStep,
  onStepSelect,
  canSelectStep,
  className,
}: ReuiStepperProps) {
  return (
    <nav
      aria-label="Setup steps"
      data-slot="reui-stepper"
      className={cn('w-full', className)}
    >
      <ol
        className={cn(
          'grid gap-2.5',
          steps.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-1 sm:grid-cols-3'
        )}
      >
        {steps.map((item) => {
          const isCompleted = item.step < activeStep;
          const isCurrent = item.step === activeStep;
          const selectable = canSelectStep ? canSelectStep(item.step) : item.step <= activeStep;

          return (
            <li key={item.step} data-slot="reui-stepper-item" className="min-w-0">
              <button
                type="button"
                disabled={!selectable || !onStepSelect}
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => {
                  if (selectable && onStepSelect) {
                    onStepSelect(item.step);
                  }
                }}
                className={cn(
                  'w-full text-left p-3.5 rounded-xl border transition-colors flex items-start gap-3',
                  isCurrent
                    ? 'border-ace-300 bg-[#222E38] text-[#F0F4F6]'
                    : isCompleted
                      ? 'border-emerald-400/35 bg-emerald-500/10 text-[#E4ECF1] hover:border-emerald-300/60'
                      : 'border-smoke-500/25 bg-[#14191E] text-smoke-400',
                  selectable && onStepSelect ? 'cursor-pointer' : 'cursor-default'
                )}
              >
                <span
                  data-slot="reui-stepper-indicator"
                  className={cn(
                    'w-7 h-7 rounded-lg font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5',
                    isCurrent
                      ? 'bg-ace-300 text-[#12181D]'
                      : isCompleted
                        ? 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/40'
                        : 'bg-[#1D242B] text-smoke-400 border border-smoke-500/30'
                  )}
                >
                  {isCompleted ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : `0${item.step}`}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs sm:text-sm font-semibold truncate">
                    {item.title}
                  </span>
                  {item.description ? (
                    <span className="block mt-0.5 text-[11px] opacity-75 line-clamp-2 leading-snug">
                      {item.description}
                    </span>
                  ) : null}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
