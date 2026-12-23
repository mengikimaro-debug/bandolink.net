import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  FlaskConical,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  AlertTriangle,
} from 'lucide-react';
import { formatTzs } from '../../lib/hotspotEngine';
import { useHotspotStore } from '../../context/HotspotStoreContext';
import {
  DEFAULT_SMS_GATEWAY_CONFIG,
  type SmsGatewayConfig,
  type SmsReceiptRecord,
} from '../../lib/smsGatewayEngine';
import { Button, Card } from '../reui';

const SAMPLE_SMS_PRESETS: Array<{ label: string; sender: string; message: string }> = [
  {
    label: 'M-Pesa (1,500)',
    sender: 'M-PESA',
    message:
      'BJL48K92MX Imethibitishwa. Umepokea Tsh1,500.00 kutoka 255754123456 - JOHN DOE mnamo 15/12/26 saa 10:15 AM. Salio lako jipya la M-Pesa ni Tsh25,500.00.',
  },
  {
    label: 'Mixx by Yas (500)',
    sender: 'Mixx by Yas',
    message:
      'Umepokea TZS 500 kutoka 255713987654 - AMINA HASSAN. Salio jipya ni TZS 14,500. Kumbukumbu: 88273645190.',
  },
  {
    label: 'Airtel Money (1,000)',
    sender: 'AirtelMoney',
    message:
      'Umepokea TSh 1,000 kutoka 0784112233 JUMANNE ALI. Salio lako jipya ni TSh 12,000. Muamala ID: PP261215.1018.A99210.',
  },
  {
    label: 'Lipa Namba (1,500)',
    sender: 'M-PESA',
    message:
      'BKM77P21QZ Imethibitishwa. Umepokea Tsh 1,500.00 malipo ya Lipa Namba kutoka kwa mteja. Salio jipya ni Tsh 40,000.00.',
  },
];

const JSON_TEMPLATE = '{"sender":"%from%","message":"%text%"}';

export function SmsAutoGatewayPanel() {
  const { ownerToken } = useHotspotStore();
  const [config, setConfig] = useState<SmsGatewayConfig>(DEFAULT_SMS_GATEWAY_CONFIG);
  const [webhookUrl, setWebhookUrl] = useState<string>('');
  const [secretConfigured, setSecretConfigured] = useState(false);
  const [secretSource, setSecretSource] = useState<'env' | 'saved' | 'none'>('none');
  const [activeReady, setActiveReady] = useState(false);

  const [newWebhookSecret, setNewWebhookSecret] = useState('');
  const [currentWebhookSecret, setCurrentWebhookSecret] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState('');
  const [saveError, setSaveError] = useState('');
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const [testSender, setTestSender] = useState('M-PESA');
  const [testMessage, setTestMessage] = useState(SAMPLE_SMS_PRESETS[0].message);
  const [testingSms, setTestingSms] = useState(false);
  const [testResult, setTestResult] = useState<{
    status: string;
    reason: string;
    amountTzs: number | null;
    provider: string;
    txRef: string | null;
    matchedOrderId?: string;
    voucherCode?: string;
  } | null>(null);

  const [logs, setLogs] = useState<SmsReceiptRecord[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const loadGatewayState = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const authHeaders = ownerToken ? { Authorization: `Bearer ${ownerToken}` } : undefined;
      const [cfgRes, logsRes] = await Promise.all([
        fetch('/api/payments/sms-gateway/config', { credentials: 'same-origin' }),
        fetch('/api/payments/sms-gateway/logs', { credentials: 'same-origin', headers: authHeaders }),
      ]);
      if (cfgRes.ok) {
        const cfgData = await cfgRes.json();
        if (cfgData.success && cfgData.config) {
          setConfig(cfgData.config);
          setWebhookUrl(
            cfgData.webhookUrl || `${window.location.origin}/api/payments/sms-webhook`
          );
          setSecretConfigured(Boolean(cfgData.secretConfigured));
          setSecretSource(cfgData.secretSource || 'none');
          setActiveReady(Boolean(cfgData.activeReady));
        }
      }
      if (logsRes.ok) {
        const logsData = await logsRes.json();
        if (logsData.success && Array.isArray(logsData.logs)) {
          setLogs(logsData.logs);
        }
      }
    } catch {
      // Keep UI usable even if request fails transiently
    } finally {
      setLoadingLogs(false);
    }
  }, [ownerToken]);

  useEffect(() => {
    void loadGatewayState();
  }, [loadGatewayState]);

  async function handleCopy(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Clipboard blocked in some non-secure contexts
    }
  }

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    setSaveNotice('');
    setSaveError('');
    setSaving(true);
    try {
      const res = await fetch('/api/payments/sms-gateway/config', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'content-type': 'application/json',
          ...(ownerToken ? { Authorization: `Bearer ${ownerToken}` } : {}),
        },
        body: JSON.stringify({
          ...config,
          newWebhookSecret: newWebhookSecret.trim() || undefined,
          currentWebhookSecret: currentWebhookSecret.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setSaveError(data.message || 'Imeshindwa kuhifadhi mipangilio ya SMS Auto-Gateway.');
        return;
      }
      setConfig(data.config);
      setSecretConfigured(Boolean(data.secretConfigured));
      setSecretSource(data.secretSource || 'none');
      setActiveReady(Boolean(data.activeReady));
      setNewWebhookSecret('');
      setCurrentWebhookSecret('');
      setSaveNotice(data.message || 'Mipangilio imehifadhiwa kikamilifu.');
    } catch {
      setSaveError('Hitilafu ya mtandao wakati wa kuhifadhi mipangilio.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRunTestSms() {
    if (!testMessage.trim()) return;
    setTestingSms(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/payments/sms-gateway/test-sms', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'content-type': 'application/json',
          ...(ownerToken ? { Authorization: `Bearer ${ownerToken}` } : {}),
        },
        body: JSON.stringify({
          sender: testSender,
          message: testMessage,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.record) {
        setTestResult({
          status: data.record.status,
          reason: data.record.reason,
          amountTzs: data.record.amountTzs,
          provider: data.record.provider,
          txRef: data.record.txRef,
          matchedOrderId: data.record.matchedOrderId,
          voucherCode: data.record.voucherCode,
        });
        void loadGatewayState();
      }
    } finally {
      setTestingSms(false);
    }
  }

  const resolvedWebhookUrl =
    webhookUrl || `${window.location.origin}/api/payments/sms-webhook`;

  return (
    <Card surface="light" className="overflow-hidden">
      {/* Header */}
      <div className="p-5 sm:p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50/70">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-slate-900 text-emerald-400 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-950">
                Personal SMS Auto-Gateway (0% Ada ya Gateway)
              </h2>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                  activeReady && secretConfigured
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : config.enabled
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-slate-100 text-slate-700 border-slate-300'
                }`}
              >
                {activeReady && secretConfigured
                  ? 'Iko Hewani (Live)'
                  : config.enabled
                    ? 'Kamilisha Namba / Secret'
                    : 'Imezimwa (Sandbox)'}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600 max-w-2xl leading-relaxed">
              Pokea malipo moja kwa moja kwenye namba yako ya kawaida (M-Pesa, Mixx by Yas,
              Airtel Money, Halopesa) au Lipa Namba. Simu yako ya Android inatuma SMS ya
              uthibitisho hapa na Wi-Fi ya mteja inawaka kiotomatiki bila kuhitaji ClickPesa au
              Selcom.
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer shrink-0 select-none">
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(e) => setConfig((prev) => ({ ...prev, enabled: e.target.checked }))}
            className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 cursor-pointer"
          />
          <span>Washa SMS Auto-Gateway</span>
        </label>
      </div>

      {/* Main 2-Column Body */}
      <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Receiver Numbers & Secret Form */}
        <form onSubmit={handleSaveConfig} className="lg:col-span-7 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="sms-receiver-name"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Jina la Mpokeaji (Kwenye Simu/Lipa)
              </label>
              <input
                id="sms-receiver-name"
                type="text"
                value={config.receiverName}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, receiverName: e.target.value }))
                }
                placeholder="Mfano: BandoLink Wi-Fi"
                className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="sms-lipa-namba"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Lipa Namba / Merchant Till (Hiari)
              </label>
              <input
                id="sms-lipa-namba"
                type="text"
                value={config.lipaNamba}
                onChange={(e) => setConfig((prev) => ({ ...prev, lipaNamba: e.target.value }))}
                placeholder="Mfano: 5512345"
                className="w-full h-9 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="sms-mpesa-num"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Namba ya M-Pesa (Vodacom)
              </label>
              <input
                id="sms-mpesa-num"
                type="tel"
                value={config.mpesaNumber}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, mpesaNumber: e.target.value }))
                }
                placeholder="0754 000 000"
                className="w-full h-9 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="sms-mixx-num"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Namba ya Mixx by Yas (Tigo)
              </label>
              <input
                id="sms-mixx-num"
                type="tel"
                value={config.mixxNumber}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, mixxNumber: e.target.value }))
                }
                placeholder="0713 000 000"
                className="w-full h-9 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="sms-airtel-num"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Namba ya Airtel Money
              </label>
              <input
                id="sms-airtel-num"
                type="tel"
                value={config.airtelNumber}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, airtelNumber: e.target.value }))
                }
                placeholder="0784 000 000"
                className="w-full h-9 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="sms-halopesa-num"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Namba ya Halopesa
              </label>
              <input
                id="sms-halopesa-num"
                type="tel"
                value={config.halopesaNumber}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, halopesaNumber: e.target.value }))
                }
                placeholder="0621 000 000"
                className="w-full h-9 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
              />
            </div>
          </div>

          {/* Webhook Secret Security Section */}
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                <KeyRound className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                <span>Ufunguo wa Usalama (X-Webhook-Secret)</span>
              </div>
              <span
                className={`text-[11px] font-medium ${
                  secretConfigured ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {secretSource === 'env'
                  ? 'Imewekwa kupitia Railway Env'
                  : secretSource === 'saved'
                    ? 'Imehifadhiwa (Imesimbwa)'
                    : 'Haijawekwa bado'}
              </span>
            </div>

            {secretSource === 'env' ? (
              <p className="text-xs text-slate-600">
                Seva inatumia <code className="font-mono text-slate-900">SMS_WEBHOOK_SECRET</code>{' '}
                kutoka kwenye Railway Variables. Weka thamani hiyo hiyo kwenye Header ya app yako ya
                SMS Forwarder.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {secretSource === 'saved' ? (
                  <input
                    type="password"
                    value={currentWebhookSecret}
                    onChange={(e) => setCurrentWebhookSecret(e.target.value)}
                    placeholder="Ufunguo wa zamani (kubadilisha)"
                    aria-label="Ufunguo wa zamani wa webhook"
                    className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
                  />
                ) : null}
                <input
                  type="password"
                  value={newWebhookSecret}
                  onChange={(e) => setNewWebhookSecret(e.target.value)}
                  placeholder={
                    secretSource === 'saved'
                      ? 'Ufunguo mpya (herufi 8+)'
                      : 'Tengeneza ufunguo wa siri (herufi 8+)'
                  }
                  aria-label="Ufunguo mpya wa webhook"
                  className={`h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900 ${
                    secretSource === 'saved' ? '' : 'sm:col-span-2'
                  }`}
                />
              </div>
            )}
          </div>

          {saveError ? (
            <div
              role="alert"
              className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{saveError}</span>
            </div>
          ) : null}
          {saveNotice ? (
            <div
              role="status"
              className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{saveNotice}</span>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" size="sm" variant="primary" disabled={saving}>
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{saving ? 'Inahifadhi...' : 'Hifadhi Mipangilio ya SMS Gateway'}</span>
            </Button>
          </div>
        </form>

        {/* Right: Android Forwarder Setup + Test SMS */}
        <div className="lg:col-span-5 space-y-4">
          <div className="p-4 rounded-lg bg-slate-900 text-slate-100 space-y-3">
            <p className="text-xs font-semibold text-emerald-400">
              Hatua za Kuunganisha Simu ya Android (SMS Forwarder / MacroDroid)
            </p>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>1. Webhook URL (POST)</span>
                <button
                  type="button"
                  onClick={() => void handleCopy('url', resolvedWebhookUrl)}
                  className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 cursor-pointer"
                >
                  {copiedField === 'url' ? (
                    <>
                      <Check className="w-3 h-3" aria-hidden="true" />
                      <span>Imenakiliwa</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" aria-hidden="true" />
                      <span>Nakili URL</span>
                    </>
                  )}
                </button>
              </div>
              <code className="block p-2 rounded bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-100 break-all">
                {resolvedWebhookUrl}
              </code>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>2. Header &amp; JSON Body</span>
                <button
                  type="button"
                  onClick={() => void handleCopy('json', JSON_TEMPLATE)}
                  className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 cursor-pointer"
                >
                  {copiedField === 'json' ? (
                    <>
                      <Check className="w-3 h-3" aria-hidden="true" />
                      <span>Imenakiliwa</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" aria-hidden="true" />
                      <span>Nakili JSON</span>
                    </>
                  )}
                </button>
              </div>
              <code className="block p-2 rounded bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-200 break-all">
                Header: X-Webhook-Secret: &lt;Ufunguo-Wako&gt;
                <br />
                Body: {JSON_TEMPLATE}
              </code>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Chuja SMS zinazotoka kwa <span className="text-slate-200 font-mono">M-PESA</span>,{' '}
              <span className="text-slate-200 font-mono">Mixx</span>,{' '}
              <span className="text-slate-200 font-mono">TigoPesa</span>,{' '}
              <span className="text-slate-200 font-mono">AirtelMoney</span> au{' '}
              <span className="text-slate-200 font-mono">HaloPesa</span> pekee.
            </p>
          </div>

          {/* Live SMS Parser Tester */}
          <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                <FlaskConical className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                <span>Jaribu SMS ya Mfano (Live Tester)</span>
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_SMS_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setTestSender(preset.sender);
                    setTestMessage(preset.message);
                  }}
                  className="px-2 py-1 text-[11px] font-medium rounded border border-slate-300 bg-white text-slate-700 hover:border-slate-900 hover:text-slate-950 cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <textarea
              rows={3}
              value={testMessage}
              onChange={(e) => setTestMessage(e.target.value)}
              aria-label="Ujumbe wa SMS wa majaribio"
              className="w-full p-2.5 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
            />

            <Button
              type="button"
              size="sm"
              variant="lightOutline"
              disabled={testingSms}
              onClick={() => void handleRunTestSms()}
            >
              <span>{testingSms ? 'Inachambua SMS...' : 'Tuma SMS ya Majaribio'}</span>
            </Button>

            {testResult ? (
              <div
                role="status"
                className={`p-2.5 rounded-lg border text-xs space-y-1 ${
                  testResult.status === 'Matched'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-white border-slate-200 text-slate-800'
                }`}
              >
                <p className="font-semibold">
                  Hali: {testResult.status} · {testResult.provider}
                  {testResult.amountTzs ? ` · ${formatTzs(testResult.amountTzs)}` : ''}
                </p>
                {testResult.txRef ? (
                  <p className="font-mono text-[11px]">Ref: {testResult.txRef}</p>
                ) : null}
                {testResult.voucherCode ? (
                  <p className="font-mono text-[11px] font-bold text-emerald-800">
                    Oda {testResult.matchedOrderId} Imelipwa · Vocha: {testResult.voucherCode}
                  </p>
                ) : null}
                <p className="text-[11px] text-slate-600">{testResult.reason}</p>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Recent Incoming SMS Receipts Log */}
      {logs.length > 0 ? (
        <div className="border-t border-slate-200 p-5 sm:p-6 bg-slate-50/40">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              SMS za Malipo Zilizopokelewa Hivi Karibuni ({logs.length})
            </h3>
            <button
              type="button"
              onClick={() => void loadGatewayState()}
              disabled={loadingLogs}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-950 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingLogs ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Sasisha</span>
            </button>
          </div>
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3 font-semibold">Mtandao</th>
                  <th className="py-2 px-3 font-semibold">Kiasi</th>
                  <th className="py-2 px-3 font-semibold">Mteja / Ref</th>
                  <th className="py-2 px-3 font-semibold">Hali</th>
                  <th className="py-2 px-3 font-semibold">Oda / Vocha</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.slice(0, 6).map((item) => (
                  <tr key={item.id}>
                    <td className="py-2 px-3 font-medium text-slate-900">
                      {item.provider}
                      {item.isTest ? (
                        <span className="ml-1.5 text-[10px] font-mono text-slate-500">(Test)</span>
                      ) : null}
                    </td>
                    <td className="py-2 px-3 font-mono font-semibold text-slate-900">
                      {item.amountTzs ? formatTzs(item.amountTzs) : '—'}
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-600">
                      {item.senderPhoneMasked || 'Lipa Namba'}
                      {item.txRef ? ` · ${item.txRef}` : ''}
                    </td>
                    <td className="py-2 px-3">
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded text-[11px] font-semibold ${
                          item.status === 'Matched'
                            ? 'bg-emerald-50 text-emerald-800'
                            : item.status === 'Duplicate'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-700">
                      {item.matchedOrderId ? (
                        <span>
                          {item.matchedOrderId} →{' '}
                          <strong className="text-emerald-800">{item.voucherCode}</strong>
                        </span>
                      ) : (
                        <span className="text-slate-500 font-sans">{item.reason}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
