import React from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { cn } from '../../lib/utils';
import { Popover, PopoverHeader, PopoverItem, PopoverTitle } from './popover';

interface ReuiLanguagePopoverProps {
  surface?: 'dark' | 'light';
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/**
 * ReUI Pop View Language Switcher for consistent topbar language selection across all screens.
 */
export function ReuiLanguagePopover({
  surface = 'dark',
  open,
  onOpenChange,
}: ReuiLanguagePopoverProps) {
  const { lang, setLang } = useLanguage();
  const isLight = surface === 'light';

  return (
    <Popover
      open={open}
      onOpenChange={onOpenChange}
      align="end"
      surface={surface}
      widthClassName="w-[220px]"
      ariaLabel={lang === 'sw' ? 'Chagua lugha ya mfumo' : 'Choose system language'}
      trigger={({ open: isOpen, toggle }) => (
        <button
          type="button"
          onClick={toggle}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          aria-label={lang === 'sw' ? 'Chagua lugha' : 'Choose language'}
          className={cn(
            'inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer shrink-0',
            isLight
              ? isOpen
                ? 'bg-slate-100 border-slate-400 text-slate-950'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              : isOpen
                ? 'bg-[#232D36] border-ace-300/60 text-[#F0F4F6]'
                : 'bg-[#14191E] border-smoke-500/35 text-smoke-200 hover:text-[#F0F4F6] hover:bg-[#222A32]'
          )}
        >
          <Globe className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
          <span className="font-mono uppercase">{lang}</span>
          <ChevronDown
            className={cn('w-3 h-3 opacity-70 transition-transform', isOpen && 'rotate-180')}
            aria-hidden="true"
          />
        </button>
      )}
    >
      {({ close }) => (
        <>
          <PopoverHeader surface={surface}>
            <PopoverTitle>
              {lang === 'sw' ? 'Lugha ya Mfumo' : 'System Language'}
            </PopoverTitle>
          </PopoverHeader>
          <div className="p-1.5 space-y-1">
            <PopoverItem
              surface={surface}
              active={lang === 'sw'}
              title="Kiswahili (SW)"
              description="Lugha kuu ya Tanzania"
              onClick={() => {
                setLang('sw');
                close();
              }}
              trailing={
                lang === 'sw' ? (
                  <Check
                    className={cn('w-3.5 h-3.5', isLight ? 'text-emerald-700' : 'text-emerald-400')}
                    aria-hidden="true"
                  />
                ) : null
              }
            />
            <PopoverItem
              surface={surface}
              active={lang === 'en'}
              title="English (EN)"
              description="International English"
              onClick={() => {
                setLang('en');
                close();
              }}
              trailing={
                lang === 'en' ? (
                  <Check
                    className={cn('w-3.5 h-3.5', isLight ? 'text-emerald-700' : 'text-emerald-400')}
                    aria-hidden="true"
                  />
                ) : null
              }
            />
          </div>
        </>
      )}
    </Popover>
  );
}
