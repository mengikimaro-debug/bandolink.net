import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Database,
  Receipt,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useHotspotStore } from '../../context/HotspotStoreContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  calculateSubscriptionDaysRemaining,
  detectMobileProvider,
  formatTzs,
  resolveSubscriptionStatus,
  SUBSCRIPTION_TIERS,
} from '../../lib/hotspotEngine';
import type { SubscriptionTier } from '../../lib/types';

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDateOnly(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function SubscriptionTab() {
  const {
    user,
    cloudSynced,
    operatorProfile,
    subscription,
    subscriptionInvoices,
    switchSubscriptionTier,
    payMonthlySubscription,
  } = useHotspotStore();
  const { lang } = useLanguage();
  const isSw = lang === 'sw';

  const currentTier: SubscriptionTier = subscription?.tier || operatorProfile?.selectedTier || 'Standard';
  const [selectedPayTier, setSelectedPayTier] = useState<SubscriptionTier>(currentTier);
  const [payPhone, setPayPhone] = useState(
    subscription?.lastPaymentPhone || operatorProfile?.phone || '0754123456'
  );
  const [months, setMonths] = useState<number>(1);
  const [busyTierSwitch, setBusyTierSwitch] = useState(false);
  const [payBusy, setPayBusy] = useState(false);
  const [payError, setPayError] = useState('');
  const [paySuccess, setPaySuccess] = useState('');

  const effectiveStatus = useMemo(
    () => resolveSubscriptionStatus(subscription),
    [subscription]
  );
  const daysRemaining = useMemo(
    () => (subscription ? calculateSubscriptionDaysRemaining(subscription.currentPeriodEnd) : 0),
    [subscription]
  );
  const detectedNetwork = useMemo(() => detectMobileProvider(payPhone), [payPhone]);
  const selectedTierSpec = SUBSCRIPTION_TIERS[selectedPayTier];
  const totalPayAmount = selectedTierSpec.monthlyFeeTzs * months;

  async function handleTierSwitch(tier: SubscriptionTier) {
    setBusyTierSwitch(true);
    setSelectedPayTier(tier);
    try {
      await switchSubscriptionTier(tier);
    } finally {
      setBusyTierSwitch(false);
    }
  }

  async function handlePaySubmit(e: React.FormEvent) {
    e.preventDefault();
    setPayError('');
    setPaySuccess('');
    setPayBusy(true);
    try {
      const res = await payMonthlySubscription({
        tier: selectedPayTier,
        phone: payPhone,
        months,
      });
      if (!res.ok) {
        setPayError(
          res.error || (isSw ? 'Imeshindwa kulipa ada ya mwezi.' : 'Monthly fee payment failed.')
        );
        return;
      }
      setPaySuccess(
        res.message ||
          (isSw
            ? `Malipo ya ${selectedTierSpec.name} yamepokelewa! Risiti ${res.invoice?.invoiceNumber || ''} imehifadhiwa.`
            : `${selectedTierSpec.name} payment confirmed! Receipt ${res.invoice?.invoiceNumber || ''} saved.`)
      );
    } finally {
      setPayBusy(false);
    }
  }

  const statusBadgeClass =
    effectiveStatus === 'Active'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : effectiveStatus === 'Grace'
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : 'bg-red-50 text-red-800 border-red-200';

  const statusLabel =
    effectiveStatus === 'Active'
      ? isSw
        ? 'Hai (Imelipiwa)'
        : 'Active (Paid)'
      : effectiveStatus === 'Grace'
        ? isSw
          ? 'Muda wa Majaribio (Siku 7)'
          : 'Starter Grace (7 Days)'
        : isSw
          ? 'Imeisha Muda — Lipia'
          : 'Expired — Renew Required';

  return (
    <div className="space-y-6">
      {operatorProfile?.isPlatformOwner ? (
        <section className="bg-emerald-950 text-emerald-50 border border-emerald-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-emerald-300">
              {isSw ? 'Mmiliki Mkuu wa Mfumo (Platform Owner)' : 'Platform Owner Account'}
            </p>
            <p className="text-xs text-emerald-100 mt-1">
              {isSw
                ? 'Hulipii ada ya mwezi na hauna kikomo cha idadi ya MikroTik routers wala Access Points — za kwako mwenyewe au za wateja/resellers wako.'
                : 'You pay no monthly fee and have unlimited MikroTik routers and Access Points for yourself and your clients.'}
            </p>
          </div>
          <span className="px-3 py-1.5 rounded-lg bg-emerald-900 border border-emerald-700 text-xs font-mono font-semibold text-emerald-200">
            {isSw ? 'Vifaa: Bila Kikomo' : 'Devices: Unlimited'}
          </span>
        </section>
      ) : null}

      {/* Database Identity & Account Recognition Card */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <p className="text-xs font-mono text-emerald-700 flex items-center gap-1.5 mb-1">
              <Database className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {user
                  ? cloudSynced
                    ? 'Cloud Firestore + Express Server Database'
                    : 'Cloud Firestore Sync'
                  : 'Express Server Database + Kifaa'}
              </span>
            </p>
            <h2 className="text-lg font-bold text-slate-950">
              {isSw
                ? 'Utambulisho wa Akaunti Yako (Login & Logout)'
                : 'Operator Account Recognition & Database'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isSw
                ? 'Data zako, routers, access points na risiti za ada ya mwezi zinatunzwa kwenye database ili ukitoka na kurudi mfumo ukutambue moja kwa moja.'
                : 'Your profile, routers, access points, and monthly fee receipts are persisted so signing out and returning restores your exact setup.'}
            </p>
          </div>
          <span className={`px-3 py-1 text-xs font-semibold rounded-md border ${statusBadgeClass}`}>
            {statusLabel}
          </span>
        </div>

        <dl className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <dt className="text-slate-500">{isSw ? 'Biashara / Hotspot' : 'Business / Hotspot'}</dt>
            <dd className="mt-1 font-semibold text-slate-950 truncate">
              {operatorProfile?.businessName || 'BandoLink.net'}
            </dd>
            <dd className="text-slate-600 truncate">{operatorProfile?.fullName || user?.displayName || '—'}</dd>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <dt className="text-slate-500">{isSw ? 'Barua Pepe & Simu' : 'Email & Phone'}</dt>
            <dd className="mt-1 font-mono font-medium text-slate-900 truncate">
              {operatorProfile?.email || user?.email || '—'}
            </dd>
            <dd className="font-mono text-slate-600 truncate">{operatorProfile?.phone || '—'}</dd>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <dt className="text-slate-500">{isSw ? 'Kuingia Mwisho (Last Login)' : 'Last Login'}</dt>
            <dd className="mt-1 font-mono font-medium text-slate-900">
              {formatDateTime(operatorProfile?.lastLoginAt || operatorProfile?.joinedAt)}
            </dd>
            <dd className="text-slate-500">
              {isSw ? 'Njia:' : 'Method:'}{' '}
              {operatorProfile?.authMethod === 'device-link'
                ? 'Device Link'
                : isSw
                  ? 'Akaunti'
                  : 'Account'}
            </dd>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <dt className="text-slate-500">{isSw ? 'Kutoka Mwisho (Last Logout)' : 'Last Logout'}</dt>
            <dd className="mt-1 font-mono font-medium text-slate-900">
              {formatDateTime(operatorProfile?.lastLogoutAt)}
            </dd>
            <dd className="text-emerald-700 font-medium">
              {isSw ? 'Vifaa & Data vimehifadhiwa' : 'Hardware & data preserved'}
            </dd>
          </div>
        </dl>
      </section>

      {/* Current Plan & Mobile Money Payment Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Tier Selection & Remaining Days */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-950">
                {isSw ? 'Ada ya Kila Mwezi ya Kutumia Mfumo' : 'Monthly System Operation Fee'}
              </h2>
              <p className="text-xs text-slate-500">
                {isSw
                  ? 'Ada hii ni kwa ajili ya kuendesha mfumo (Captive Portal, RADIUS, WireGuard & PPPoE) na 0% kamisheni — kuingia (Login) au kutoka (Logout) ni bure.'
                  : 'This flat monthly fee covers active system operations (Captive Portal, RADIUS, WireGuard & PPPoE) with 0% sales commission — account login/logout is always free.'}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">{isSw ? 'Siku Zilizobaki' : 'Days Remaining'}</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-950">
                {daysRemaining} {isSw ? 'siku' : 'days'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(['Standard', 'Pro'] as SubscriptionTier[]).map((tierKey) => {
              const spec = SUBSCRIPTION_TIERS[tierKey];
              const isCurrent = currentTier === tierKey;
              return (
                <div
                  key={tierKey}
                  className={`p-4 rounded-xl border transition-colors ${
                    isCurrent
                      ? 'border-emerald-600 bg-emerald-50/50'
                      : 'border-slate-200 bg-slate-50/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-950">{spec.name}</h3>
                      <p className="text-xl font-bold font-mono text-emerald-800 mt-1">
                        {formatTzs(spec.monthlyFeeTzs)}
                        <span className="text-xs font-normal text-slate-500">
                          /{isSw ? 'mwezi' : 'mo'}
                        </span>
                      </p>
                    </div>
                    {isCurrent ? (
                      <span className="px-2 py-0.5 text-[11px] font-semibold bg-emerald-700 text-white rounded">
                        {isSw ? 'Sasa' : 'Current'}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                    {isSw ? spec.maxRoutersLabelSw : spec.maxRoutersLabelEn}
                  </p>
                  <button
                    type="button"
                    disabled={busyTierSwitch || isCurrent}
                    onClick={() => handleTierSwitch(tierKey)}
                    className={`mt-4 w-full py-2 px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      isCurrent
                        ? 'bg-emerald-100 text-emerald-900 cursor-default'
                        : 'bg-white border border-slate-300 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    {isCurrent
                      ? isSw
                        ? 'Kifurushi Chako cha Sasa'
                        : 'Active Plan'
                      : isSw
                        ? `Badilisha kwenda ${tierKey}`
                        : `Switch to ${tierKey}`}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <div>
              <span className="font-semibold text-slate-900">
                {isSw ? 'Muda wa Sasa:' : 'Current Billing Cycle:'}
              </span>{' '}
              <span className="font-mono">
                {formatDateOnly(subscription?.currentPeriodStart)} → {formatDateOnly(subscription?.currentPeriodEnd)}
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 text-emerald-800 font-medium">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>{isSw ? 'MikroTik & Captive Portal Zinafanya Kazi' : 'MikroTik & Captive Portal Active'}</span>
            </span>
          </div>
        </section>

        {/* Right: Pay Monthly Fee via Mobile Money */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center gap-2 mb-1">
            <CreditCard className="w-4 h-4 text-emerald-700" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-950">
              {isSw ? 'Lipia Ada ya Mwezi (Mobile Money)' : 'Pay Monthly Fee (Mobile Money)'}
            </h2>
          </div>
          <p className="text-xs text-slate-500 mb-4">
            {isSw
              ? 'Chagua kifurushi na miezi kisha thibitisha malipo kupitia M-Pesa, Mixx by Yas, Airtel Money au Halopesa.'
              : 'Choose tier and duration, then confirm payment via M-Pesa, Mixx by Yas, Airtel Money, or Halopesa.'}
          </p>

          <form onSubmit={handlePaySubmit} className="space-y-4">
            <div>
              <label htmlFor="sub-pay-tier" className="block text-xs font-medium text-slate-700 mb-1">
                {isSw ? 'Kifurushi cha Mfumo' : 'System Tier'}
              </label>
              <select
                id="sub-pay-tier"
                value={selectedPayTier}
                onChange={(e) => setSelectedPayTier(e.target.value as SubscriptionTier)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600"
              >
                <option value="Standard">BandoLink Standard — TZS 15,000 / mwezi</option>
                <option value="Pro">BandoLink Pro (ISP) — TZS 30,000 / mwezi</option>
              </select>
            </div>

            <div>
              <label htmlFor="sub-pay-months" className="block text-xs font-medium text-slate-700 mb-1">
                {isSw ? 'Idadi ya Miezi' : 'Duration (Months)'}
              </label>
              <select
                id="sub-pay-months"
                value={months}
                onChange={(e) => setMonths(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600"
              >
                <option value={1}>1 {isSw ? 'Mwezi (Siku 30)' : 'Month (30 Days)'}</option>
                <option value={3}>3 {isSw ? 'Miezi (Siku 90)' : 'Months (90 Days)'}</option>
                <option value={6}>6 {isSw ? 'Miezi (Siku 180)' : 'Months (180 Days)'}</option>
                <option value={12}>12 {isSw ? 'Miezi (Mwaka 1)' : 'Months (1 Year)'}</option>
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="sub-pay-phone" className="block text-xs font-medium text-slate-700">
                  {isSw ? 'Namba ya Simu ya Malipo' : 'Payment Phone Number'}
                </label>
                <span className="text-[11px] font-mono text-emerald-700 flex items-center gap-1">
                  <Smartphone className="w-3 h-3" aria-hidden="true" />
                  {detectedNetwork}
                </span>
              </div>
              <input
                id="sub-pay-phone"
                type="tel"
                value={payPhone}
                onChange={(e) => setPayPhone(e.target.value)}
                placeholder="0754 123 456"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
              <span className="text-slate-600">{isSw ? 'Jumla ya Kulipa:' : 'Total Due:'}</span>
              <span className="text-base font-bold font-mono text-slate-950">
                {formatTzs(totalPayAmount)}
              </span>
            </div>

            {payError ? (
              <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {payError}
              </p>
            ) : null}

            {paySuccess ? (
              <p role="status" className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{paySuccess}</span>
              </p>
            ) : null}

            <button
              type="submit"
              disabled={payBusy}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {payBusy
                ? isSw
                  ? 'Inachakata Malipo...'
                  : 'Processing Payment...'
                : isSw
                  ? `Lipia ${formatTzs(totalPayAmount)} Sasa`
                  : `Pay ${formatTzs(totalPayAmount)} Now`}
            </button>
          </form>
        </section>
      </div>

      {/* Invoices & Monthly Payment History */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-slate-700" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-slate-950">
                {isSw ? 'Historia ya Risiti za Ada ya Mwezi' : 'Monthly Subscription Invoice History'}
              </h2>
              <p className="text-xs text-slate-500">
                {isSw
                  ? 'Kila malipo ya ada ya mfumo yanahifadhiwa kwenye database.'
                  : 'All monthly subscription payments saved to the database.'}
              </p>
            </div>
          </div>
          <span className="text-xs font-mono text-slate-600 tabular-nums">
            {subscriptionInvoices.length} {isSw ? 'risiti' : 'invoices'}
          </span>
        </div>

        {subscriptionInvoices.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            {isSw
              ? 'Bado hakuna malipo ya ada ya mwezi yaliyorekodiwa. Tumia fomu hapo juu kulipa au kuongeza muda.'
              : 'No monthly subscription invoices recorded yet. Use the form above to pay or extend your subscription.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-6 font-medium">{isSw ? 'Risiti #' : 'Invoice #'}</th>
                  <th className="py-3 px-4 font-medium">{isSw ? 'Kifurushi' : 'Plan'}</th>
                  <th className="py-3 px-4 font-medium">{isSw ? 'Kipindi' : 'Billing Period'}</th>
                  <th className="py-3 px-4 font-medium">{isSw ? 'Simu & Mtandao' : 'Phone & Network'}</th>
                  <th className="py-3 px-4 font-medium">{isSw ? 'Kiasi' : 'Amount'}</th>
                  <th className="py-3 px-6 font-medium text-right">{isSw ? 'Hali' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subscriptionInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6 font-mono font-semibold text-slate-900">{inv.invoiceNumber}</td>
                    <td className="py-3 px-4 text-slate-700">{inv.planName}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">
                      {formatDateOnly(inv.periodStart)} → {formatDateOnly(inv.periodEnd)}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700">
                      {inv.provider} · {inv.phone}
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-slate-950 tabular-nums">
                      {formatTzs(inv.amountTzs)}
                    </td>
                    <td className="py-3 px-6 text-right">
                      <span className="px-2 py-0.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded">
                        {inv.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
