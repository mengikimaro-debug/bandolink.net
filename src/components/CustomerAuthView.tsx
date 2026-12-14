import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  KeyRound,
  Loader2,
  LogIn,
  Phone,
  Router,
  ShieldCheck,
  Smartphone,
  UserPlus,
  Wifi,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { detectMobileProvider, normalizeTanzanianPhone } from '../lib/hotspotEngine';
import type { CustomerAccount } from '../lib/types';
import { PWAInstallButton } from './PWAInstallButton';
import {
  Alert,
  AlertDescription,
  Button,
  Card,
  CardContent,
  Input,
  Label,
  Popover,
  PopoverDescription,
  PopoverHeader,
  PopoverItem,
  PopoverTitle,
  ReuiLanguagePopover,
  Tabs,
  TabsList,
  TabsTrigger,
} from './reui';
import { resolveNextOpenPopoverId } from '../lib/reuiPopoverEngine';

interface CustomerAuthViewProps {
  businessName: string;
  wifiSsid: string;
  savedCustomers: CustomerAccount[];
  busy: boolean;
  errorMessage: string;
  onClearError: () => void;
  onLogin: (phone: string, pin: string) => Promise<void>;
  onRegister: (input: {
    fullName: string;
    phone: string;
    pin: string;
    email?: string;
  }) => Promise<void>;
  onNavigate: (path: string) => void;
}

export function CustomerAuthView({
  businessName,
  wifiSsid,
  savedCustomers,
  busy,
  errorMessage,
  onClearError,
  onLogin,
  onRegister,
  onNavigate,
}: CustomerAuthViewProps) {
  const { lang } = useLanguage();
  const isSw = lang === 'sw';

  const [mode, setMode] = useState<'login' | 'register'>(
    savedCustomers.length > 0 ? 'login' : 'register'
  );
  const [loginPhone, setLoginPhone] = useState(savedCustomers[0]?.phone || '');
  const [loginPin, setLoginPin] = useState('');

  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPin, setRegPin] = useState('');

  const normalizedRegPhone = normalizeTanzanianPhone(regPhone);
  const detectedProvider = normalizedRegPhone ? detectMobileProvider(normalizedRegPhone) : null;

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    await onLogin(loginPhone, loginPin);
  }

  async function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault();
    await onRegister({
      fullName: regName,
      phone: regPhone,
      pin: regPin,
      email: regEmail,
    });
  }

  const [openTopbarPop, setOpenTopbarPop] = useState<string | null>(null);

  function setTopbarPopOpen(id: string, nextOpen: boolean) {
    setOpenTopbarPop((prev) =>
      nextOpen ? resolveNextOpenPopoverId(prev, id) : prev === id ? null : prev
    );
  }

  return (
    <div className="min-h-screen bg-[#14191E] text-[#F0F4F6] flex flex-col">
      {/* Compact App Top Bar — All Options Open in ReUI Pop Views */}
      <header className="sticky top-0 z-30 bg-[#192027]/95 backdrop-blur-md border-b border-smoke-500/25">
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <Popover
            open={openTopbarPop === 'nav'}
            onOpenChange={(next) => setTopbarPopOpen('nav', next)}
            align="start"
            surface="dark"
            widthClassName="w-[270px]"
            ariaLabel={isSw ? 'Menyu ya Tovuti' : 'Navigation menu'}
            trigger={({ open, toggle }) => (
              <Button
                variant={open ? 'secondary' : 'ghost'}
                size="sm"
                onClick={toggle}
                aria-haspopup="dialog"
                aria-expanded={open}
                className="px-2.5 text-smoke-200"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isSw ? 'Tovuti' : 'Website'}</span>
                <ChevronDown
                  className={`w-3 h-3 opacity-70 transition-transform ${open ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </Button>
            )}
          >
            <PopoverHeader>
              <PopoverTitle>{businessName}</PopoverTitle>
              <PopoverDescription>
                {isSw ? 'Nenda haraka sehemu yoyote ya mfumo.' : 'Jump to any section of the system.'}
              </PopoverDescription>
            </PopoverHeader>
            <div className="p-2 space-y-1">
              <PopoverItem
                icon={<ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />}
                title={isSw ? 'Tovuti Kuu' : 'Main Website'}
                onClick={() => {
                  setOpenTopbarPop(null);
                  onNavigate('/');
                }}
              />
              <PopoverItem
                icon={<Wifi className="w-3.5 h-3.5" aria-hidden="true" />}
                title={isSw ? 'Captive Portal' : 'Captive Portal'}
                onClick={() => {
                  setOpenTopbarPop(null);
                  onNavigate('/portal');
                }}
              />
              <PopoverItem
                icon={<Router className="w-3.5 h-3.5" aria-hidden="true" />}
                title={isSw ? 'Dashibodi ya Msimamizi' : 'Admin Dashboard'}
                onClick={() => {
                  setOpenTopbarPop(null);
                  onNavigate('/admin');
                }}
              />
            </div>
          </Popover>

          <div className="flex items-center gap-2">
            <Popover
              open={openTopbarPop === 'install'}
              onOpenChange={(next) => setTopbarPopOpen('install', next)}
              align="end"
              surface="dark"
              widthClassName="w-[270px]"
              ariaLabel={isSw ? 'Sakinisha App' : 'Install App'}
              trigger={({ open, toggle }) => (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={toggle}
                  aria-haspopup="dialog"
                  aria-expanded={open}
                >
                  <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isSw ? 'Sakinisha' : 'Install'}</span>
                  <ChevronDown
                    className={`w-3 h-3 transition-transform ${open ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </Button>
              )}
            >
              <PopoverHeader>
                <PopoverTitle>{isSw ? 'Weka App Kwenye Simu' : 'Install App'}</PopoverTitle>
                <PopoverDescription>
                  {isSw ? 'Sakinisha App ya Mteja kwa matumizi ya haraka.' : 'Install the Customer App for quick access.'}
                </PopoverDescription>
              </PopoverHeader>
              <div className="p-3">
                <PWAInstallButton className="w-full" />
              </div>
            </Popover>

            <ReuiLanguagePopover
              surface="dark"
              open={openTopbarPop === 'lang'}
              onOpenChange={(next) => setTopbarPopOpen('lang', next)}
            />
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col justify-center px-4 py-8">
        <div className="w-full max-w-md mx-auto space-y-5">
          {/* App Identity Header */}
          <div className="text-center space-y-2">
            <div className="w-12 h-12 mx-auto rounded-xl bg-[#1F2933] border border-ace-400/35 flex items-center justify-center text-ace-200">
              <Wifi className="w-6 h-6" aria-hidden="true" />
            </div>
            <p className="font-mono text-xs text-ace-300">
              {businessName} · {isSw ? 'App ya Mteja' : 'Customer App'}
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-[#F0F4F6]">
              {isSw ? 'Akaunti Yako ya Wi-Fi' : 'Your Wi-Fi Account'}
            </h1>
            <p className="text-sm text-smoke-300 max-w-sm mx-auto">
              {isSw
                ? `Nunua bando, hifadhi vocha, na fuatilia muda wako kwenye mtandao wa ${wifiSsid}. Bure kabisa kujiunga.`
                : `Buy Wi-Fi bundles, store vouchers, and track your active time on ${wifiSsid}. Free to join.`}
            </p>
          </div>

          {/* ReUI Auth Card */}
          <Card surface="elevated" className="shadow-xl shadow-black/30">
            <CardContent className="p-5 sm:p-6">
              <Tabs
                value={mode}
                onValueChange={(next) => {
                  setMode(next as 'login' | 'register');
                  onClearError();
                }}
              >
                <TabsList
                  aria-label={isSw ? 'Chagua njia ya kuingia' : 'Authentication mode'}
                  className="grid grid-cols-2 w-full"
                >
                  <TabsTrigger value="login">
                    <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isSw ? 'Ingia (Mteja)' : 'Sign In'}</span>
                  </TabsTrigger>
                  <TabsTrigger value="register">
                    <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isSw ? 'Fungua Akaunti' : 'Create Account'}</span>
                  </TabsTrigger>
                </TabsList>
              </Tabs>

              {/* Saved Customers Quick Picker on Login */}
              {mode === 'login' && savedCustomers.length > 0 ? (
                <div className="mt-4 space-y-2">
                  <p className="text-xs font-medium text-smoke-300">
                    {isSw ? 'Akaunti zilizotambulika kwenye kifaa hiki:' : 'Recognized accounts on this device:'}
                  </p>
                  <div className="space-y-1.5">
                    {savedCustomers.slice(0, 3).map((cust) => (
                      <button
                        key={cust.id}
                        type="button"
                        onClick={() => {
                          setLoginPhone(cust.phone);
                          onClearError();
                        }}
                        className={`w-full text-left px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          loginPhone === cust.phone
                            ? 'border-ace-300/60 bg-ace-500/15 text-[#F0F4F6]'
                            : 'border-smoke-500/25 bg-[#14191E] text-smoke-200 hover:border-ace-400/40'
                        }`}
                      >
                        <span className="font-semibold truncate">{cust.fullName}</span>
                        <span className="font-mono text-ace-300 shrink-0">{cust.phone}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Error Alert */}
              {errorMessage ? (
                <Alert variant="destructive" className="mt-4">
                  <AlertDescription>{errorMessage}</AlertDescription>
                </Alert>
              ) : null}

              {mode === 'login' ? (
                <form onSubmit={handleLoginSubmit} className="mt-4 space-y-4">
                  <div>
                    <Label htmlFor="customer-login-phone">
                      {isSw ? 'Namba ya Simu' : 'Phone Number'}
                    </Label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-smoke-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                      <Input
                        id="customer-login-phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        value={loginPhone}
                        onChange={(e) => setLoginPhone(e.target.value)}
                        placeholder="0754 123 456"
                        className="pl-9"
                      />
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="customer-login-pin">
                      {isSw ? 'PIN ya Tarakimu 4' : '4-Digit PIN'}
                    </Label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-smoke-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                      <Input
                        id="customer-login-pin"
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={loginPin}
                        onChange={(e) => setLoginPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="••••"
                        className="pl-9 font-mono tracking-[0.35em]"
                      />
                    </div>
                  </div>

                  <Button type="submit" disabled={busy} className="w-full">
                    {busy ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <LogIn className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>{isSw ? 'Ingia Kwenye App' : 'Sign In to App'}</span>
                  </Button>
                </form>
              ) : (
                <form onSubmit={handleRegisterSubmit} className="mt-4 space-y-3.5">
                  <div>
                    <Label htmlFor="customer-reg-name">
                      {isSw ? 'Jina Kamili' : 'Full Name'}
                    </Label>
                    <Input
                      id="customer-reg-name"
                      type="text"
                      autoComplete="name"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder={isSw ? 'Mfano: Amina Juma' : 'e.g. Amina Juma'}
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <Label htmlFor="customer-reg-phone" className="mb-0">
                        {isSw ? 'Namba ya Simu (M-Pesa / Mixx / Airtel)' : 'Phone Number (Mobile Money)'}
                      </Label>
                      {detectedProvider ? (
                        <span className="font-mono text-[11px] text-emerald-300">{detectedProvider}</span>
                      ) : null}
                    </div>
                    <Input
                      id="customer-reg-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="0754 223 344"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <Label htmlFor="customer-reg-pin">
                        {isSw ? 'Tengeneza PIN (Tarakimu 4)' : 'Create 4-Digit PIN'}
                      </Label>
                      <Input
                        id="customer-reg-pin"
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={regPin}
                        onChange={(e) => setRegPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="1234"
                        className="font-mono tracking-[0.25em]"
                      />
                    </div>

                    <div>
                      <Label htmlFor="customer-reg-email">
                        {isSw ? 'Barua Pepe (Hiari)' : 'Email (Optional)'}
                      </Label>
                      <Input
                        id="customer-reg-email"
                        type="email"
                        autoComplete="email"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="amina@mfano.tz"
                      />
                    </div>
                  </div>

                  <Button type="submit" disabled={busy} className="w-full">
                    {busy ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <UserPlus className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>{isSw ? 'Fungua Akaunti ya Mteja' : 'Create Customer Account'}</span>
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>

          {/* Trust & Free Customer Account Note */}
          <div className="grid grid-cols-2 gap-3 text-xs text-smoke-300">
            <Card className="p-3 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {isSw
                  ? 'Akaunti ya mteja ni bure — unalipia bando lako la Wi-Fi pekee.'
                  : 'Free customer account — you only pay for Wi-Fi bundles.'}
              </span>
            </Card>
            <Card className="p-3 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-ace-300 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {isSw
                  ? 'Vocha, risiti na historia yako huhifadhiwa moja kwa moja.'
                  : 'Your vouchers, receipts, and history stay saved automatically.'}
              </span>
            </Card>
          </div>

          <div className="text-center">
            <button
              type="button"
              onClick={() => onNavigate('/portal')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ace-300 hover:text-ace-200 cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {isSw ? 'Au tumia Captive Portal ya haraka bila akaunti →' : 'Or use quick Captive Portal without account →'}
              </span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
