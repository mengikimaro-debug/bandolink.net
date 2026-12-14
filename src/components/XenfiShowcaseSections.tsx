import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BellRing,
  Cable,
  CreditCard,
  Router,
  ShieldCheck,
  Users,
  Wifi,
} from 'lucide-react';
import type { PublicCopy } from '../lib/i18n';
import { formatTzs } from '../lib/hotspotEngine';

export const MIKROTIK_RACK_BG = '/src/assets/images/bg_mikrotik_rack_1797187697568.jpg';
export const ACCESS_POINTS_BG = '/src/assets/images/bg_access_points_1797187699388.jpg';
export const NETWORK_NOC_BG = '/src/assets/images/bg_network_noc_1797187699650.jpg';

const SHIMMER_TILES = [
  { top: '14%', left: '12%', delay: '0s' },
  { top: '28%', left: '72%', delay: '1.2s' },
  { top: '52%', left: '84%', delay: '2.4s' },
  { top: '64%', left: '18%', delay: '0.7s' },
  { top: '38%', left: '42%', delay: '3.1s' },
  { top: '76%', left: '62%', delay: '1.8s' },
];

const VENDOR_NAMES = [
  'MikroTik',
  'Ruijie Reyee',
  'TP-Link Omada',
  'Ubiquiti UniFi',
  'Cambium Networks',
  'Cisco',
  'OpenWrt',
  'pfSense',
  'Grandstream',
  'Aruba Instant',
];

const CARD_ICONS = [CreditCard, Router, Wifi, Cable, Users, BellRing];

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

export function useInViewOnce(ref: React.RefObject<Element | null>, threshold = 0.15): boolean {
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || inView) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [inView, ref, threshold]);

  return inView;
}

export function XenfiHeroBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden bg-[#14191E]"
    >
      {/* Real MikroTik Rack Hardware Photo Layer */}
      <img
        src={MIKROTIK_RACK_BG}
        alt=""
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover object-center opacity-45 animate-xenfi-drift"
      />

      {/* Signature Ace Smoke (40%) + Smoke Grey (20%) Directional Architectural Scrim */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 90% 80% at 78% 68%, rgba(112, 132, 148, 0.44) 0%, rgba(49, 61, 71, 0.68) 46%, rgba(20, 25, 30, 0.92) 100%)',
        }}
      />
      <div className="absolute inset-0 bg-gradient-to-r from-[#171E24]/92 via-[#1E262E]/72 to-[#2C3034]/45" />

      {/* Architectural Grid Lines */}
      <div className="absolute inset-0 xenfi-grid-overlay" />

      {/* Subtle Shimmering Ace Smoke Grid Squares */}
      {SHIMMER_TILES.map((tile, idx) => (
        <span
          key={idx}
          className="absolute w-14 h-14 bg-ace-400/20 animate-xenfi-tile"
          style={{
            top: tile.top,
            left: tile.left,
            animationDelay: tile.delay,
          }}
        />
      ))}
    </div>
  );
}

export function VendorMarquee({ heading }: { heading: string }) {
  return (
    <section className="py-12 border-y border-smoke-500/25 bg-[#202327] overflow-hidden">
      <div className="max-w-[1200px] mx-auto px-6 text-center mb-7">
        <p className="text-sm text-smoke-300">{heading}</p>
      </div>

      <div className="relative flex overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-24 bg-gradient-to-r from-[#202327] to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-10 w-24 bg-gradient-to-l from-[#202327] to-transparent"
        />

        <div className="flex w-max animate-xenfi-marquee">
          {[0, 1].map((trackIdx) => (
            <div key={trackIdx} className="flex items-center gap-12 px-6">
              {VENDOR_NAMES.map((vendor) => (
                <span
                  key={`${trackIdx}-${vendor}`}
                  className="text-base md:text-lg font-semibold tracking-tight text-[#CFD9DF]/80 hover:text-ace-300 transition-colors whitespace-nowrap font-[var(--font-display)]"
                >
                  {vendor}
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

interface PerspectiveHardwareShowcaseProps {
  copy: PublicCopy['parallax'];
  routersCount: number;
  apsCount: number;
  pppoeCount: number;
}

export function PerspectiveHardwareShowcase({
  copy,
  routersCount,
  apsCount,
  pppoeCount,
}: PerspectiveHardwareShowcaseProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReduced = usePrefersReducedMotion();
  const [scrollProgress, setScrollProgress] = useState(0.5);

  useEffect(() => {
    if (prefersReduced) {
      setScrollProgress(0.5);
      return;
    }
    let rafId = 0;

    const updateProgress = () => {
      rafId = 0;
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const viewportH = window.innerHeight || 900;
      const totalTravel = viewportH + rect.height;
      const raw = (viewportH - rect.top) / totalTravel;
      const clamped = Math.max(0, Math.min(1, raw));
      setScrollProgress(clamped);
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateProgress);
      }
    };

    updateProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [prefersReduced]);

  // Smoothly flatten 3D tilt from 14deg -> 0deg and glide rows horizontally
  const tiltFactor = prefersReduced ? 0 : Math.max(0, 1 - scrollProgress / 0.45);
  const rotateXDeg = +(tiltFactor * 14).toFixed(2);
  const rowOneShift = prefersReduced ? 0 : +((scrollProgress - 0.5) * 44).toFixed(1);
  const rowTwoShift = prefersReduced ? 0 : +((0.5 - scrollProgress) * 44).toFixed(1);

  const rowOne = copy.cards.slice(0, 3);
  const rowTwo = copy.cards.slice(3, 6);

  return (
    <section
      ref={containerRef}
      className="relative overflow-hidden py-20 lg:py-28 bg-[#171E24] border-b border-smoke-500/25"
    >
      {/* Blended Enterprise Access Points Photographic Background */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <img
          src={ACCESS_POINTS_BG}
          alt=""
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center opacity-38"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(22,28,34,0.92) 0%, rgba(49,61,71,0.68) 50%, rgba(26,30,34,0.94) 100%)',
          }}
        />
        <div className="absolute inset-0 xenfi-grid-overlay opacity-75" />
      </div>

      <div className="relative z-10 max-w-[1200px] mx-auto px-6">
        <div className="max-w-3xl mx-auto text-center">
          <p className="text-xs font-medium text-ace-300 font-mono mb-3">{copy.kicker}</p>
          <h2
            className="text-3xl md:text-4xl font-bold tracking-tight text-[#F0F4F6] leading-[1.12]"
            style={{ textWrap: 'balance' }}
          >
            {copy.headline}
          </h2>
          <p className="mt-4 text-base sm:text-[17px] text-[#DCE4EA] leading-relaxed">{copy.paragraph1}</p>
          <p className="mt-2.5 text-sm sm:text-[15px] text-[#BCC8D0] leading-relaxed">{copy.paragraph2}</p>
        </div>

        {/* 3D Perspective Scroll-Parallax Module Grid (XenFi Signature Effect) */}
        <div className="mt-14 [perspective:1100px]">
          <div
            className="space-y-5 origin-top will-change-transform transition-transform duration-150 ease-out"
            style={{ transform: `rotateX(${rotateXDeg}deg)` }}
          >
            <div
              className="grid grid-cols-1 md:grid-cols-3 gap-5 will-change-transform transition-transform duration-150 ease-out"
              style={{ transform: `translate3d(${rowOneShift}px, 0, 0)` }}
            >
              {rowOne.map((card, index) => {
                const Icon = CARD_ICONS[index] || Router;
                const liveBadge =
                  index === 1
                    ? `${routersCount} Gateways`
                    : index === 2
                      ? `${apsCount} Access Points`
                      : card.metric;
                return (
                  <div
                    key={card.title}
                    className="p-6 rounded-xl bg-[#1F272E]/95 border border-ace-400/25 hover:border-ace-300/60 hover:-translate-y-0.5 transition-all duration-200"
                  >
                    <div className="flex items-center justify-between gap-3 mb-4">
                      <div className="p-2.5 rounded-lg bg-ace-500/20 text-ace-300">
                        <Icon className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <span className="text-xs font-mono text-ace-300 tabular-nums">
                        {liveBadge}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-[#F0F4F6]">{card.title}</h3>
                    <p className="mt-2 text-sm text-smoke-300 leading-relaxed">{card.subtitle}</p>
                    <p className="mt-4 pt-3 border-t border-smoke-500/20 text-xs text-[#A5B3BB]">
                      {card.tag}
                    </p>
                  </div>
                );
              })}
            </div>

            <div
              className="grid grid-cols-1 md:grid-cols-3 gap-5 will-change-transform transition-transform duration-150 ease-out"
              style={{ transform: `translate3d(${rowTwoShift}px, 0, 0)` }}
            >
              {rowTwo.map((card, index) => {
                const Icon = CARD_ICONS[index + 3] || ShieldCheck;
                const liveBadge = index === 0 ? `${pppoeCount} PPPoE` : card.metric;
                return (
                  <div
                    key={card.title}
                    className="p-6 rounded-xl bg-[#24282C]/95 border border-smoke-500/30 hover:border-ace-300/60 hover:-translate-y-0.5 transition-all duration-200"
                  >
                    <div className="flex items-center justify-between gap-3 mb-4">
                      <div className="p-2.5 rounded-lg bg-ace-500/20 text-ace-300">
                        <Icon className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <span className="text-xs font-mono text-ace-300 tabular-nums">
                        {liveBadge}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-[#F0F4F6]">{card.title}</h3>
                    <p className="mt-2 text-sm text-smoke-300 leading-relaxed">{card.subtitle}</p>
                    <p className="mt-4 pt-3 border-t border-smoke-500/20 text-xs text-[#A5B3BB]">
                      {card.tag}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function NightShiftTimeline({ copy }: { copy: PublicCopy['nightShift'] }) {
  const sectionRef = useRef<HTMLDivElement>(null);
  const inView = useInViewOnce(sectionRef, 0.2);
  const prefersReduced = usePrefersReducedMotion();

  const totalTakings = copy.events.reduce((sum, ev) => sum + (ev.amountTzs || 0), 0);
  const [displayedTotal, setDisplayedTotal] = useState(0);

  useEffect(() => {
    if (!inView) return;
    if (prefersReduced) {
      setDisplayedTotal(totalTakings);
      return;
    }
    let frameId = 0;
    const duration = 1100;
    const start = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayedTotal(Math.round(totalTakings * eased));
      if (progress < 1) {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [inView, prefersReduced, totalTakings]);

  return (
    <section ref={sectionRef} className="py-20 bg-[#14191E] border-b border-smoke-500/25">
      <div className="max-w-[1200px] mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left Sticky Summary Column */}
        <div className="lg:col-span-5 lg:sticky lg:top-24">
          <p className="text-xs font-medium text-ace-300 font-mono mb-3">{copy.kicker}</p>
          <h2
            className="text-3xl md:text-4xl font-bold tracking-tight text-[#F0F4F6] leading-[1.12]"
            style={{ textWrap: 'balance' }}
          >
            {copy.headline}
          </h2>
          <p className="mt-4 text-sm md:text-base text-smoke-300 leading-relaxed">
            {copy.subheadline}
          </p>

          <div className="mt-8 p-6 rounded-xl bg-[#202932] border border-ace-400/30">
            <p className="text-xs text-ace-200">{copy.takingsLabel}</p>
            <p className="mt-2 text-3xl md:text-4xl font-bold font-mono tabular-nums text-ace-200">
              {formatTzs(displayedTotal)}
            </p>
            <p className="mt-2 text-xs text-smoke-300 font-mono">
              M-Pesa · Mixx by Yas · Airtel Money · Halopesa
            </p>
          </div>
        </div>

        {/* Right Automated Night Shift Event Stream */}
        <div className="lg:col-span-7 rounded-xl bg-[#22252A] border border-smoke-500/30 overflow-hidden">
          <div className="px-6 py-4 border-b border-smoke-500/25 bg-[#1F2830] flex items-center justify-between gap-4 text-xs">
            <span className="font-medium text-[#F0F4F6]">{copy.logHeader}</span>
            <span className="font-mono text-ace-300 shrink-0">{copy.logWindow}</span>
          </div>

          <ul className="divide-y divide-smoke-500/20">
            {copy.events.map((ev, index) => (
              <li
                key={ev.time}
                style={{
                  transitionDelay: prefersReduced ? '0ms' : `${index * 65}ms`,
                }}
                className={`px-6 py-4 flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-5 hover:bg-ace-500/[0.09] transition-all duration-500 ease-out ${
                  inView || prefersReduced
                    ? 'opacity-100 translate-y-0'
                    : 'opacity-0 translate-y-3'
                }`}
              >
                <span className="font-mono text-xs text-ace-300 tabular-nums shrink-0 sm:pt-0.5">
                  {ev.time}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#F0F4F6]">{ev.title}</h3>
                    {ev.amountTzs ? (
                      <span className="font-mono text-xs font-semibold tabular-nums text-ace-300">
                        +{formatTzs(ev.amountTzs)}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs text-smoke-300 leading-relaxed">{ev.detail}</p>
                </div>
                <span className="text-[11px] font-mono text-[#A5B3BB] whitespace-nowrap shrink-0">
                  {ev.category}
                </span>
              </li>
            ))}

            <li className="px-6 py-4 bg-ace-500/18 flex items-center gap-5">
              <span className="font-mono text-xs font-semibold text-ace-200 tabular-nums shrink-0">
                {copy.closingTime}
              </span>
              <p className="text-sm font-medium text-[#F0F4F6]">{copy.closingText}</p>
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}

interface KineticHeadlineCTAProps {
  copy: PublicCopy['closingCta'];
  onNavigate: (path: string) => void;
  onBuyBundle?: () => void;
}

export function KineticHeadlineCTA({ copy, onNavigate, onBuyBundle }: KineticHeadlineCTAProps) {
  const ctaRef = useRef<HTMLElement>(null);
  const inView = useInViewOnce(ctaRef, 0.25);
  const prefersReduced = usePrefersReducedMotion();
  const letters = copy.kineticWord.split('');

  return (
    <section
      ref={ctaRef}
      className="relative overflow-hidden py-24 bg-[#171E24] border-t border-smoke-500/25"
    >
      {/* Blended MikroTik Fiber & NOC Rack Background */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <img
          src={NETWORK_NOC_BG}
          alt=""
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center opacity-42 animate-xenfi-drift"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 85% 75% at 50% 55%, rgba(112, 132, 148, 0.45) 0%, rgba(22, 28, 34, 0.88) 78%)',
          }}
        />
        <div className="absolute inset-0 xenfi-grid-overlay" />
      </div>

      <div className="relative z-10 max-w-[900px] mx-auto px-6 text-center">
        <h2
          className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-[#F0F4F6] leading-[1.12]"
          style={{ textWrap: 'balance' }}
        >
          <span>{copy.prefix} </span>
          <span className="inline-flex text-ace-300">
            {letters.map((char, idx) => (
              <span
                key={`${char}-${idx}`}
                style={{
                  transitionDelay: prefersReduced ? '0ms' : `${idx * 55}ms`,
                }}
                className={`inline-block transition-all duration-500 ease-out ${
                  inView || prefersReduced
                    ? 'opacity-100 translate-y-0'
                    : 'opacity-0 translate-y-3'
                }`}
              >
                {char}
              </span>
            ))}
          </span>
        </h2>

        <p className="mt-5 text-base text-[#CFD9DF] leading-relaxed max-w-2xl mx-auto">
          {copy.subheadline}
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => onNavigate('/admin')}
            className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-[#12181D] bg-ace-300 hover:bg-ace-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{copy.primaryCta}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => (onBuyBundle ? onBuyBundle() : onNavigate('/portal'))}
            className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-[#F0F4F6] bg-smoke-800/80 hover:bg-smoke-700/90 border border-smoke-500/40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{copy.secondaryCta}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
