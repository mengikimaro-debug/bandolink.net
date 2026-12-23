import React, { useState } from 'react';
import {
  ArrowRight,
  BellRing,
  Cable,
  Check,
  ChevronDown,
  Copy,
  Globe,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  Router,
  Smartphone,
  Terminal,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { useHotspotStore } from '../context/HotspotStoreContext';
import { LanguageToggle, useLanguage } from '../context/LanguageContext';
import { PUBLIC_COPY } from '../lib/i18n';
import {
  ACCESS_POINTS_BG,
  KineticHeadlineCTA,
  PerspectiveHardwareShowcase,
  VendorMarquee,
  XenfiHeroBackground,
} from './XenfiShowcaseSections';
import {
  Button,
  Popover,
  PopoverDescription,
  PopoverFooter,
  PopoverHeader,
  PopoverItem,
  PopoverTitle,
} from './reui';
import { resolveNextOpenPopoverId } from '../lib/reuiPopoverEngine';

interface PublicWebsiteProps {
  onNavigate: (path: string, planId?: string) => void;
}

type LegalModalType = 'terms' | 'privacy' | null;

export function PublicWebsite({ onNavigate }: PublicWebsiteProps) {
  const {
    routers,
    accessPoints,
    pppoeSubscribers,
    settings,
    submitLead,
  } = useHotspotStore();
  const { lang } = useLanguage();
  const copy = PUBLIC_COPY[lang];

  const [openTopbarPop, setOpenTopbarPop] = useState<string | null>(null);
  const [openFaqId, setOpenFaqId] = useState<string>(copy.faqSection.items[0].id);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [legalModal, setLegalModal] = useState<LegalModalType>(null);

  function setTopbarPopOpen(id: string, nextOpen: boolean) {
    setOpenTopbarPop((prev) => (nextOpen ? resolveNextOpenPopoverId(prev, id) : prev === id ? null : prev));
  }

  function scrollToSection(sectionId: string) {
    setOpenTopbarPop(null);
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  const [leadName, setLeadName] = useState('');
  const [leadBusiness, setLeadBusiness] = useState('');
  const [leadContact, setLeadContact] = useState('');
  const [leadApCount, setLeadApCount] = useState('1-5 APs');
  const [leadError, setLeadError] = useState('');
  const [leadSuccess, setLeadSuccess] = useState(false);
  const [submittingLead, setSubmittingLead] = useState(false);

  const brandName = settings.businessName || 'BandoLink.net';
  const cleanPhoneDigits = (settings.supportPhone || '+255754000112').replace(/[^\d]/g, '');
  const rscPreview = `/interface bridge add name="bridge-hotspot"
/ip hotspot profile add name="bandolink-prof" \\
  use-radius=yes radius-accounting=yes dns-name="hotspot.bandolink.net"
/radius add service=hotspot address=${settings.radiusHost} \\
  authentication-port=${settings.radiusAuthPort} accounting-port=${settings.radiusAcctPort}
/ip hotspot walled-garden add dst-host="bandolink.net" action=allow
/ip hotspot walled-garden add dst-host="*.bandolink.net" action=allow
/ip hotspot walled-garden add dst-host="*.selcommobile.com" action=allow
/ip service set api-ssl port=8729 disabled=no`;

  async function handleCopyPreview() {
    try {
      await navigator.clipboard.writeText(rscPreview);
      setCopiedSnippet(true);
      window.setTimeout(() => setCopiedSnippet(false), 2000);
    } catch {
      setCopiedSnippet(false);
    }
  }

  async function handleLeadSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLeadError('');
    if (leadName.trim().length < 2 || leadBusiness.trim().length < 2 || leadContact.trim().length < 5) {
      setLeadError(copy.contactSection.form.validationError);
      return;
    }
    setSubmittingLead(true);
    try {
      await submitLead({
        name: leadName,
        business: leadBusiness,
        contact: leadContact,
        apCount: leadApCount,
      });
      setLeadSuccess(true);
      setLeadName('');
      setLeadBusiness('');
      setLeadContact('');
    } catch {
      setLeadError(copy.contactSection.form.submitError);
    } finally {
      setSubmittingLead(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#14191E] text-[#F0F4F6] flex flex-col selection:bg-ace-500/35 selection:text-ace-100">
      {/* Strict 3-Zone Top Bar Contract (64px) — All Options Open in ReUI Pop Views */}
      <header className="sticky top-0 z-40 bg-[#192027]/92 backdrop-blur-md border-b border-smoke-500/25">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setOpenTopbarPop(null);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="text-lg font-bold tracking-tight text-[#F0F4F6] whitespace-nowrap shrink-0 font-[var(--font-display)]"
          >
            {brandName}
          </a>

          <nav aria-label={copy.navAriaLabel} className="hidden md:flex items-center gap-2 text-sm font-medium text-smoke-300">
            {/* 1. Features ReUI Pop View */}
            <Popover
              open={openTopbarPop === 'features'}
              onOpenChange={(next) => setTopbarPopOpen('features', next)}
              align="start"
              surface="dark"
              widthClassName="w-[340px]"
              ariaLabel={copy.nav.features}
              trigger={({ open, toggle }) => (
                <button
                  type="button"
                  onClick={toggle}
                  aria-haspopup="dialog"
                  aria-expanded={open}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    open
                      ? 'bg-[#232D36] text-[#F0F4F6]'
                      : 'text-smoke-300 hover:text-[#F0F4F6] hover:bg-[#222A32]/70'
                  }`}
                >
                  <span>{copy.nav.features}</span>
                  <ChevronDown className={`w-3.5 h-3.5 opacity-75 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
              )}
            >
              <PopoverHeader>
                <PopoverTitle>{copy.nav.features}</PopoverTitle>
                <PopoverDescription>
                  {lang === 'en'
                    ? 'MikroTik, RADIUS, Access Points & automated mobile money billing.'
                    : 'MikroTik, RADIUS, Access Points na malipo ya simu moja kwa moja.'}
                </PopoverDescription>
              </PopoverHeader>
              <div className="p-2 space-y-1">
                <PopoverItem
                  icon={<Router className="w-3.5 h-3.5" aria-hidden="true" />}
                  title={lang === 'en' ? 'MikroTik & Cloud RADIUS' : 'MikroTik & Cloud RADIUS'}
                  description={lang === 'en' ? 'Auto-generated .rsc scripts & real-time CoA.' : 'Skripti za .rsc na udhibiti wa CoA moja kwa moja.'}
                  onClick={() => scrollToSection('mikrotik-ap')}
                />
                <PopoverItem
                  icon={<Wifi className="w-3.5 h-3.5" aria-hidden="true" />}
                  title={lang === 'en' ? 'Multi-Vendor Access Points' : 'Access Points (UniFi, Omada, Ruijie)'}
                  description={lang === 'en' ? 'Bridge Mode & Standalone Captive Portal support.' : 'Inasaidia Bridge Mode na Captive Portal moja kwa moja.'}
                  onClick={() => scrollToSection('mikrotik-ap')}
                />
                <PopoverItem
                  icon={<Cable className="w-3.5 h-3.5" aria-hidden="true" />}
                  title={lang === 'en' ? 'PPPoE, Burst & FUP Limits' : 'PPPoE, Burst & Udhibiti wa Kasi'}
                  description={lang === 'en' ? 'Manage home/office fiber & hotspot subscribers.' : 'Simamia wateja wa nyumbani, ofisi na hotspot.'}
                  onClick={() => scrollToSection('mikrotik-ap')}
                />
                <PopoverItem
                  icon={<Terminal className="w-3.5 h-3.5" aria-hidden="true" />}
                  title={copy.nav.howItWorks}
                  description={lang === 'en' ? '4-step device setup from Serial Number to live Wi-Fi.' : 'Hatua 4 za kuunganisha kifaa hadi kuanza kuuza.'}
                  onClick={() => scrollToSection('hatua')}
                />
              </div>
            </Popover>

            {/* 2. Pricing / Bei ReUI Pop View */}
            <Popover
              open={openTopbarPop === 'pricing'}
              onOpenChange={(next) => setTopbarPopOpen('pricing', next)}
              align="center"
              surface="dark"
              widthClassName="w-[340px]"
              ariaLabel={copy.nav.pricing}
              trigger={({ open, toggle }) => (
                <button
                  type="button"
                  onClick={toggle}
                  aria-haspopup="dialog"
                  aria-expanded={open}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    open
                      ? 'bg-[#232D36] text-[#F0F4F6]'
                      : 'text-smoke-300 hover:text-[#F0F4F6] hover:bg-[#222A32]/70'
                  }`}
                >
                  <span>{copy.nav.pricing}</span>
                  <ChevronDown className={`w-3.5 h-3.5 opacity-75 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
              )}
            >
              <PopoverHeader>
                <PopoverTitle>{lang === 'en' ? 'Monthly System Fee' : 'Ada ya Mwezi ya Mfumo'}</PopoverTitle>
                <PopoverDescription>
                  {lang === 'en'
                    ? 'Sign in free. Monthly plans power live Wi-Fi & billing operations.'
                    : 'Kuingia ni bure. Ada ya mwezi inaendesha mfumo wako wa Wi-Fi na bill.'}
                </PopoverDescription>
              </PopoverHeader>
              <div className="p-2 space-y-1">
                <PopoverItem
                  icon={<Users className="w-3.5 h-3.5" aria-hidden="true" />}
                  title="Standard"
                  description={lang === 'en' ? '1 MikroTik Router + Unlimited APs' : 'Router 1 ya MikroTik + APs bila kikomo'}
                  trailing={<span className="text-xs font-bold text-ace-200 tabular-nums">TZS 15k/mo</span>}
                  onClick={() => {
                    setOpenTopbarPop(null);
                    onNavigate('/jisajili?tier=Standard');
                  }}
                />
                <PopoverItem
                  icon={<Globe className="w-3.5 h-3.5" aria-hidden="true" />}
                  title="Pro ISP"
                  description={lang === 'en' ? 'Multi-Router, PPPoE & WireGuard' : 'Routers nyingi, PPPoE & WireGuard'}
                  trailing={<span className="text-xs font-bold text-emerald-300 tabular-nums">TZS 30k/mo</span>}
                  onClick={() => {
                    setOpenTopbarPop(null);
                    onNavigate('/jisajili?tier=Pro');
                  }}
                />
              </div>
              <PopoverFooter>
                <Button size="sm" variant="ghost" onClick={() => scrollToSection('bei-mfumo')}>
                  {lang === 'en' ? 'Compare Plans' : 'Linganisha'}
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setOpenTopbarPop(null);
                    onNavigate('/jisajili');
                  }}
                >
                  {lang === 'en' ? 'Register' : 'Jisajili'}
                </Button>
              </PopoverFooter>
            </Popover>

            {/* 3. FAQ / Maswali ReUI Pop View */}
            <Popover
              open={openTopbarPop === 'faq'}
              onOpenChange={(next) => setTopbarPopOpen('faq', next)}
              align="center"
              surface="dark"
              widthClassName="w-[340px]"
              ariaLabel={copy.nav.faq}
              trigger={({ open, toggle }) => (
                <button
                  type="button"
                  onClick={toggle}
                  aria-haspopup="dialog"
                  aria-expanded={open}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    open
                      ? 'bg-[#232D36] text-[#F0F4F6]'
                      : 'text-smoke-300 hover:text-[#F0F4F6] hover:bg-[#222A32]/70'
                  }`}
                >
                  <span>{copy.nav.faq}</span>
                  <ChevronDown className={`w-3.5 h-3.5 opacity-75 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
              )}
            >
              <PopoverHeader>
                <PopoverTitle>{copy.nav.faq}</PopoverTitle>
                <PopoverDescription>
                  {lang === 'en'
                    ? 'Quick answers & BandoLink.net support.'
                    : 'Majibu ya haraka na msaada wa moja kwa moja.'}
                </PopoverDescription>
              </PopoverHeader>
              <div className="p-2 space-y-1">
                {copy.faqSection.items.slice(0, 3).map((item) => (
                  <PopoverItem
                    key={item.id}
                    icon={<BellRing className="w-3.5 h-3.5" aria-hidden="true" />}
                    title={item.question}
                    onClick={() => {
                      setOpenFaqId(item.id);
                      scrollToSection('maswali');
                    }}
                  />
                ))}
              </div>
              <PopoverFooter>
                <a
                  href={`https://wa.me/${cleanPhoneDigits}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 hover:text-emerald-200"
                >
                  <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>WhatsApp</span>
                </a>
                <Button size="sm" variant="outline" onClick={() => scrollToSection('wasiliana')}>
                  {copy.nav.requestSetup}
                </Button>
              </PopoverFooter>
            </Popover>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block">
              <LanguageToggle variant="dark" />
            </div>

            <button
              type="button"
              onClick={() => onNavigate('/ingia')}
              className="hidden sm:inline-flex items-center px-3.5 py-2 text-sm font-semibold text-[#F0F4F6] bg-[#222A32] hover:bg-[#2B353F] border border-smoke-500/40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {lang === 'en' ? 'Sign In' : 'Ingia'}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/jisajili')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-[#12181D] bg-ace-300 hover:bg-ace-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {lang === 'en' ? 'Register' : 'Jisajili'}
            </button>

            {/* Mobile Menu — ReUI Pop View */}
            <Popover
              open={openTopbarPop === 'mobile-menu'}
              onOpenChange={(next) => setTopbarPopOpen('mobile-menu', next)}
              align="end"
              surface="dark"
              widthClassName="w-[300px] max-w-[calc(100vw-24px)]"
              ariaLabel={copy.mobileNavAriaLabel}
              className="md:hidden"
              trigger={({ open, toggle }) => (
                <button
                  type="button"
                  aria-label={open ? copy.nav.closeMenu : copy.nav.openMenu}
                  aria-haspopup="dialog"
                  aria-expanded={open}
                  onClick={toggle}
                  className="p-2 text-smoke-200 hover:bg-smoke-700/50 rounded-lg transition-colors cursor-pointer"
                >
                  {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                </button>
              )}
            >
              <PopoverHeader className="flex items-center justify-between gap-2">
                <PopoverTitle>{lang === 'en' ? 'Menu' : 'Menyu'}</PopoverTitle>
                <LanguageToggle variant="dark" />
              </PopoverHeader>
              <div className="p-2 space-y-1">
                <PopoverItem
                  icon={<Terminal className="w-3.5 h-3.5" aria-hidden="true" />}
                  title={copy.nav.howItWorks}
                  onClick={() => scrollToSection('hatua')}
                />
                <PopoverItem
                  icon={<Router className="w-3.5 h-3.5" aria-hidden="true" />}
                  title={copy.nav.ispTools}
                  onClick={() => scrollToSection('mikrotik-ap')}
                />
                <PopoverItem
                  icon={<Globe className="w-3.5 h-3.5" aria-hidden="true" />}
                  title={copy.nav.pricing}
                  onClick={() => scrollToSection('bei-mfumo')}
                />
                <PopoverItem
                  icon={<BellRing className="w-3.5 h-3.5" aria-hidden="true" />}
                  title={copy.nav.faq}
                  onClick={() => scrollToSection('maswali')}
                />
              </div>
              <PopoverFooter className="flex-col items-stretch gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  className="w-full"
                  onClick={() => {
                    setOpenTopbarPop(null);
                    onNavigate('/ingia');
                  }}
                >
                  {lang === 'en' ? 'Sign In' : 'Ingia'}
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  className="w-full"
                  onClick={() => {
                    setOpenTopbarPop(null);
                    onNavigate('/jisajili');
                  }}
                >
                  {lang === 'en' ? 'Register' : 'Jisajili'}
                </Button>
              </PopoverFooter>
            </Popover>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-5 pb-8">
          <div className="relative rounded-2xl overflow-hidden border border-ace-400/25 px-6 sm:px-10 pt-8 pb-10 lg:pt-12 lg:pb-14">
            <XenfiHeroBackground />

            <div className="relative z-10">
              {/* Top Utility Row inside Hero */}
              <div className="flex flex-wrap items-center justify-between gap-4 pb-8 border-b border-smoke-500/25">
                <p className="text-xs font-medium text-ace-200">
                  {copy.hero.kicker}
                </p>
                <LanguageToggle variant="dark" />
              </div>

              {/* Balanced 2-Column Hero Split */}
              <div className="mt-9 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
                <div className="lg:col-span-6 flex flex-col justify-center">
                  <h1
                    className="font-bold tracking-tight text-[#F0F4F6] leading-[1.1]"
                    style={{ fontSize: 'clamp(2.1rem, 4vw, 3.35rem)', textWrap: 'balance' }}
                  >
                    {copy.hero.headline}
                  </h1>
                  <p className="mt-5 text-base sm:text-[17px] text-[#DCE4EA] leading-[1.6] max-w-[54ch]">
                    {copy.hero.subheadline}
                  </p>
                  <div className="mt-8 flex flex-wrap items-center gap-3.5">
                    <button
                      type="button"
                      onClick={() => onNavigate('/jisajili')}
                      className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#12181D] bg-ace-300 hover:bg-ace-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>{copy.hero.primaryCta}</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/ingia')}
                      className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#F0F4F6] bg-smoke-800/85 border border-ace-400/40 hover:bg-smoke-700/90 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>{copy.hero.secondaryCta}</span>
                    </button>
                  </div>
                </div>

                {/* Hardware & Billing Console Summary */}
                <div className="lg:col-span-6">
                  <div className="h-full rounded-xl border border-ace-400/35 bg-[#1C232A]/94 backdrop-blur-md overflow-hidden flex flex-col justify-between shadow-2xl shadow-black/45">
                    <div className="px-5 py-3.5 bg-[#24282D] text-[#E4ECF1] flex items-center justify-between gap-4 border-b border-smoke-500/30">
                      <div className="flex items-center gap-2 text-xs font-medium min-w-0">
                        <Router className="w-4 h-4 text-ace-300 shrink-0" aria-hidden="true" />
                        <span className="truncate">{brandName}</span>
                      </div>
                      <span className="text-xs text-smoke-300 shrink-0">
                        {lang === 'en' ? 'Serial Number Setup' : 'Setup kwa Serial Number'}
                      </span>
                    </div>

                    <div className="p-5 space-y-5 flex-1 flex flex-col justify-between">
                      <div>
                        <p className="text-xs font-medium text-smoke-300 mb-2.5">
                          {copy.hero.consoleGridTitle}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                          <div className="p-3 rounded-lg bg-[#232D36]/85 border border-ace-400/25">
                            <p className="text-smoke-300">{copy.hero.gatewaysLabel}</p>
                            <p className="mt-1 font-semibold text-ace-200 tabular-nums">
                              {routers.length > 0
                                ? `${routers.length} Gateways`
                                : lang === 'en'
                                  ? 'RouterOS v6/v7'
                                  : 'RouterOS v6/v7'}
                            </p>
                            <p className="mt-0.5 text-xs text-[#9EAAB2] truncate">
                              {copy.hero.gatewaysSub}
                            </p>
                          </div>
                          <div className="p-3 rounded-lg bg-[#232D36]/85 border border-ace-400/25">
                            <p className="text-smoke-300">{copy.hero.apsLabel}</p>
                            <p className="mt-1 font-semibold text-ace-200 tabular-nums">
                              {accessPoints.length > 0
                                ? `${accessPoints.length} APs`
                                : 'UniFi / Omada'}
                            </p>
                            <p className="mt-0.5 text-xs text-[#9EAAB2] truncate">
                              {copy.hero.apsSub}
                            </p>
                          </div>
                          <div className="p-3 rounded-lg bg-[#232D36]/85 border border-ace-400/25">
                            <p className="text-smoke-300">{copy.hero.hotspotPppoeLabel}</p>
                            <p className="mt-1 font-semibold text-ace-200 tabular-nums">
                              {pppoeSubscribers.length > 0 ? `${pppoeSubscribers.length} PPPoE` : 'Hotspot & PPPoE'}
                            </p>
                            <p className="mt-0.5 text-xs text-[#9EAAB2] truncate">
                              {copy.hero.hotspotPppoeSub}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="p-4 rounded-lg bg-[#161B20] border border-ace-400/25 space-y-3">
                        <p className="text-xs font-semibold text-[#F0F4F6]">
                          {lang === 'en'
                            ? 'Connect MikroTik or Access Point by Serial Number'
                            : 'Unganisha MikroTik au Access Point kwa Serial Number'}
                        </p>
                        <p className="text-xs text-smoke-300 leading-relaxed">
                          {lang === 'en'
                            ? 'Register to link your router or AP, generate your setup scripts, manage printable vouchers, and collect payments inside your Captive Portal.'
                            : 'Jisajili kuunganisha router au AP yako, kupata setup scripts, kuchapisha vocha, na wateja wako walipie kwenye Captive Portal ya Wi-Fi yako.'}
                        </p>
                        <div className="flex flex-wrap gap-2.5 pt-1">
                          <button
                            type="button"
                            onClick={() => onNavigate('/jisajili')}
                            className="px-3.5 py-2 text-xs font-semibold text-[#12181D] bg-ace-300 hover:bg-ace-200 rounded-md cursor-pointer"
                          >
                            {lang === 'en' ? 'Create Account' : 'Jisajili Sasa'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onNavigate('/ingia')}
                            className="px-3.5 py-2 text-xs font-semibold text-[#F0F4F6] bg-[#242D35] hover:bg-[#2C3741] border border-smoke-500/35 rounded-md cursor-pointer"
                          >
                            {lang === 'en' ? 'Sign In' : 'Ingia Kwenye Akaunti'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Full-Width 4-Column Operational Spec Strip in Smoke Grey */}
        <section className="bg-[#14191E] py-6">
          <div className="max-w-[1200px] mx-auto px-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-smoke-500/30 rounded-xl bg-[#22262B] divide-y sm:divide-y-0 sm:divide-x divide-smoke-500/25">
              {copy.hero.specs.map((spec) => (
                <div key={spec.label} className="p-5">
                  <p className="text-xs text-ace-300">{spec.label}</p>
                  <p className="mt-1 text-base font-semibold text-[#F0F4F6] tabular-nums">{spec.value}</p>
                  <p className="mt-1 text-xs text-smoke-300">{spec.note}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Infinite Hardware Vendor Marquee (XenFi Signature Motion) */}
        <VendorMarquee heading={copy.marquee.heading} />

        {/* 3D Perspective Scroll Parallax Showcase over Access Points Background */}
        <PerspectiveHardwareShowcase
          copy={copy.parallax}
          routersCount={routers.length}
          apsCount={accessPoints.length}
          pppoeCount={pppoeSubscribers.length}
        />

        {/* How It Works — 4 Numbered Operational Steps */}
        <section id="hatua" className="bg-[#212428] py-20 border-b border-smoke-500/25">
          <div className="max-w-[1200px] mx-auto px-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
              <div>
                <p className="text-xs font-medium text-ace-300 mb-2">
                  {copy.stepsSection.kicker}
                </p>
                <h2
                  className="text-2xl md:text-3xl font-bold tracking-tight text-[#F0F4F6]"
                  style={{ textWrap: 'balance' }}
                >
                  {copy.stepsSection.headline}
                </h2>
              </div>
              <p className="text-sm text-smoke-300 max-w-md">{copy.stepsSection.subheadline}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {copy.stepsSection.items.map((item) => (
                <div
                  key={item.step}
                  className="p-6 rounded-xl border border-ace-400/25 bg-[#1F272E] hover:border-ace-300/60 hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between"
                >
                  <div>
                    <p className="text-xs font-semibold text-ace-300 tabular-nums">{item.step}</p>
                    <h3 className="mt-3 text-base font-semibold text-[#F0F4F6]">{item.title}</h3>
                    <p className="mt-2 text-sm text-smoke-300 leading-relaxed">{item.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* System Monthly Subscription Plans (Flat-Fee TZS, 0% Transaction Cut) */}
        <section id="bei-mfumo" className="bg-[#212428] py-20 border-b border-smoke-500/25">
          <div className="max-w-[1200px] mx-auto px-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
              <div>
                <p className="text-xs font-medium text-ace-300 mb-2">
                  {copy.saasPricing.kicker}
                </p>
                <h2
                  className="text-2xl md:text-3xl font-bold tracking-tight text-[#F0F4F6]"
                  style={{ textWrap: 'balance' }}
                >
                  {copy.saasPricing.headline}
                </h2>
              </div>
              <p className="text-sm text-smoke-300 max-w-md">{copy.saasPricing.subheadline}</p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Standard Plan */}
              <div className="p-7 rounded-xl border border-smoke-500/35 bg-[#262A2F] flex flex-col justify-between">
                <div>
                  <div className="flex items-baseline justify-between gap-4">
                    <h3 className="text-xl font-bold text-[#F0F4F6]">{copy.saasPricing.standard.name}</h3>
                    <span className="text-xs text-smoke-300">
                      {copy.saasPricing.standard.audience}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-smoke-300">{copy.saasPricing.standard.desc}</p>
                  <div className="mt-6 pb-5 border-b border-smoke-500/25 flex flex-wrap items-baseline gap-x-6 gap-y-2">
                    <div>
                      <span className="text-3xl font-bold tabular-nums text-[#F0F4F6]">
                        {copy.saasPricing.standard.price}
                      </span>
                      <span className="text-xs text-smoke-300"> {copy.saasPricing.perMonth}</span>
                    </div>
                    <p className="text-xs text-ace-300 tabular-nums">
                      {copy.saasPricing.standard.setup}
                    </p>
                  </div>
                  <ul className="mt-5 space-y-2.5 text-sm text-[#DCE4E9]">
                    {copy.saasPricing.standard.features.map((feat) => (
                      <li key={feat} className="flex items-center gap-2.5">
                        <Check className="w-4 h-4 text-ace-300 shrink-0" aria-hidden="true" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-7 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('/jisajili?tier=Standard')}
                    className="flex-1 py-2.5 px-4 text-sm font-semibold text-[#12181D] bg-[#E4ECF1] hover:bg-ace-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {copy.saasPricing.standard.ctaPrimary}
                  </button>
                  <a
                    href="#wasiliana"
                    className="py-2.5 px-4 text-sm font-semibold text-[#F0F4F6] bg-smoke-700/60 border border-smoke-500/40 hover:bg-smoke-700 rounded-lg transition-colors whitespace-nowrap"
                  >
                    {copy.saasPricing.standard.ctaSecondary}
                  </a>
                </div>
              </div>

              {/* Pro Plan */}
              <div className="p-7 rounded-xl border border-ace-400/60 bg-[#232D36] flex flex-col justify-between">
                <div>
                  <div className="flex items-baseline justify-between gap-4">
                    <h3 className="text-xl font-bold text-[#F0F4F6]">{copy.saasPricing.pro.name}</h3>
                    <span className="text-xs font-semibold text-ace-200">
                      {copy.saasPricing.pro.audience}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-[#C8D4DC]">{copy.saasPricing.pro.desc}</p>
                  <div className="mt-6 pb-5 border-b border-ace-400/25 flex flex-wrap items-baseline gap-x-6 gap-y-2">
                    <div>
                      <span className="text-3xl font-bold tabular-nums text-ace-200">
                        {copy.saasPricing.pro.price}
                      </span>
                      <span className="text-xs text-smoke-300"> {copy.saasPricing.perMonth}</span>
                    </div>
                    <p className="text-xs text-[#E4ECF1] tabular-nums">{copy.saasPricing.pro.setup}</p>
                  </div>
                  <ul className="mt-5 space-y-2.5 text-sm text-[#E4ECF1]">
                    {copy.saasPricing.pro.features.map((feat) => (
                      <li key={feat} className="flex items-center gap-2.5">
                        <Check className="w-4 h-4 text-ace-300 shrink-0" aria-hidden="true" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-7 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('/jisajili?tier=Pro')}
                    className="flex-1 py-2.5 px-4 text-sm font-semibold text-[#12181D] bg-ace-300 hover:bg-ace-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {copy.saasPricing.pro.ctaPrimary}
                  </button>
                  <a
                    href="#wasiliana"
                    className="py-2.5 px-4 text-sm font-semibold text-[#F0F4F6] bg-ace-800/75 border border-ace-400/40 hover:bg-ace-800 rounded-lg transition-colors whitespace-nowrap"
                  >
                    {copy.saasPricing.pro.ctaSecondary}
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities & Hardware Tools Section */}
        <section id="mikrotik-ap" className="relative overflow-hidden bg-[#14191E] py-20 border-b border-smoke-500/25">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0">
            <img
              src={ACCESS_POINTS_BG}
              alt=""
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-center opacity-30"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#171E24]/92 via-[#1F272E]/76 to-[#1A1E22]/94" />
          </div>

          <div className="relative z-10 max-w-[1200px] mx-auto px-6">
            <div className="max-w-2xl mb-10">
              <p className="text-xs font-medium text-emerald-400 mb-2">
                {copy.toolsSection.kicker}
              </p>
              <h2
                className="text-2xl md:text-3xl font-bold tracking-tight text-[#EBF0EE]"
                style={{ textWrap: 'balance' }}
              >
                {copy.toolsSection.headline}
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Card 1: MikroTik RouterOS + WireGuard Config Terminal */}
              <div className="lg:col-span-7 rounded-xl border border-white/[0.09] bg-[#14181B]/95 overflow-hidden flex flex-col">
                <div className="bg-[#0B0E10] text-[#D7E0DC] border-b border-white/[0.08]">
                  <div className="px-5 py-3 border-b border-white/[0.08] flex items-center justify-between gap-4 text-xs text-[#8E9B96]">
                    <span className="inline-flex items-center gap-2 font-mono text-[#EBF0EE] truncate">
                      <Terminal className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                      bandolink-mikrotik-wg.rsc
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyPreview}
                      className="inline-flex items-center gap-1.5 text-[#C7D2CE] hover:text-emerald-400 transition-colors shrink-0 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{copiedSnippet ? copy.toolsSection.copied : copy.toolsSection.copy}</span>
                    </button>
                  </div>
                  <pre className="p-5 text-xs font-mono leading-relaxed text-[#C7D2CE] overflow-x-auto">
                    {rscPreview}
                  </pre>
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="text-lg font-semibold text-[#EBF0EE]">
                      {copy.toolsSection.card1Title}
                    </h3>
                    <p className="mt-2 text-sm text-[#BCC8D0] leading-relaxed">
                      {copy.toolsSection.card1Body}
                    </p>
                  </div>
                  <div className="mt-5 pt-4 border-t border-white/[0.07] flex items-center justify-between text-xs text-[#A5B3BB]">
                    <span>{copy.toolsSection.card1Footer}</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('/jisajili')}
                      className="font-semibold text-emerald-400 hover:underline cursor-pointer"
                    >
                      {copy.toolsSection.card1Cta}
                    </button>
                  </div>
                </div>
              </div>

              {/* Marquee Card 2: Real Access Points Topology Table */}
              <div className="lg:col-span-5 rounded-xl border border-white/[0.09] bg-[#14181B]/95 overflow-hidden flex flex-col">
                <div className="bg-[#0E1214] border-b border-white/[0.08] p-5">
                  <div className="flex items-center justify-between text-xs font-medium text-[#B4C1C9] mb-3">
                    <span className="inline-flex items-center gap-1.5 text-[#EBF0EE] font-semibold">
                      <Wifi className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                      {copy.toolsSection.card2Header}
                    </span>
                    <span className="text-[#9EAAB2]">Serial ID</span>
                  </div>
                  <div className="bg-[#151A1E] border border-white/[0.08] rounded-lg divide-y divide-white/[0.06] text-xs">
                    {accessPoints.slice(0, 3).map((ap) => (
                      <div key={ap.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-[#EBF0EE] truncate">{ap.name}</p>
                          <p className="text-[#8E9B96] truncate">
                            {ap.vendor} · SN:{' '}
                            <span className="font-mono text-[#C7D2CE]">{ap.serialNumber || ap.id}</span>
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono text-[#D7E0DC]">{ap.ipAddress}</p>
                          <p className="text-emerald-400 font-medium">
                            {ap.portalMode === 'Standalone Captive Portal'
                              ? 'Captive Portal'
                              : ap.vlanId > 0
                                ? `VLAN ${ap.vlanId}`
                                : 'Bridge Mode'}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="text-lg font-semibold text-[#EBF0EE]">
                      {copy.toolsSection.card2Title}
                    </h3>
                    <p className="mt-2 text-sm text-[#BCC8D0] leading-relaxed">
                      {copy.toolsSection.card2Body}
                    </p>
                  </div>
                  <div className="mt-5 pt-4 border-t border-white/[0.07] text-xs text-[#8E9B96]">
                    {copy.toolsSection.card2Footer}
                  </div>
                </div>
              </div>

              {/* Tool Card 03: PPPoE, Burst & FUP */}
              <div className="lg:col-span-4 p-6 rounded-xl border border-white/[0.08] bg-[#15191C]">
                <div className="flex items-start gap-3.5">
                  <div className="p-2.5 rounded-lg bg-emerald-500/12 text-emerald-400 shrink-0">
                    <Cable className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#EBF0EE]">
                      {copy.toolsSection.card3Title}
                    </h3>
                    <p className="mt-2 text-sm text-[#BCC8D0] leading-relaxed">
                      {copy.toolsSection.card3Body}
                    </p>
                  </div>
                </div>
              </div>

              {/* Tool Card 04: Resellers POS, RBAC & Tickets */}
              <div className="lg:col-span-4 p-6 rounded-xl border border-white/[0.08] bg-[#15191C]">
                <div className="flex items-start gap-3.5">
                  <div className="p-2.5 rounded-lg bg-white/[0.07] text-[#EBF0EE] shrink-0">
                    <Users className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#EBF0EE]">
                      {copy.toolsSection.card4Title}
                    </h3>
                    <p className="mt-2 text-sm text-[#BCC8D0] leading-relaxed">
                      {copy.toolsSection.card4Body}
                    </p>
                  </div>
                </div>
              </div>

              {/* Tool Card 05: Captive Portal Auto-Connect & Live Router Watchdog */}
              <div className="lg:col-span-4 p-6 rounded-xl border border-white/[0.08] bg-[#15191C]">
                <div className="flex items-start gap-3.5">
                  <div className="p-2.5 rounded-lg bg-emerald-500/12 text-emerald-400 shrink-0">
                    <BellRing className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#EBF0EE]">
                      {copy.toolsSection.card5Title}
                    </h3>
                    <p className="mt-2 text-sm text-[#BCC8D0] leading-relaxed">
                      {copy.toolsSection.card5Body}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Frequently Asked Questions Accordion */}
        <section id="maswali" className="bg-[#212428] py-20 border-b border-smoke-500/25">
          <div className="max-w-[1200px] mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-4">
              <p className="text-xs font-medium text-ace-300 mb-2">
                {copy.faqSection.kicker}
              </p>
              <h2
                className="text-2xl md:text-3xl font-bold tracking-tight text-[#F0F4F6]"
                style={{ textWrap: 'balance' }}
              >
                {copy.faqSection.headline}
              </h2>
              <p className="mt-3 text-sm text-smoke-300 leading-relaxed">
                {copy.faqSection.subheadline}
              </p>
            </div>

            <div className="lg:col-span-8 bg-[#1F272E] border border-ace-400/25 rounded-xl divide-y divide-smoke-500/25 overflow-hidden">
              {copy.faqSection.items.map((item) => {
                const isOpen = openFaqId === item.id;
                return (
                  <div key={item.id}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={`${item.id}-panel`}
                      onClick={() => setOpenFaqId(isOpen ? '' : item.id)}
                      className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-ace-500/12 transition-colors cursor-pointer"
                    >
                      <span className="text-sm font-semibold text-[#F0F4F6]">{item.question}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-smoke-300 shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-ace-300' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {isOpen ? (
                      <div id={`${item.id}-panel`} className="px-6 pb-5 text-sm text-[#CFD9DF] leading-relaxed">
                        {item.answer}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Closing CTA Banner */}
        <KineticHeadlineCTA
          copy={copy.closingCta}
          onNavigate={onNavigate}
        />

        {/* Interactive Setup / Lead Capture Section */}
        <section id="wasiliana" className="border-t border-smoke-500/25 bg-[#202327] py-20">
          <div className="max-w-[1200px] mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5">
              <p className="text-xs font-medium text-ace-300 mb-2">
                {copy.contactSection.kicker}
              </p>
              <h2
                className="text-2xl md:text-3xl font-bold tracking-tight text-[#F0F4F6]"
                style={{ textWrap: 'balance' }}
              >
                {copy.contactSection.headline}
              </h2>
              <p className="mt-3 text-sm text-smoke-300 leading-relaxed">
                {copy.contactSection.subheadline}
              </p>

              <dl className="mt-6 space-y-3 text-sm text-[#CFD9DF] border-t border-smoke-500/25 pt-5">
                <div className="flex items-center gap-3">
                  <Globe className="w-4 h-4 text-ace-300 shrink-0" aria-hidden="true" />
                  <div>
                    <dt className="sr-only">Website</dt>
                    <dd className="font-medium text-[#F0F4F6]">https://bandolink.net</dd>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Mail className="w-4 h-4 text-ace-300 shrink-0" aria-hidden="true" />
                  <div>
                    <dt className="sr-only">Email</dt>
                    <dd className="font-medium text-[#F0F4F6]">msaada@bandolink.net</dd>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Phone className="w-4 h-4 text-ace-300 shrink-0" aria-hidden="true" />
                  <div>
                    <dt className="sr-only">Support Phone</dt>
                    <dd className="font-medium text-[#F0F4F6] tabular-nums">{settings.supportPhone}</dd>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <MapPin className="w-4 h-4 text-ace-300 shrink-0" aria-hidden="true" />
                  <div>
                    <dt className="sr-only">Location</dt>
                    <dd className="text-smoke-300">{copy.contactSection.location}</dd>
                  </div>
                </div>
              </dl>

              <div className="mt-6 flex flex-wrap gap-3">
                <a
                  href={`https://wa.me/${cleanPhoneDigits}?text=${encodeURIComponent(copy.contactSection.whatsappMsg)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#12181D] bg-ace-300 hover:bg-ace-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  <span>{copy.contactSection.whatsappBtn}</span>
                </a>
                <a
                  href={`tel:+${cleanPhoneDigits}`}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#F0F4F6] bg-smoke-800 hover:bg-smoke-700 border border-smoke-500/40 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Phone className="w-4 h-4" aria-hidden="true" />
                  <span>{copy.contactSection.callBtn}</span>
                </a>
              </div>
            </div>

            <div className="lg:col-span-7">
              <form
                onSubmit={handleLeadSubmit}
                className="p-6 md:p-8 rounded-xl border border-ace-400/25 bg-[#1F272E] space-y-4"
                noValidate
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="lead-name" className="block text-xs font-medium text-[#CFD9DF] mb-1.5">
                      {copy.contactSection.form.nameLabel}
                    </label>
                    <input
                      id="lead-name"
                      type="text"
                      value={leadName}
                      onChange={(e) => setLeadName(e.target.value)}
                      placeholder={copy.contactSection.form.namePlaceholder}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#151B20] text-[#F0F4F6] placeholder:text-smoke-400 border border-smoke-500/40 rounded-lg focus:outline-none focus:ring-2 focus:ring-ace-400/35 focus:border-ace-300"
                    />
                  </div>
                  <div>
                    <label htmlFor="lead-business" className="block text-xs font-medium text-[#CFD9DF] mb-1.5">
                      {copy.contactSection.form.businessLabel}
                    </label>
                    <input
                      id="lead-business"
                      type="text"
                      value={leadBusiness}
                      onChange={(e) => setLeadBusiness(e.target.value)}
                      placeholder={copy.contactSection.form.businessPlaceholder}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#151B20] text-[#F0F4F6] placeholder:text-smoke-400 border border-smoke-500/40 rounded-lg focus:outline-none focus:ring-2 focus:ring-ace-400/35 focus:border-ace-300"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="lead-contact" className="block text-xs font-medium text-[#CFD9DF] mb-1.5">
                      {copy.contactSection.form.contactLabel}
                    </label>
                    <input
                      id="lead-contact"
                      type="text"
                      value={leadContact}
                      onChange={(e) => setLeadContact(e.target.value)}
                      placeholder={copy.contactSection.form.contactPlaceholder}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#151B20] text-[#F0F4F6] placeholder:text-smoke-400 border border-smoke-500/40 rounded-lg focus:outline-none focus:ring-2 focus:ring-ace-400/35 focus:border-ace-300"
                    />
                  </div>
                  <div>
                    <label htmlFor="lead-aps" className="block text-xs font-medium text-[#CFD9DF] mb-1.5">
                      {copy.contactSection.form.apCountLabel}
                    </label>
                    <select
                      id="lead-aps"
                      value={leadApCount}
                      onChange={(e) => setLeadApCount(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#151B20] text-[#F0F4F6] border border-smoke-500/40 rounded-lg focus:outline-none focus:ring-2 focus:ring-ace-400/35 focus:border-ace-300"
                    >
                      {copy.contactSection.form.apOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {leadError ? (
                  <p role="alert" className="text-sm text-red-400 font-medium">
                    {leadError}
                  </p>
                ) : null}

                {leadSuccess ? (
                  <p role="status" className="text-sm text-ace-200 font-medium">
                    {copy.contactSection.form.successMessage}
                  </p>
                ) : null}

                <button
                  type="submit"
                  disabled={submittingLead}
                  className="px-5 py-2.5 text-sm font-semibold text-[#12181D] bg-ace-300 hover:bg-ace-200 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  {submittingLead ? copy.contactSection.form.submitting : copy.contactSection.form.submitBtn}
                </button>
              </form>
            </div>
          </div>
        </section>
      </main>

      {/* Complete 4-Column Dark Footer */}
      <footer className="border-t border-smoke-500/25 bg-[#151B20] pt-12 pb-8">
        <div className="max-w-[1200px] mx-auto px-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 pb-10 border-b border-white/[0.08] text-sm">
            <div className="lg:col-span-4 space-y-3">
              <p className="text-base font-bold text-[#EBF0EE] font-[var(--font-display)]">
                {brandName}
              </p>
              <p className="text-xs text-[#B4C1C9] leading-relaxed max-w-xs">
                {copy.footer.description}
              </p>
              <div className="flex items-center gap-3 pt-1">
                <LanguageToggle variant="dark" />
              </div>
            </div>

            <div className="lg:col-span-3 space-y-2.5">
              <p className="text-xs font-semibold text-[#EBF0EE]">{copy.footer.platformHeading}</p>
              <ul className="space-y-2 text-xs text-[#B4C1C9]">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('/ingia')}
                    className="hover:text-[#EBF0EE] transition-colors cursor-pointer"
                  >
                    {copy.footer.portalLink}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('/jisajili')}
                    className="hover:text-[#EBF0EE] transition-colors cursor-pointer"
                  >
                    {copy.footer.adminLink}
                  </button>
                </li>
                <li>
                  <a href="#mikrotik-ap" className="hover:text-[#EBF0EE] transition-colors">
                    {copy.footer.scriptsLink}
                  </a>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2 space-y-2.5">
              <p className="text-xs font-semibold text-[#EBF0EE]">{copy.footer.navHeading}</p>
              <ul className="space-y-2 text-xs text-[#B4C1C9]">
                <li>
                  <a href="#hatua" className="hover:text-[#EBF0EE] transition-colors">
                    {copy.nav.howItWorks}
                  </a>
                </li>
                <li>
                  <a href="#bei-mfumo" className="hover:text-[#EBF0EE] transition-colors">
                    {copy.nav.pricing}
                  </a>
                </li>
                <li>
                  <a href="#maswali" className="hover:text-[#EBF0EE] transition-colors">
                    {copy.nav.faq}
                  </a>
                </li>
                <li>
                  <a href="#wasiliana" className="hover:text-[#EBF0EE] transition-colors">
                    {copy.nav.requestSetup}
                  </a>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-3 space-y-2.5">
              <p className="text-xs font-semibold text-[#EBF0EE]">{copy.footer.legalHeading}</p>
              <ul className="space-y-2 text-xs text-[#B4C1C9]">
                <li className="text-[#C7D2CE]">msaada@bandolink.net</li>
                <li className="text-[#C7D2CE] tabular-nums">{settings.supportPhone}</li>
                <li>
                  <button
                    type="button"
                    onClick={() => setLegalModal('terms')}
                    className="hover:text-[#EBF0EE] transition-colors cursor-pointer"
                  >
                    {copy.footer.termsLink}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setLegalModal('privacy')}
                    className="hover:text-[#EBF0EE] transition-colors cursor-pointer"
                  >
                    {copy.footer.privacyLink}
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#9EAAB2]">
            <p>
              © {new Date().getFullYear()} BandoLink.net — {copy.footer.rights}
            </p>
          </div>
        </div>
      </footer>

      {/* Terms & Privacy Modal */}
      {legalModal ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        >
          <div className="w-full max-w-lg rounded-xl bg-[#15191C] border border-white/15 p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
              <h2 id="legal-modal-title" className="text-base font-bold text-[#EBF0EE]">
                {legalModal === 'terms'
                  ? copy.footer.modalTermsTitle
                  : copy.footer.modalPrivacyTitle}
              </h2>
              <button
                type="button"
                aria-label={copy.footer.modalCloseAria}
                onClick={() => setLegalModal(null)}
                className="p-1.5 text-[#9AA6A1] hover:text-[#EBF0EE] hover:bg-white/10 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm text-[#B6C2BD] leading-relaxed">
              {(legalModal === 'terms' ? copy.footer.termsParagraphs : copy.footer.privacyParagraphs).map(
                (paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                )
              )}
            </div>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg cursor-pointer"
              >
                {copy.footer.modalAcknowledge}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
