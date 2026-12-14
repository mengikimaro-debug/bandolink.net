import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  LifeBuoy,
  PauseCircle,
  PlayCircle,
  Plus,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { useHotspotStore } from '../../context/HotspotStoreContext';
import { computeResellerCommission, formatTzs } from '../../lib/hotspotEngine';
import type { StaffRole, TicketPriority, TicketStatus } from '../../lib/types';

const STAFF_ROLES: StaffRole[] = ['Reseller', 'Technician', 'Cashier', 'Admin'];
const TICKET_PRIORITIES: TicketPriority[] = ['Low', 'Medium', 'High'];

export function TeamTicketsTab() {
  const {
    staffMembers,
    supportTickets,
    routers,
    accessPoints,
    addStaffMember,
    updateStaffMember,
    topUpResellerPos,
    deleteStaffMember,
    addSupportTicket,
    updateSupportTicket,
    deleteSupportTicket,
  } = useHotspotStore();

  const [view, setView] = useState<'team' | 'tickets'>('team');

  // Staff / Reseller form state
  const [fullName, setFullName] = useState('');
  const [staffRole, setStaffRole] = useState<StaffRole>('Reseller');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [commissionRate, setCommissionRate] = useState('15');
  const [initialPosBalance, setInitialPosBalance] = useState('50000');
  const [assignedSite, setAssignedSite] = useState('');
  const [staffError, setStaffError] = useState('');
  const [staffNotice, setStaffNotice] = useState('');

  // Support Ticket form state
  const [subject, setSubject] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deviceSerial, setDeviceSerial] = useState('');
  const [assignedTo, setAssignedTo] = useState(staffMembers[0]?.fullName || 'Timu ya Ufundi');
  const [priority, setPriority] = useState<TicketPriority>('Medium');
  const [notes, setNotes] = useState('');
  const [ticketError, setTicketError] = useState('');
  const [ticketNotice, setTicketNotice] = useState('');
  const [ticketFilter, setTicketFilter] = useState<'All' | TicketStatus>('All');

  const deviceOptions = useMemo(() => {
    const items: Array<{ sn: string; label: string }> = [];
    for (const r of routers) {
      if (r.serialNumber) items.push({ sn: r.serialNumber, label: `${r.name} (SN: ${r.serialNumber})` });
    }
    for (const ap of accessPoints) {
      if (ap.serialNumber) items.push({ sn: ap.serialNumber, label: `${ap.name} (SN: ${ap.serialNumber})` });
    }
    return items;
  }, [accessPoints, routers]);

  const filteredTickets = useMemo(() => {
    if (ticketFilter === 'All') return supportTickets;
    return supportTickets.filter((t) => t.status === ticketFilter);
  }, [supportTickets, ticketFilter]);

  const totalPosFloatTzs = staffMembers.reduce((sum, m) => sum + m.posBalanceTzs, 0);
  const resellersCount = staffMembers.filter((m) => m.role === 'Reseller').length;
  const openTicketsCount = supportTickets.filter((t) => t.status !== 'Resolved').length;

  async function handleAddStaff(e: React.FormEvent) {
    e.preventDefault();
    setStaffError('');
    setStaffNotice('');

    if (fullName.trim().length < 2) {
      setStaffError('Weka jina kamili la wakala au mfanyakazi.');
      return;
    }
    if (staffPhone.trim().length < 9) {
      setStaffError('Weka namba sahihi ya simu.');
      return;
    }
    if (!staffEmail.includes('@')) {
      setStaffError('Weka barua pepe sahihi.');
      return;
    }

    const rate = Math.max(0, Math.min(50, Number(commissionRate) || 0));
    const balance = Math.max(0, Math.round(Number(initialPosBalance) || 0));

    await addStaffMember({
      fullName: fullName.trim(),
      role: staffRole,
      phone: staffPhone.trim(),
      email: staffEmail.trim(),
      commissionRate: rate,
      posBalanceTzs: balance,
      vouchersSold: 0,
      assignedSite: assignedSite.trim() || 'Matawi Yote',
      status: 'Active',
    });

    setFullName('');
    setStaffPhone('');
    setStaffEmail('');
    setAssignedSite('');
    setStaffNotice(`Akaunti ya ${staffRole} imeongezwa kwenye timu.`);
  }

  async function handleAddTicket(e: React.FormEvent) {
    e.preventDefault();
    setTicketError('');
    setTicketNotice('');

    if (subject.trim().length < 3 || customerName.trim().length < 2) {
      setTicketError('Weka kichwa cha tatizo na jina la mteja.');
      return;
    }
    if (customerPhone.trim().length < 9) {
      setTicketError('Weka namba sahihi ya simu ya mteja.');
      return;
    }

    const ticketCode = `TKT-${String(1000 + supportTickets.length + 1)}`;

    await addSupportTicket({
      ticketCode,
      subject: subject.trim(),
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      ...(deviceSerial ? { deviceSerial } : {}),
      assignedTo: assignedTo.trim() || 'Timu ya Ufundi',
      priority,
      status: 'Open',
      notes: notes.trim() || 'Inasubiri uchunguzi wa fundi.',
    });

    setSubject('');
    setCustomerName('');
    setCustomerPhone('');
    setDeviceSerial('');
    setNotes('');
    setTicketNotice(`Tiketi ${ticketCode} imefunguliwa.`);
  }

  return (
    <div className="space-y-6">
      {/* KPI Summary & View Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div role="tablist" aria-label="Sehemu ya Mawakala na Tiketi" className="inline-flex p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            role="tab"
            type="button"
            aria-selected={view === 'team'}
            onClick={() => setView('team')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              view === 'team' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Mawakala &amp; Timu ({staffMembers.length})</span>
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={view === 'tickets'}
            onClick={() => setView('tickets')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              view === 'tickets' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LifeBuoy className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Tiketi za Msaada ({openTicketsCount} wazi)</span>
          </button>
        </div>

        <p className="text-xs text-slate-600 font-mono tabular-nums">
          Mawakala: {resellersCount} · Salio la POS: {formatTzs(totalPosFloatTzs)} · Tiketi Wazi: {openTicketsCount}
        </p>
      </div>

      {view === 'team' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Add Reseller / Staff Form */}
          <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-base font-semibold text-slate-950">Ongeza Wakala au Mfanyakazi</h2>
            <p className="mt-1 text-xs text-slate-500">
              Panga ruhusa (RBAC), asilimia ya kamisheni ya muuzaji wa voucher (POS), na eneo la kazi.
            </p>

            <form onSubmit={handleAddStaff} className="mt-5 space-y-3.5" noValidate>
              <div>
                <label htmlFor="stf-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Jina Kamili
                </label>
                <input
                  id="stf-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Mfano: Baraka Voucher POS"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="stf-role" className="block text-xs font-medium text-slate-700 mb-1">
                    Jukumu (RBAC)
                  </label>
                  <select
                    id="stf-role"
                    value={staffRole}
                    onChange={(e) => setStaffRole(e.target.value as StaffRole)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  >
                    {STAFF_ROLES.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="stf-phone" className="block text-xs font-medium text-slate-700 mb-1">
                    Simu
                  </label>
                  <input
                    id="stf-phone"
                    type="text"
                    value={staffPhone}
                    onChange={(e) => setStaffPhone(e.target.value)}
                    placeholder="255712334455"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="stf-email" className="block text-xs font-medium text-slate-700 mb-1">
                  Barua Pepe
                </label>
                <input
                  id="stf-email"
                  type="email"
                  value={staffEmail}
                  onChange={(e) => setStaffEmail(e.target.value)}
                  placeholder="wakala@bandolink.net"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="stf-comm" className="block text-xs font-medium text-slate-700 mb-1">
                    Kamisheni (0–50%)
                  </label>
                  <input
                    id="stf-comm"
                    type="number"
                    min={0}
                    max={50}
                    value={commissionRate}
                    onChange={(e) => setCommissionRate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                </div>
                <div>
                  <label htmlFor="stf-pos" className="block text-xs font-medium text-slate-700 mb-1">
                    Salio la POS (TZS)
                  </label>
                  <input
                    id="stf-pos"
                    type="number"
                    min={0}
                    step={1000}
                    value={initialPosBalance}
                    onChange={(e) => setInitialPosBalance(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="stf-site" className="block text-xs font-medium text-slate-700 mb-1">
                  Eneo / Tawi Alilopangiwa
                </label>
                <input
                  id="stf-site"
                  type="text"
                  value={assignedSite}
                  onChange={(e) => setAssignedSite(e.target.value)}
                  placeholder="Mfano: Kariakoo / Ubungo"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>

              {staffError ? <p role="alert" className="text-xs font-medium text-red-700">{staffError}</p> : null}
              {staffNotice ? <p role="status" className="text-xs font-medium text-emerald-800">{staffNotice}</p> : null}

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Sajili Mwanachama</span>
              </button>
            </form>
          </section>

          {/* Resellers & Staff Table */}
          <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-950">Orodha ya Mawakala (POS) &amp; Timu</h2>
                <p className="text-xs text-slate-500">
                  Ongeza salio la POS kwa mawakala wa voucher na dhibiti ruhusa za timu
                </p>
              </div>
              <span className="text-xs font-mono text-slate-600 tabular-nums">{staffMembers.length} akaunti</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-6 font-medium">Jina &amp; Mawasiliano</th>
                    <th className="py-3 px-4 font-medium">Jukumu / Tawi</th>
                    <th className="py-3 px-4 font-medium text-right">Salio la POS</th>
                    <th className="py-3 px-4 font-medium">Hali</th>
                    <th className="py-3 px-6 font-medium text-right">Hatua</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {staffMembers.map((member) => {
                    const sampleCommTzs = computeResellerCommission(100000, member.commissionRate);
                    return (
                      <tr key={member.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-6">
                          <div className="font-semibold text-slate-900">{member.fullName}</div>
                          <div className="text-xs font-mono text-slate-500">
                            {member.phone} · {member.email}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          <div className="font-semibold text-slate-900">
                            {member.role}
                            {member.commissionRate > 0 ? ` · ${member.commissionRate}%` : ''}
                          </div>
                          <div className="text-slate-500">
                            {member.assignedSite} · Voucher {member.vouchersSold}
                          </div>
                          {member.commissionRate > 0 ? (
                            <div className="text-[11px] font-mono text-slate-400">
                              Kamisheni/100k: {formatTzs(sampleCommTzs)}
                            </div>
                          ) : null}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-950">
                          {formatTzs(member.posBalanceTzs)}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-semibold">
                          <span className={member.status === 'Active' ? 'text-emerald-700' : 'text-amber-700'}>
                            {member.status === 'Active' ? 'Hai' : 'Imesitishwa'}
                          </span>
                        </td>
                        <td className="py-3.5 px-6 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => topUpResellerPos(member.id, 50000)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md whitespace-nowrap cursor-pointer"
                            >
                              <Wallet className="w-3 h-3" aria-hidden="true" />
                              <span>+50k POS</span>
                            </button>
                            <button
                              type="button"
                              aria-label={member.status === 'Active' ? `Sitisha ${member.fullName}` : `Washa ${member.fullName}`}
                              onClick={() =>
                                updateStaffMember(member.id, {
                                  status: member.status === 'Active' ? 'Suspended' : 'Active',
                                })
                              }
                              className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
                            >
                              {member.status === 'Active' ? (
                                <PauseCircle className="w-4 h-4 text-amber-700" />
                              ) : (
                                <PlayCircle className="w-4 h-4 text-emerald-700" />
                              )}
                            </button>
                            <button
                              type="button"
                              aria-label={`Futa ${member.fullName}`}
                              onClick={() => deleteStaffMember(member.id)}
                              className="p-1.5 text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* New Support Ticket Form */}
          <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-base font-semibold text-slate-950">Fungua Tiketi ya Msaada</h2>
            <p className="mt-1 text-xs text-slate-500">
              Fuatilia matatizo ya mtandao, wateja wa PPPoE/Hotspot na uunganishe Serial Number ya kifaa husika.
            </p>

            <form onSubmit={handleAddTicket} className="mt-5 space-y-3.5" noValidate>
              <div>
                <label htmlFor="tkt-subject" className="block text-xs font-medium text-slate-700 mb-1">
                  Kichwa cha Tatizo
                </label>
                <input
                  id="tkt-subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Mfano: Kasi ndogo ghorofa ya 2"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="tkt-customer" className="block text-xs font-medium text-slate-700 mb-1">
                    Jina la Mteja
                  </label>
                  <input
                    id="tkt-customer"
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Mfano: Grace M."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                </div>
                <div>
                  <label htmlFor="tkt-phone" className="block text-xs font-medium text-slate-700 mb-1">
                    Simu ya Mteja
                  </label>
                  <input
                    id="tkt-phone"
                    type="text"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="255765441122"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="tkt-priority" className="block text-xs font-medium text-slate-700 mb-1">
                    Kipaumbele
                  </label>
                  <select
                    id="tkt-priority"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TicketPriority)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  >
                    {TICKET_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="tkt-assigned" className="block text-xs font-medium text-slate-700 mb-1">
                    Fundi / Mhusika
                  </label>
                  <input
                    id="tkt-assigned"
                    type="text"
                    value={assignedTo}
                    onChange={(e) => setAssignedTo(e.target.value)}
                    placeholder="Timu ya Ufundi"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="tkt-sn" className="block text-xs font-medium text-slate-700 mb-1">
                  Serial ya Kifaa (Hiari)
                </label>
                <select
                  id="tkt-sn"
                  value={deviceSerial}
                  onChange={(e) => setDeviceSerial(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                >
                  <option value="">— Hakuna —</option>
                  {deviceOptions.map((item) => (
                    <option key={item.sn} value={item.sn}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="tkt-notes" className="block text-xs font-medium text-slate-700 mb-1">
                  Maelezo ya Kiufundi
                </label>
                <textarea
                  id="tkt-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Eleza kilichoripotiwa na hatua za mwanzo..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>

              {ticketError ? <p role="alert" className="text-xs font-medium text-red-700">{ticketError}</p> : null}
              {ticketNotice ? <p role="status" className="text-xs font-medium text-emerald-800">{ticketNotice}</p> : null}

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Fungua Tiketi</span>
              </button>
            </form>
          </section>

          {/* Support Tickets Table */}
          <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-950">Tiketi za Msaada wa Kiufundi</h2>
                <p className="text-xs text-slate-500">
                  Simamia maombi ya wateja kutoka mwanzo hadi yatatuliwe
                </p>
              </div>
              <select
                aria-label="Chuja tiketi kwa hali"
                value={ticketFilter}
                onChange={(e) => setTicketFilter(e.target.value as 'All' | TicketStatus)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
              >
                <option value="All">Tiketi Zote</option>
                <option value="Open">Wazi (Open)</option>
                <option value="In Progress">Inafanyiwa Kazi</option>
                <option value="Resolved">Imetatuliwa</option>
              </select>
            </div>

            <div className="divide-y divide-slate-100">
              {filteredTickets.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  Hakuna tiketi kwenye kichujio hiki.
                </div>
              ) : (
                filteredTickets.map((tkt) => (
                  <div
                    key={tkt.id}
                    className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 hover:bg-slate-50/70"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-mono text-xs text-slate-400">{tkt.ticketCode}</span>
                        <span className="font-semibold text-slate-950">{tkt.subject}</span>
                        <span
                          className={`text-xs font-semibold ${
                            tkt.priority === 'High'
                              ? 'text-red-700'
                              : tkt.priority === 'Medium'
                                ? 'text-amber-700'
                                : 'text-slate-500'
                          }`}
                        >
                          · {tkt.priority}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{tkt.notes}</p>
                      <p className="text-xs font-mono text-slate-500">
                        {tkt.customerName} ({tkt.customerPhone}) · Fundi: {tkt.assignedTo}
                        {tkt.deviceSerial ? ` · SN: ${tkt.deviceSerial}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-xs font-semibold mr-1 ${
                          tkt.status === 'Resolved'
                            ? 'text-emerald-700'
                            : tkt.status === 'In Progress'
                              ? 'text-amber-700'
                              : 'text-slate-700'
                        }`}
                      >
                        {tkt.status === 'Resolved'
                          ? 'Imetatuliwa'
                          : tkt.status === 'In Progress'
                            ? 'Inafanyiwa Kazi'
                            : 'Wazi'}
                      </span>

                      {tkt.status !== 'Resolved' ? (
                        <>
                          {tkt.status === 'Open' ? (
                            <button
                              type="button"
                              onClick={() => updateSupportTicket(tkt.id, { status: 'In Progress' })}
                              className="px-2.5 py-1 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap cursor-pointer"
                            >
                              Anza Kazi
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => updateSupportTicket(tkt.id, { status: 'Resolved' })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md whitespace-nowrap cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Tatua</span>
                          </button>
                        </>
                      ) : null}

                      <button
                        type="button"
                        aria-label={`Futa tiketi ${tkt.subject}`}
                        onClick={() => deleteSupportTicket(tkt.id)}
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
