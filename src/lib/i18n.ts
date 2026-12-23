export type Locale = 'sw' | 'en';

export const LANGUAGE_STORAGE_KEY = 'bandolink_lang';

export function normalizeLocale(input?: string | null): Locale {
  if (!input) return 'sw';
  const cleaned = input.trim().toLowerCase();
  if (cleaned === 'en' || cleaned.startsWith('en-') || cleaned === 'english') {
    return 'en';
  }
  return 'sw';
}

export function resolveInitialLocale(search?: string, stored?: string | null): Locale {
  if (search) {
    try {
      const params = new URLSearchParams(search);
      const queryLang = params.get('lang');
      if (queryLang) {
        return normalizeLocale(queryLang);
      }
    } catch {
      // Ignore malformed query string
    }
  }
  if (stored) {
    return normalizeLocale(stored);
  }
  return 'sw';
}

export interface SetupStepCopy {
  step: string;
  title: string;
  description: string;
}

export interface FaqItemCopy {
  id: string;
  question: string;
  answer: string;
}

export interface NightShiftEventCopy {
  time: string;
  title: string;
  detail: string;
  category: string;
  amountTzs?: number;
}

export interface PublicCopy {
  navAriaLabel: string;
  mobileNavAriaLabel: string;
  nav: {
    features: string;
    plans: string;
    pricing: string;
    faq: string;
    portal: string;
    dashboard: string;
    howItWorks: string;
    ispTools: string;
    requestSetup: string;
    openPortal: string;
    openMenu: string;
    closeMenu: string;
  };
  hero: {
    kicker: string;
    headline: string;
    subheadline: string;
    primaryCta: string;
    secondaryCta: string;
    consoleLiveLabel: string;
    consoleGridTitle: string;
    gatewaysLabel: string;
    gatewaysSub: string;
    apsLabel: string;
    apsSub: string;
    hotspotPppoeLabel: string;
    hotspotPppoeSub: string;
    popularPackages: string;
    openAll: string;
    speedPrefix: string;
    specs: Array<{ label: string; value: string; note: string }>;
  };
  marquee: {
    heading: string;
  };
  parallax: {
    kicker: string;
    headline: string;
    paragraph1: string;
    paragraph2: string;
    cards: Array<{ title: string; subtitle: string; metric: string; tag: string }>;
  };
  nightShift: {
    kicker: string;
    headline: string;
    subheadline: string;
    takingsLabel: string;
    logHeader: string;
    logWindow: string;
    events: NightShiftEventCopy[];
    closingTime: string;
    closingText: string;
  };
  stepsSection: {
    kicker: string;
    headline: string;
    subheadline: string;
    items: SetupStepCopy[];
  };
  wifiPlansSection: {
    kicker: string;
    headline: string;
    subheadline: string;
    speedPrefix: string;
    devicesPrefix: string;
    unlimitedData: string;
    steadySpeed: string;
    simultaneousDevice: string;
    buyOnPortal: string;
  };
  saasPricing: {
    kicker: string;
    headline: string;
    subheadline: string;
    perMonth: string;
    standard: {
      name: string;
      audience: string;
      desc: string;
      price: string;
      setup: string;
      features: string[];
      ctaPrimary: string;
      ctaSecondary: string;
    };
    pro: {
      name: string;
      audience: string;
      desc: string;
      price: string;
      setup: string;
      features: string[];
      ctaPrimary: string;
      ctaSecondary: string;
    };
  };
  toolsSection: {
    kicker: string;
    headline: string;
    copy: string;
    copied: string;
    card1Title: string;
    card1Body: string;
    card1Footer: string;
    card1Cta: string;
    card2Header: string;
    card2Title: string;
    card2Body: string;
    card2Footer: string;
    card3Title: string;
    card3Body: string;
    card4Title: string;
    card4Body: string;
    card5Title: string;
    card5Body: string;
  };
  faqSection: {
    kicker: string;
    headline: string;
    subheadline: string;
    items: FaqItemCopy[];
  };
  closingCta: {
    prefix: string;
    kineticWord: string;
    subheadline: string;
    primaryCta: string;
    secondaryCta: string;
  };
  contactSection: {
    kicker: string;
    headline: string;
    subheadline: string;
    location: string;
    whatsappBtn: string;
    whatsappMsg: string;
    callBtn: string;
    form: {
      nameLabel: string;
      namePlaceholder: string;
      businessLabel: string;
      businessPlaceholder: string;
      contactLabel: string;
      contactPlaceholder: string;
      apCountLabel: string;
      apOptions: Array<{ value: string; label: string }>;
      validationError: string;
      submitError: string;
      successMessage: string;
      submitting: string;
      submitBtn: string;
    };
  };
  footer: {
    description: string;
    platformHeading: string;
    portalLink: string;
    adminLink: string;
    scriptsLink: string;
    navHeading: string;
    legalHeading: string;
    termsLink: string;
    privacyLink: string;
    rights: string;
    modalTermsTitle: string;
    modalPrivacyTitle: string;
    modalCloseAria: string;
    modalAcknowledge: string;
    termsParagraphs: string[];
    privacyParagraphs: string[];
  };
}

export const PUBLIC_COPY: Record<Locale, PublicCopy> = {
  sw: {
    navAriaLabel: 'Urambazaji Mkuu',
    mobileNavAriaLabel: 'Menyu ya Simu',
    nav: {
      features: 'Zana za ISP',
      plans: 'Vipengele',
      pricing: 'Ada ya Mfumo',
      faq: 'Maswali',
      portal: 'Ingia',
      dashboard: 'Ingia',
      howItWorks: 'Hatua za Kuunganisha',
      ispTools: 'MikroTik & Access Points',
      requestSetup: 'Wasiliana Nasi',
      openPortal: 'Jisajili',
      openMenu: 'Fungua menyu',
      closeMenu: 'Funga menyu',
    },
    hero: {
      kicker: 'Mfumo wa Hotspot Billing · MikroTik · Access Points · Malipo ya Simu',
      headline: 'Mfumo wa Hotspot Billing kwa MikroTik na Access Points.',
      subheadline:
        'Unganisha MikroTik au Access Point yako kwa Serial Number, simamia PPPoE, vocha na malipo ya M-Pesa, Mixx by Yas, Airtel Money na Halopesa sehemu moja.',
      primaryCta: 'Jisajili Sasa',
      secondaryCta: 'Ingia Kwenye Akaunti',
      consoleLiveLabel: 'Hali ya Mtandao',
      consoleGridTitle: 'Muhtasari wa Mfumo',
      gatewaysLabel: 'MikroTik & VPN',
      gatewaysSub: 'WireGuard · Serial ID',
      apsLabel: 'Access Points',
      apsSub: 'Ruijie · Omada · UniFi',
      hotspotPppoeLabel: 'Hotspot & PPPoE',
      hotspotPppoeSub: 'Burst · FUP · RADIUS',
      popularPackages: 'Utambuzi wa Vifaa',
      openAll: 'Jisajili →',
      speedPrefix: 'Kasi',
      specs: [
        {
          label: 'MikroTik & Gateways',
          value: 'RouterOS · OpenWrt · pfSense',
          note: 'Utambuzi kwa Serial Number na RADIUS 1812/1813',
        },
        {
          label: 'Malipo ya Simu (TZS)',
          value: 'M-Pesa · Mixx · Airtel · Halopesa',
          note: 'Malipo ya moja kwa moja kwenda kwa mtoa huduma',
        },
        {
          label: 'Access Points',
          value: 'UniFi · Omada · Ruijie · cAP',
          note: 'Captive Portal moja kwa moja au Bridge Mode',
        },
        {
          label: 'Vocha & Ripoti',
          value: 'Print A4 / Thermal · Live Stats',
          note: 'Mapato ya leo, watumiaji hewani na historia',
        },
      ],
    },
    marquee: {
      heading: 'Inafanya kazi na MikroTik na Access Points za kampuni kuu',
    },
    parallax: {
      kicker: 'Uwezo wa Mfumo',
      headline: 'Simamia mtandao wako na mapato sehemu moja.',
      paragraph1:
        'Unganisha router, fuatilia watumiaji waliopo hewani muda huo, toa vocha za kuchapisha na pokea malipo ya simu kiotomatiki.',
      paragraph2:
        'Kila mtumiaji anapata akaunti yake iliyohifadhiwa muda wote na Captive Portal yake ya kuuzia wateja.',
      cards: [
        {
          title: 'Malipo ya Simu (TZS)',
          subtitle: 'M-Pesa · Mixx by Yas · Airtel Money · Halopesa',
          metric: '0% Kamisheni',
          tag: 'Malipo ya Moja kwa Moja',
        },
        {
          title: 'MikroTik & WireGuard VPN',
          subtitle: 'Skripti ya .rsc bila kuhitaji Public IP',
          metric: 'RouterOS v6 / v7',
          tag: 'Serial Number ID',
        },
        {
          title: 'Access Points',
          subtitle: 'Ruijie Reyee · TP-Link Omada · Ubiquiti UniFi · cAP',
          metric: 'Bridge / Standalone',
          tag: 'External Captive Portal',
        },
        {
          title: 'PPPoE, Burst & FUP',
          subtitle: 'Udhibiti wa kasi na kusitisha akaunti zinazoisha muda',
          metric: 'Auto-Suspend',
          tag: 'Wateja wa Nyumbani & Ofisi',
        },
        {
          title: 'Mawakala & Tiketi',
          subtitle: 'Usimamizi wa mawakala na tiketi za matengenezo',
          metric: 'RBAC & POS',
          tag: 'Timu ya Ufundi',
        },
        {
          title: 'Captive Portal ya Mteja',
          subtitle: 'Mteja wa Wi-Fi ananunua bando au anaingiza vocha moja kwa moja',
          metric: 'Auto-Connect',
          tag: 'Kwenye Wi-Fi Pekee',
        },
      ],
    },
    nightShift: {
      kicker: 'Kiotomatiki Saa 24',
      headline: 'Uendeshaji wa mtandao bila kusimama.',
      subheadline: 'Malipo, vocha, PPPoE na ufuatiliaji wa router hufanyika muda wote.',
      takingsLabel: 'Muhtasari wa Malipo',
      logHeader: 'Shughuli za Mfumo',
      logWindow: 'Saa 24',
      events: [
        {
          time: '00:42',
          title: 'Muamala wa malipo ya simu umekamilika',
          detail: 'Uthibitisho wa M-Pesa na kuwasha mtandao kiotomatiki.',
          category: 'Hotspot Billing',
          amountTzs: 1500,
        },
        {
          time: '01:25',
          title: 'Akaunti ya PPPoE imewashwa',
          detail: 'Profaili ya kasi imetumwa kwenye MikroTik.',
          category: 'PPPoE',
        },
        {
          time: '02:15',
          title: 'Router na Access Points ziko hewani',
          detail: 'Mawasiliano kupitia WireGuard VPN yako thabiti.',
          category: 'Ufuatiliaji',
        },
        {
          time: '03:50',
          title: 'Kikomo cha FUP kimetekelezwa',
          detail: 'Kasi imerekebishwa kiotomatiki.',
          category: 'FUP',
        },
        {
          time: '05:18',
          title: 'Vocha zimethibitishwa',
          detail: 'Malipo ya simu yamerekodiwa.',
          category: 'Malipo',
          amountTzs: 21000,
        },
        {
          time: '06:30',
          title: 'Ripoti ya mapato imekamilika',
          detail: 'Kila muamala umehifadhiwa.',
          category: 'Ripoti',
          amountTzs: 16500,
        },
      ],
      closingTime: '07:30',
      closingText: 'Data zote zimehifadhiwa kwenye dashibodi yako.',
    },
    stepsSection: {
      kicker: 'Jinsi Inavyofanya Kazi',
      headline: 'Hatua nne za kuunganisha mfumo',
      subheadline: 'Jisajili, unganisha kifaa kwa Serial Number, na anza kusimamia wateja wako.',
      items: [
        {
          step: '01',
          title: 'Jisajili Kwenye Mfumo',
          description: 'Fungua akaunti kwa sekunde chache ili data zako, vifaa na mapato vihifadhiwe muda wote.',
        },
        {
          step: '02',
          title: 'Unganisha MikroTik au AP',
          description: 'Weka Serial Number ya MikroTik, UniFi, Omada, Ruijie au AP yoyote upate skripti ya setup.',
        },
        {
          step: '03',
          title: 'Sanidi Vifurushi & Vocha',
          description: 'Weka bei, kasi, muda wa bando na chapisha vocha za karatasi kwa wateja wako.',
        },
        {
          step: '04',
          title: 'Wateja Wanunua Kwenye Captive Portal',
          description: 'Wateja wakiunganisha Wi-Fi wananunua bando kwa simu au kuingiza vocha moja kwa moja.',
        },
      ],
    },
    wifiPlansSection: {
      kicker: 'Captive Portal',
      headline: 'Vifurushi vya Wi-Fi vinapatikana kwenye Captive Portal',
      subheadline: 'Wateja wa Wi-Fi wananunua vifurushi au kuingiza vocha kupitia Captive Portal.',
      speedPrefix: 'Kasi',
      devicesPrefix: 'Vifaa',
      unlimitedData: 'Bila kikomo cha GB',
      steadySpeed: 'Kasi thabiti',
      simultaneousDevice: 'Idadi ya vifaa:',
      buyOnPortal: 'Captive Portal',
    },
    saasPricing: {
      kicker: 'Ada ya Kutumia Mfumo',
      headline: 'Ada ya mwezi isiyobadilika — bila makato ya kamisheni',
      subheadline: 'Mapato yote ya wateja wako yanabaki kwako moja kwa moja (0% kamisheni).',
      perMonth: '/ mwezi',
      standard: {
        name: 'Standard',
        audience: 'Router 1 · Hotspot · Hosteli',
        desc: 'Kwa mmiliki wa Wi-Fi au mtumiaji wa mfumo wa bill mwenye eneo moja.',
        price: 'TZS 15,000',
        setup: 'Usanidi wa awali: TZS 35,000 (hiari)',
        features: [
          'Router 1 ya MikroTik / Gateway + Access Points zisizo na kikomo',
          'Captive Portal ya wateja, Malipo ya Simu & Printi ya Vocha',
          'WireGuard VPN (bila Public IP) & Utambuzi wa Serial Number',
          '0% makato kwenye mauzo yako ya kila siku',
        ],
        ctaPrimary: 'Jisajili — Standard',
        ctaSecondary: 'Omba Usanidi',
      },
      pro: {
        name: 'Pro (ISP)',
        audience: 'Routers Nyingi · PPPoE · Matawi',
        desc: 'Kwa mitandao yenye router nyingi, wateja wa PPPoE, FUP na matawi mengi.',
        price: 'TZS 30,000',
        setup: 'Usanidi wa awali: TZS 50,000 (hiari)',
        features: [
          'MikroTik Routers, Gateways & Matawi mengi kwenye akaunti moja',
          'Wateja wa PPPoE, Burst Speed & Fair Usage Policy (FUP)',
          'Mawakala (POS), Ruhusa za Timu & Tiketi za Matengenezo',
          'Ufuatiliaji wa Router Saa 24 & Captive Portal ya Biashara Yako',
        ],
        ctaPrimary: 'Jisajili — Pro',
        ctaSecondary: 'Wasiliana Nasi',
      },
    },
    toolsSection: {
      kicker: 'Zana za Kiufundi',
      headline: 'Inaendesha MikroTik na Access Points zako zote',
      copy: 'Nakili',
      copied: 'Imenakiliwa',
      card1Title: '01. MikroTik, WireGuard VPN & Serial Number',
      card1Body:
        'Unganisha MikroTik (v6/v7), OpenWrt au pfSense bila Public IP kwa skripti ya .rsc na utambuzi wa Serial Number.',
      card1Footer: 'MikroTik · WireGuard · OpenWrt · pfSense',
      card1Cta: 'Jisajili Upate Skripti →',
      card2Header: 'Access Points',
      card2Title: '02. Ruijie, TP-Link Omada, UniFi & AP Yoyote',
      card2Body:
        'Inasaidia Access Point yoyote kwa Standalone Captive Portal au Bridge Mode kwa Serial Number.',
      card2Footer: 'External Portal · Bridge Mode · Serial ID',
      card3Title: '03. PPPoE, Burst Speed & FUP',
      card3Body: 'Simamia wateja wa nyumbani na ofisini (PPPoE) kwa kasi thabiti na kusitisha akaunti zinazoisha muda.',
      card4Title: '04. Vocha, Mawakala (POS) & Tiketi',
      card4Body: 'Tengeneza na chapisha vocha za A4/thermal, simamia mawakala na fuatilia tiketi za vifaa.',
      card5Title: '05. Captive Portal ya Mteja & Ufuatiliaji',
      card5Body: 'Mteja wa Wi-Fi analipa kwa simu au anaingiza vocha kwenye Captive Portal na kuunganishwa moja kwa moja.',
    },
    faqSection: {
      kicker: 'Maswali Yanayoulizwa',
      headline: 'Majibu mafupi ya kiufundi',
      subheadline: 'Maelezo muhimu kuhusu MikroTik, Access Points, Serial Number na malipo ya simu.',
      items: [
        {
          id: 'faq-mikrotik',
          question: 'Je, mfumo unafanya kazi na MikroTik yoyote au vifaa kama OpenWrt na pfSense?',
          answer:
            'Ndiyo. Inafanya kazi na MikroTik (RouterOS v6 na v7), OpenWrt, pfSense na kifaa chochote kinachotumia RADIUS na Captive Portal.',
        },
        {
          id: 'faq-aps',
          question: 'Naweza kutumia Access Point bila MikroTik?',
          answer:
            'Ndiyo. Access Point yenye External Captive Portal (UniFi, Omada, Ruijie, Grandstream, Cambium, MikroTik cAP) huunganishwa moja kwa moja.',
        },
        {
          id: 'faq-serial',
          question: 'Mfumo unatambuaje MikroTik au Access Point yangu?',
          answer:
            'Kila kifaa kinatambuliwa kupitia Serial Number yake. Baada ya kuingia au kujisajili, weka Serial Number upate setup yako.',
        },
        {
          id: 'faq-payments',
          question: 'Wateja wa Wi-Fi wananunuaje vifurushi?',
          answer:
            'Wateja wananunua vifurushi moja kwa moja kupitia Captive Portal ya Wi-Fi wanapounganishwa (kwa malipo ya simu au kwa kuingiza vocha).',
        },
        {
          id: 'faq-vouchers',
          question: 'Je, naweza kuchapisha vocha za kuuza mkononi?',
          answer:
            'Ndiyo. Kwenye dashibodi unaweza kutengeneza vocha na kuzichapisha moja kwa moja kwenye karatasi ya A4 au thermal printer.',
        },
        {
          id: 'faq-branches',
          question: 'Naweza kusimamia maeneo mengi kwenye akaunti moja?',
          answer:
            'Ndiyo. Unaweza kusajili router na Access Points za maeneo tofauti ndani ya akaunti moja na kufuatilia mapato yote sehemu moja.',
        },
      ],
    },
    closingCta: {
      prefix: 'Usimamizi wa mtandao umefanywa',
      kineticWord: 'rahisi',
      subheadline: 'Fungua akaunti au ingia sasa kuunganisha MikroTik na Access Points zako.',
      primaryCta: 'Jisajili Sasa',
      secondaryCta: 'Ingia',
    },
    contactSection: {
      kicker: 'Msaada wa Usanidi',
      headline: 'Unahitaji msaada kuunganisha kifaa chako?',
      subheadline: 'Tuachie taarifa zako hapa au jisajili moja kwa moja kupata setup ya MikroTik na Access Point.',
      location: 'Dar es Salaam, Tanzania (Usaidizi Mikoa Yote)',
      whatsappBtn: 'WhatsApp',
      whatsappMsg: 'Habari BandoLink.net, nahitaji msaada wa kusanidi mfumo wa Wi-Fi Hotspot / PPPoE.',
      callBtn: 'Piga Simu',
      form: {
        nameLabel: 'Jina Lako Kamili',
        namePlaceholder: 'Mfano: Asha Juma',
        businessLabel: 'Jina la Biashara / Eneo',
        businessPlaceholder: 'Mfano: Kilimanjaro Hostel',
        contactLabel: 'Namba ya Simu au Barua Pepe',
        contactPlaceholder: 'Mfano: 0754 123 456',
        apCountLabel: 'Idadi ya Access Points',
        apOptions: [
          { value: '1-5 APs', label: '1 – 5 Access Points' },
          { value: '6-15 APs', label: '6 – 15 Access Points' },
          { value: '16-50 APs', label: '16 – 50 Access Points' },
          { value: '50+ APs', label: 'Zaidi ya 50 Access Points' },
        ],
        validationError: 'Jaza jina, jina la biashara, na namba ya simu au barua pepe sahihi.',
        submitError: 'Imeshindwa kutuma ombi kwa sasa. Jaribu tena.',
        successMessage: 'Ombi lako limepokelewa. Tutawasiliana nawe hivi karibuni.',
        submitting: 'Inatuma...',
        submitBtn: 'Tuma Ombi',
      },
    },
    footer: {
      description: 'Mfumo wa Wi-Fi Hotspot Billing, malipo ya simu, MikroTik RouterOS na Access Points.',
      platformHeading: 'Akaunti & Mfumo',
      portalLink: 'Ingia',
      adminLink: 'Jisajili',
      scriptsLink: 'MikroTik & Access Points',
      navHeading: 'Kurasa',
      legalHeading: 'Mawasiliano',
      termsLink: 'Masharti ya Matumizi',
      privacyLink: 'Sera ya Faragha',
      rights: 'Haki zote zimehifadhiwa.',
      modalTermsTitle: 'Masharti ya Matumizi — BandoLink.net',
      modalPrivacyTitle: 'Sera ya Faragha — BandoLink.net',
      modalCloseAria: 'Funga',
      modalAcknowledge: 'Nimeelewa',
      termsParagraphs: [
        'BandoLink.net inatoa mfumo wa kusimamia malipo ya Wi-Fi Hotspot, vocha, na muunganisho wa MikroTik RouterOS na Access Points.',
        'Mmiliki wa mtandao anawajibika kwa leseni za intaneti na usalama wa nywila za vifaa vyake.',
        'Kwa msaada wasiliana kupitia msaada@bandolink.net.',
      ],
      privacyParagraphs: [
        'Mfumo hukusanya taarifa za msingi zinazohitajika kuthibitisha malipo na vipindi vya mtumiaji.',
        'Taarifa za siri huhifadhiwa upande wa seva kwa usalama.',
      ],
    },
  },
  en: {
    navAriaLabel: 'Main Navigation',
    mobileNavAriaLabel: 'Mobile Menu',
    nav: {
      features: 'ISP Tools',
      plans: 'Features',
      pricing: 'System Pricing',
      faq: 'FAQ',
      portal: 'Login',
      dashboard: 'Login',
      howItWorks: 'How It Works',
      ispTools: 'MikroTik & Access Points',
      requestSetup: 'Contact Us',
      openPortal: 'Register',
      openMenu: 'Open menu',
      closeMenu: 'Close menu',
    },
    hero: {
      kicker: 'Hotspot Billing System · MikroTik · Access Points · Mobile Money',
      headline: 'Hotspot Billing System for MikroTik and Access Points.',
      subheadline:
        'Connect your MikroTik or Access Point by Serial Number, manage PPPoE, vouchers, and M-Pesa, Mixx by Yas, Airtel Money & Halopesa payments in one place.',
      primaryCta: 'Register Now',
      secondaryCta: 'Sign In',
      consoleLiveLabel: 'Network Status',
      consoleGridTitle: 'System Overview',
      gatewaysLabel: 'MikroTik & VPN',
      gatewaysSub: 'WireGuard · Serial ID',
      apsLabel: 'Access Points',
      apsSub: 'Ruijie · Omada · UniFi',
      hotspotPppoeLabel: 'Hotspot & PPPoE',
      hotspotPppoeSub: 'Burst · FUP · RADIUS',
      popularPackages: 'Device Recognition',
      openAll: 'Register →',
      speedPrefix: 'Speed',
      specs: [
        {
          label: 'MikroTik & Gateways',
          value: 'RouterOS · OpenWrt · pfSense',
          note: 'Serial Number detection & RADIUS 1812/1813',
        },
        {
          label: 'Mobile Money (TZS)',
          value: 'M-Pesa · Mixx · Airtel · Halopesa',
          note: 'Direct payments settled to the network operator',
        },
        {
          label: 'Access Points',
          value: 'UniFi · Omada · Ruijie · cAP',
          note: 'Standalone Captive Portal or Bridge Mode',
        },
        {
          label: 'Vouchers & Reports',
          value: 'Print A4 / Thermal · Live Stats',
          note: 'Daily earnings, live sessions & history',
        },
      ],
    },
    marquee: {
      heading: 'Works with the MikroTik routers & Access Points you already run',
    },
    parallax: {
      kicker: 'Platform Capabilities',
      headline: 'Manage your network and revenue in one place.',
      paragraph1:
        'Connect hardware by Serial Number, view connected users in real time, print vouchers, and collect mobile payments automatically.',
      paragraph2:
        'Every operator receives a persistent account and dedicated Wi-Fi Captive Portal for their customers.',
      cards: [
        {
          title: 'Mobile Money (TZS)',
          subtitle: 'M-Pesa · Mixx by Yas · Airtel Money · Halopesa',
          metric: '0% Commission',
          tag: 'Direct Settlement',
        },
        {
          title: 'MikroTik & WireGuard VPN',
          subtitle: 'One-paste .rsc script without a Public IP',
          metric: 'RouterOS v6 / v7',
          tag: 'Serial Number ID',
        },
        {
          title: 'Access Points',
          subtitle: 'Ruijie Reyee · TP-Link Omada · Ubiquiti UniFi · cAP',
          metric: 'Bridge / Standalone',
          tag: 'External Captive Portal',
        },
        {
          title: 'PPPoE, Burst & FUP',
          subtitle: 'Bandwidth profiles and automatic expiry cutoffs',
          metric: 'Auto-Suspend',
          tag: 'Home & Office',
        },
        {
          title: 'Agents (POS) & Tickets',
          subtitle: 'Agent wallet balances and hardware support tickets',
          metric: 'RBAC & POS',
          tag: 'Team Operations',
        },
        {
          title: 'Customer Captive Portal',
          subtitle: 'Wi-Fi users buy bundles or redeem vouchers directly on Wi-Fi',
          metric: 'Auto-Connect',
          tag: 'Captive Portal Only',
        },
      ],
    },
    nightShift: {
      kicker: '24/7 Automation',
      headline: 'Always-on network billing.',
      subheadline: 'Payments, vouchers, PPPoE, and router health run continuously.',
      takingsLabel: 'Payment Summary',
      logHeader: 'System Activity',
      logWindow: '24 Hours',
      events: [
        {
          time: '00:42',
          title: 'Mobile money payment cleared',
          detail: 'M-Pesa payment verified and Wi-Fi activated.',
          category: 'Hotspot Billing',
          amountTzs: 1500,
        },
        {
          time: '01:25',
          title: 'PPPoE subscriber active',
          detail: 'Speed profile pushed to MikroTik.',
          category: 'PPPoE',
        },
        {
          time: '02:15',
          title: 'Routers & Access Points online',
          detail: 'WireGuard VPN heartbeat verified.',
          category: 'Monitoring',
        },
        {
          time: '03:50',
          title: 'FUP cap enforced',
          detail: 'Bandwidth stepped down automatically.',
          category: 'FUP',
        },
        {
          time: '05:18',
          title: 'Vouchers processed',
          detail: 'Mobile money collections recorded.',
          category: 'Payments',
          amountTzs: 21000,
        },
        {
          time: '06:30',
          title: 'Daily report updated',
          detail: 'All transactions logged.',
          category: 'Reports',
          amountTzs: 16500,
        },
      ],
      closingTime: '07:30',
      closingText: 'All records synced to your dashboard.',
    },
    stepsSection: {
      kicker: 'How It Works',
      headline: 'Four steps to get connected',
      subheadline: 'Register an account, link hardware by Serial Number, and start serving Wi-Fi users.',
      items: [
        {
          step: '01',
          title: 'Create Your Account',
          description: 'Register once so your routers, vouchers, and revenue records stay saved anytime.',
        },
        {
          step: '02',
          title: 'Link MikroTik or AP',
          description: 'Enter your MikroTik, UniFi, Omada, or Ruijie Serial Number to generate your setup.',
        },
        {
          step: '03',
          title: 'Configure Plans & Vouchers',
          description: 'Manage packages and print paper vouchers for walk-in customers.',
        },
        {
          step: '04',
          title: 'Customers Buy on Captive Portal',
          description: 'Wi-Fi users pay via mobile money or enter vouchers directly inside the Captive Portal.',
        },
      ],
    },
    wifiPlansSection: {
      kicker: 'Captive Portal',
      headline: 'Wi-Fi bundles are purchased inside the Captive Portal',
      subheadline: 'Customers connect to Wi-Fi and pay or enter vouchers inside the Captive Portal.',
      speedPrefix: 'Speed',
      devicesPrefix: 'Devices',
      unlimitedData: 'Unlimited Data',
      steadySpeed: 'Steady speed',
      simultaneousDevice: 'Devices allowed:',
      buyOnPortal: 'Captive Portal',
    },
    saasPricing: {
      kicker: 'System Subscription',
      headline: 'Predictable monthly flat fee — zero commission cuts',
      subheadline: '100% of your mobile money collections go directly to you with 0% transaction fees.',
      perMonth: '/ month',
      standard: {
        name: 'Standard',
        audience: '1 Router · Hotspot · Hostels',
        desc: 'For a single-site Wi-Fi owner or billing-only MikroTik/AP setup.',
        price: 'TZS 15,000',
        setup: 'Optional setup fee: TZS 35,000',
        features: [
          '1 MikroTik / Gateway Router + Unlimited Access Points',
          'Customer Captive Portal, Mobile Money & Printable Vouchers',
          'WireGuard Cloud VPN (no Public IP) & Serial Number ID',
          '0% commission on your daily sales',
        ],
        ctaPrimary: 'Register — Standard',
        ctaSecondary: 'Request Setup',
      },
      pro: {
        name: 'Pro (ISP)',
        audience: 'Multi-Router · PPPoE · Sites',
        desc: 'For multi-branch operators needing multiple routers, PPPoE, FUP, and team controls.',
        price: 'TZS 30,000',
        setup: 'Optional setup fee: TZS 50,000',
        features: [
          'Multiple MikroTik Routers, Gateways & Sites in one account',
          'PPPoE Subscribers, Burst Speed & Fair Usage Policy (FUP)',
          'Agent POS Wallets, Staff RBAC & Serial-Linked Tickets',
          '24/7 Live Router Monitoring & Custom Captive Portal',
        ],
        ctaPrimary: 'Register — Pro',
        ctaSecondary: 'Contact Us',
      },
    },
    toolsSection: {
      kicker: 'Technical Tools',
      headline: 'Built for your MikroTik routers and Access Points',
      copy: 'Copy',
      copied: 'Copied',
      card1Title: '01. MikroTik, WireGuard VPN & Serial Number',
      card1Body:
        'Connect any MikroTik (v6/v7), OpenWrt, or pfSense router without a Public IP using .rsc setup scripts and Serial ID.',
      card1Footer: 'MikroTik · WireGuard · OpenWrt · pfSense',
      card1Cta: 'Register to Get Script →',
      card2Header: 'Access Points',
      card2Title: '02. Ruijie, TP-Link Omada, UniFi & Any AP',
      card2Body:
        'Supports any Access Point in Standalone Captive Portal or Bridge Mode using its Serial Number.',
      card2Footer: 'External Portal · Bridge Mode · Serial ID',
      card3Title: '03. PPPoE, Burst Speed & FUP',
      card3Body: 'Manage home and office PPPoE subscribers with Burst queues and automatic expiry.',
      card4Title: '04. Vouchers, Agents (POS) & Tickets',
      card4Body: 'Generate and print A4/thermal vouchers, manage sales agents, and track support tickets.',
      card5Title: '05. Customer Captive Portal & Monitoring',
      card5Body: 'Wi-Fi users pay via mobile money or enter vouchers inside the Captive Portal and get online immediately.',
    },
    faqSection: {
      kicker: 'Frequently Asked Questions',
      headline: 'Technical answers',
      subheadline: 'Key details on MikroTik, Access Points, Serial Numbers, and mobile payments.',
      items: [
        {
          id: 'faq-mikrotik',
          question: 'Does it work with any MikroTik router, OpenWrt, or pfSense?',
          answer:
            'Yes. It supports MikroTik RouterOS v6 and v7, OpenWrt, pfSense, and any gateway using RADIUS and Captive Portal.',
        },
        {
          id: 'faq-aps',
          question: 'Can I use an Access Point without MikroTik?',
          answer:
            'Yes. Any Access Point with External Captive Portal support (UniFi, Omada, Ruijie, Grandstream, Cambium, MikroTik cAP) connects directly.',
        },
        {
          id: 'faq-serial',
          question: 'How does the system identify my MikroTik or Access Point?',
          answer:
            'Every device is identified by its Serial Number. Sign in or register to enter your Serial Number and generate your setup.',
        },
        {
          id: 'faq-payments',
          question: 'Where do Wi-Fi customers buy bundles?',
          answer:
            'Customers buy bundles or enter vouchers directly inside the Wi-Fi Captive Portal when they connect to your hotspot.',
        },
        {
          id: 'faq-vouchers',
          question: 'Can I print paper vouchers for cash buyers?',
          answer:
            'Yes. From your dashboard you can generate voucher batches and print them on A4 or thermal printers.',
        },
        {
          id: 'faq-branches',
          question: 'Can I manage multiple Wi-Fi locations in one account?',
          answer:
            'Yes. You can link routers and Access Points across multiple sites under one account and view all revenue together.',
        },
      ],
    },
    closingCta: {
      prefix: 'Network management made',
      kineticWord: 'simple',
      subheadline: 'Sign in or create an account to connect your MikroTik routers and Access Points.',
      primaryCta: 'Register Now',
      secondaryCta: 'Sign In',
    },
    contactSection: {
      kicker: 'Setup Assistance',
      headline: 'Need help connecting your hardware?',
      subheadline: 'Send your details or register directly to generate your MikroTik and Access Point setup.',
      location: 'Dar es Salaam, Tanzania (Nationwide Support)',
      whatsappBtn: 'WhatsApp',
      whatsappMsg: 'Hello BandoLink.net, I need assistance setting up my Wi-Fi Hotspot / PPPoE network.',
      callBtn: 'Call Directly',
      form: {
        nameLabel: 'Full Name',
        namePlaceholder: 'e.g. Asha Juma',
        businessLabel: 'Business / Site Name',
        businessPlaceholder: 'e.g. Kilimanjaro Hostel',
        contactLabel: 'Phone Number or Email',
        contactPlaceholder: 'e.g. +255 754 123 456',
        apCountLabel: 'Number of Access Points',
        apOptions: [
          { value: '1-5 APs', label: '1 – 5 Access Points' },
          { value: '6-15 APs', label: '6 – 15 Access Points' },
          { value: '16-50 APs', label: '16 – 50 Access Points' },
          { value: '50+ APs', label: '50+ Access Points' },
        ],
        validationError: 'Please provide your name, business name, and a valid phone number or email.',
        submitError: 'Unable to submit your request right now. Please try again.',
        successMessage: 'Request received. Our team will contact you shortly.',
        submitting: 'Submitting...',
        submitBtn: 'Send Request',
      },
    },
    footer: {
      description: 'Wi-Fi Hotspot Billing, mobile money checkout, MikroTik RouterOS, and Access Point management.',
      platformHeading: 'Account & System',
      portalLink: 'Sign In',
      adminLink: 'Register',
      scriptsLink: 'MikroTik & Access Points',
      navHeading: 'Links',
      legalHeading: 'Contact',
      termsLink: 'Terms of Service',
      privacyLink: 'Privacy Policy',
      rights: 'All rights reserved.',
      modalTermsTitle: 'Terms of Service — BandoLink.net',
      modalPrivacyTitle: 'Privacy Policy — BandoLink.net',
      modalCloseAria: 'Close',
      modalAcknowledge: 'Got it',
      termsParagraphs: [
        'BandoLink.net provides cloud Wi-Fi Hotspot billing, voucher management, and MikroTik/Access Point setup tools.',
        'Network operators are responsible for upstream ISP licensing and securing device credentials.',
        'For assistance, contact msaada@bandolink.net.',
      ],
      privacyParagraphs: [
        'BandoLink.net collects only basic records needed to verify bundle payments and active user sessions.',
        'Sensitive gateway and RADIUS credentials remain server-side.',
      ],
    },
  },
};

export interface PortalCopy {
  supportPrefix: string;
  adminDashboardBtn: string;
  connectedTitle: string;
  remainingTime: string;
  timeExpired: string;
  voucherCodeLabel: string;
  speedLabel: string;
  clientIpLabel: string;
  macLabel: string;
  gatewayLabel: string;
  apLabel: string;
  serialLabel: string;
  loginUrlLabel: string;
  disconnectBtn: string;
  backHomeBtn: string;
  portalKicker: string;
  connectTitlePrefix: string;
  deviceRecognized: string;
  speedPrefix: string;
  devicePrefix: string;
  needHelpTitle: string;
  needHelpDescPrefix: string;
  sandboxMode: string;
  liveMode: string;
  methodAriaLabel: string;
  tabMobileMoney: string;
  tabVoucher: string;
  orderNumber: string;
  packageLabel: string;
  amountLabel: string;
  phoneProviderPrefix: string;
  paymentStatus: string;
  paidStatus: string;
  pendingUssdStatus: string;
  yourVoucherLabel: string;
  connecting: string;
  connectNowBtn: string;
  confirming: string;
  confirmSandboxBtn: string;
  cancelOrSwitchBtn: string;
  selectedPackage: string;
  phoneInputLabel: string;
  networkSelectLabel: string;
  sendingUssd: string;
  payNowPrefix: string;
  payNowSuffix: string;
  voucherInputLabel: string;
  voucherPlaceholder: string;
  sampleVouchersPrefix: string;
  sampleVouchersOr: string;
  connectWifiBtn: string;
  autoConnectHint: string;
  autoConnectingTitle: string;
  autoConnectingSubtitle: string;
  autoConnectedBadge: string;
  routerHandoffSent: string;
  routerHandoffFallbackBtn: string;
  confirmNowFastBtn: string;
  errors: {
    noPlan: string;
    invalidPhone: string;
    orderFailed: string;
    networkError: string;
    confirmFailed: string;
    confirmException: string;
    voucherRejected: string;
    paidSuccessMsg: string;
  };
}

export const PORTAL_COPY: Record<Locale, PortalCopy> = {
  sw: {
    supportPrefix: 'Msaada:',
    adminDashboardBtn: 'Dashibodi ya Admin',
    connectedTitle: 'Umeunganishwa na Intaneti',
    remainingTime: 'Muda Uliobaki',
    timeExpired: 'Muda umeisha',
    voucherCodeLabel: 'Namba ya Voucher',
    speedLabel: 'Kasi ya Kifurushi',
    clientIpLabel: 'IP ya Kifaa',
    macLabel: 'MAC Address',
    gatewayLabel: 'Gateway / Router',
    apLabel: 'Access Point',
    serialLabel: 'Serial Number ya Kifaa (NAS-ID)',
    loginUrlLabel: 'Anwani ya Captive Login ya Kifaa:',
    disconnectBtn: 'Toka (Disconnect)',
    backHomeBtn: 'Rudi Tovuti Kuu',
    portalKicker: 'Captive Portal',
    connectTitlePrefix: 'Ungana na Wi-Fi ya',
    deviceRecognized: 'Kifaa Kimetambuliwa:',
    speedPrefix: 'Kasi',
    devicePrefix: 'Kifaa',
    needHelpTitle: 'Unahitaji Msaada wa Muunganisho?',
    needHelpDescPrefix: 'Piga au tuma WhatsApp kwenda',
    sandboxMode: 'Hali ya Majaribio (Sandbox)',
    liveMode: 'Selcom Live',
    methodAriaLabel: 'Njia ya Kuunganisha',
    tabMobileMoney: 'Lipa kwa Simu',
    tabVoucher: 'Ingiza Voucher',
    orderNumber: 'Namba ya Oda',
    packageLabel: 'Kifurushi',
    amountLabel: 'Kiasi',
    phoneProviderPrefix: 'Simu',
    paymentStatus: 'Hali ya Malipo',
    paidStatus: 'Imelipwa',
    pendingUssdStatus: 'Inasubiri Uthibitisho (USSD)',
    yourVoucherLabel: 'Namba Yako ya Voucher',
    connecting: 'Inaunganisha...',
    connectNowBtn: 'Unganisha Intaneti Sasa',
    confirming: 'Inathibitisha...',
    confirmSandboxBtn: 'Thibitisha Malipo (USSD Callback)',
    cancelOrSwitchBtn: 'Ghairi au Chagua Kifurushi Kingine',
    selectedPackage: 'Kifurushi Ulichochagua',
    phoneInputLabel: 'Namba ya Simu ya Malipo',
    networkSelectLabel: 'Mtandao wa Malipo',
    sendingUssd: 'Inatuma USSD Push...',
    payNowPrefix: 'Lipa',
    payNowSuffix: '& Unganisha Wi-Fi',
    voucherInputLabel: 'Namba ya Voucher',
    voucherPlaceholder: 'Mfano: BL-24H-8821',
    sampleVouchersPrefix: 'Voucher za mfano zilizo hai:',
    sampleVouchersOr: 'au',
    connectWifiBtn: 'Unganisha Wi-Fi',
    autoConnectHint: 'Ukilipa tu, Wi-Fi yako inaunganishwa kiotomatiki bila kuingiza voucher.',
    autoConnectingTitle: 'Inathibitisha malipo & kuunganisha Wi-Fi kiotomatiki...',
    autoConnectingSubtitle: 'Subiri sekunde chache — intaneti yako itawaka yenyewe mara tu malipo yanapokamilika.',
    autoConnectedBadge: 'Imeunganishwa Kiotomatiki baada ya Malipo',
    routerHandoffSent: 'Uthibitisho umetumwa kiotomatiki kwenye Captive Portal ya kifaa:',
    routerHandoffFallbackBtn: 'Tuma Login kwa Router Tena',
    confirmNowFastBtn: 'Thibitisha & Unganisha Sasa',
    errors: {
      noPlan: 'Hakuna kifurushi kilichochaguliwa.',
      invalidPhone: 'Weka namba sahihi ya simu ya Tanzania (mfano: 0754123456).',
      orderFailed: 'Imeshindwa kuanzisha malipo.',
      networkError: 'Hitilafu ya mtandao wakati wa kutuma ombi la malipo.',
      confirmFailed: 'Haikuweza kuthibitisha malipo.',
      confirmException: 'Imeshindwa kuthibitisha malipo ya majaribio.',
      voucherRejected: 'Voucher imekataliwa.',
      paidSuccessMsg: 'Malipo yamethibitishwa! Wi-Fi yako imeunganishwa kiotomatiki.',
    },
  },
  en: {
    supportPrefix: 'Support:',
    adminDashboardBtn: 'Admin Dashboard',
    connectedTitle: 'Connected to the Internet',
    remainingTime: 'Time Remaining',
    timeExpired: 'Session expired',
    voucherCodeLabel: 'Voucher Code',
    speedLabel: 'Package Speed',
    clientIpLabel: 'Device IP',
    macLabel: 'MAC Address',
    gatewayLabel: 'Gateway / Router',
    apLabel: 'Access Point',
    serialLabel: 'Device Serial Number (NAS-ID)',
    loginUrlLabel: 'Device Captive Login URL:',
    disconnectBtn: 'Disconnect',
    backHomeBtn: 'Back to Website',
    portalKicker: 'Captive Portal',
    connectTitlePrefix: 'Connect to Wi-Fi by',
    deviceRecognized: 'Hardware Recognized:',
    speedPrefix: 'Speed',
    devicePrefix: 'Device',
    needHelpTitle: 'Need Connection Assistance?',
    needHelpDescPrefix: 'Call or WhatsApp support at',
    sandboxMode: 'Sandbox Mode',
    liveMode: 'Selcom Live',
    methodAriaLabel: 'Connection Method',
    tabMobileMoney: 'Mobile Money',
    tabVoucher: 'Enter Voucher',
    orderNumber: 'Order ID',
    packageLabel: 'Package',
    amountLabel: 'Amount',
    phoneProviderPrefix: 'Phone',
    paymentStatus: 'Payment Status',
    paidStatus: 'Paid',
    pendingUssdStatus: 'Awaiting USSD Confirmation',
    yourVoucherLabel: 'Your Voucher Code',
    connecting: 'Connecting...',
    connectNowBtn: 'Connect Internet Now',
    confirming: 'Confirming...',
    confirmSandboxBtn: 'Confirm Payment (USSD Callback)',
    cancelOrSwitchBtn: 'Cancel or Choose Another Package',
    selectedPackage: 'Selected Package',
    phoneInputLabel: 'Mobile Money Phone Number',
    networkSelectLabel: 'Payment Network',
    sendingUssd: 'Sending USSD Push...',
    payNowPrefix: 'Pay',
    payNowSuffix: '& Auto-Connect Wi-Fi',
    voucherInputLabel: 'Voucher Code',
    voucherPlaceholder: 'e.g. BL-24H-8821',
    sampleVouchersPrefix: 'Active sample vouchers:',
    sampleVouchersOr: 'or',
    connectWifiBtn: 'Connect Wi-Fi',
    autoConnectHint: 'As soon as you pay, your Wi-Fi connects automatically — no voucher entry needed.',
    autoConnectingTitle: 'Verifying payment & connecting Wi-Fi automatically...',
    autoConnectingSubtitle: 'Hold on for a moment — internet access activates automatically the instant payment clears.',
    autoConnectedBadge: 'Auto-Connected Immediately After Payment',
    routerHandoffSent: 'Auto-login credentials sent automatically to gateway Captive Portal:',
    routerHandoffFallbackBtn: 'Re-send Router Auto-Login',
    confirmNowFastBtn: 'Confirm & Connect Immediately',
    errors: {
      noPlan: 'No package selected.',
      invalidPhone: 'Enter a valid Tanzanian phone number (e.g. 0754123456).',
      orderFailed: 'Could not initiate payment.',
      networkError: 'Network error while sending payment request.',
      confirmFailed: 'Could not confirm payment.',
      confirmException: 'Failed to confirm test payment.',
      voucherRejected: 'Voucher rejected.',
      paidSuccessMsg: 'Payment confirmed! Your Wi-Fi is now connected automatically.',
    },
  },
};

export interface AdminShellCopy {
  dashboardBreadcrumb: string;
  navAriaLabel: string;
  mobileNavAriaLabel: string;
  openMenuAria: string;
  closeMenuAria: string;
  openPortalBtn: string;
  backWebsiteBtn: string;
  portalShort: string;
  websiteShort: string;
  syncingCloud: string;
  cloudSynced: string;
  connected: string;
  signOut: string;
  signInGoogle: string;
  authError: string;
  previewNotice: string;
  navLabels: {
    overview: string;
    plans: string;
    vouchers: string;
    pppoe: string;
    mikrotik: string;
    'access-points': string;
    payments: string;
    'team-tickets': string;
    resellers: string;
    subscription: string;
    settings: string;
  };
}

export const ADMIN_SHELL_COPY: Record<Locale, AdminShellCopy> = {
  sw: {
    dashboardBreadcrumb: 'Dashibodi',
    navAriaLabel: 'Menyu ya Dashibodi',
    mobileNavAriaLabel: 'Menyu ya Simu',
    openMenuAria: 'Fungua menyu ya dashibodi',
    closeMenuAria: 'Funga menyu',
    openPortalBtn: 'Fungua Captive Portal',
    backWebsiteBtn: 'Rudi Tovuti Kuu',
    portalShort: 'Captive Portal',
    websiteShort: 'Tovuti Kuu',
    syncingCloud: 'Inasawazisha wingu...',
    cloudSynced: 'Cloud Sync Hai',
    connected: 'Imeunganishwa',
    signOut: 'Toka',
    signInGoogle: 'Ingia na Google (Cloud Sync)',
    authError: 'Imeshindwa kufungua dirisha la kuingia na Google.',
    previewNotice:
      'Unatumia nafasi ya majaribio yenye data ya mfano. Ingia na Google kuhifadhi vifurushi, voucher, MikroTik na Access Points zako kwenye wingu (Firebase).',
    navLabels: {
      overview: 'Muhtasari',
      resellers: 'Wamiliki & Wi-Fi',
      plans: 'Vifurushi & FUP',
      vouchers: 'Voucher',
      pppoe: 'PPPoE & Wateja',
      mikrotik: 'MikroTik & VPN',
      'access-points': 'Access Points',
      payments: 'Malipo & Ripoti',
      'team-tickets': 'Mawakala & Tiketi',
      subscription: 'Ada ya Mwezi',
      settings: 'Mipangilio',
    },
  },
  en: {
    dashboardBreadcrumb: 'Dashboard',
    navAriaLabel: 'Dashboard Menu',
    mobileNavAriaLabel: 'Mobile Menu',
    openMenuAria: 'Open dashboard menu',
    closeMenuAria: 'Close menu',
    openPortalBtn: 'Open Captive Portal',
    backWebsiteBtn: 'Back to Website',
    portalShort: 'Captive Portal',
    websiteShort: 'Main Website',
    syncingCloud: 'Syncing cloud...',
    cloudSynced: 'Cloud Sync Active',
    connected: 'Connected',
    signOut: 'Sign Out',
    signInGoogle: 'Sign in with Google (Cloud Sync)',
    authError: 'Failed to open Google sign-in window.',
    previewNotice:
      'Viewing preview data. Sign in with Google to sync plans, vouchers, MikroTik routers, and Access Points.',
    navLabels: {
      overview: 'Overview',
      resellers: 'Operators & Wi-Fi',
      plans: 'Plans & FUP',
      vouchers: 'Vouchers',
      pppoe: 'PPPoE & Clients',
      mikrotik: 'MikroTik & VPN',
      'access-points': 'Access Points',
      payments: 'Payments & Reports',
      'team-tickets': 'Agents & Tickets',
      subscription: 'Monthly Fee',
      settings: 'Settings',
    },
  },
};
