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
      plans: 'Nunua Bando',
      pricing: 'Bei ya Mfumo',
      faq: 'Maswali',
      portal: 'Nunua Bando',
      dashboard: 'Dashibodi',
      howItWorks: 'Jinsi Inavyofanya Kazi',
      ispTools: 'Zana za ISP & MikroTik',
      requestSetup: 'Omba Usanidi',
      openPortal: 'Nunua Bando la Wi-Fi',
      openMenu: 'Fungua menyu',
      closeMenu: 'Funga menyu',
    },
    hero: {
      kicker: 'bandolink.net · MikroTik RouterOS · Access Points · Malipo ya Simu',
      headline: 'Mfumo wa Hotspot Billing na Usimamizi wa ISP kwa MikroTik na Access Points.',
      subheadline:
        'Uza Wi-Fi kwa M-Pesa, Mixx by Yas, Airtel Money na Halopesa, simamia PPPoE, WireGuard VPN na Access Points zako zote kwa Serial Number sehemu moja.',
      primaryCta: 'Fungua Dashibodi',
      secondaryCta: 'Nunua Bando la Wi-Fi',
      consoleLiveLabel: 'Dashibodi Hai ya Mtandao',
      consoleGridTitle: 'Muundo wa Mtandao Unaofanya Kazi',
      gatewaysLabel: 'MikroTik & VPN',
      gatewaysSub: 'WireGuard · Serial ID',
      apsLabel: 'Access Points',
      apsSub: 'Ruijie · Omada · UniFi',
      hotspotPppoeLabel: 'Hotspot & PPPoE',
      hotspotPppoeSub: 'Burst · FUP · Auto-Login',
      popularPackages: 'Vifurushi Maarufu (Captive Portal)',
      openAll: 'Fungua Zote →',
      speedPrefix: 'Kasi',
      specs: [
        {
          label: 'MikroTik & Gateways Zote',
          value: 'RouterOS · OpenWrt · pfSense',
          note: 'Utambuzi wa Serial Number (NAS-ID), RADIUS 1812/1813 & API-SSL',
        },
        {
          label: 'Malipo ya Simu (TZS)',
          value: 'Selcom · M-Pesa · Mixx · Airtel',
          note: 'USSD Push na Halopesa kwa utoaji wa voucher papo hapo',
        },
        {
          label: 'Access Point Yoyote',
          value: 'Captive Portal · Bridge Mode',
          note: 'UniFi, Omada, Ruijie, Grandstream, Cambium, Aruba & cAP',
        },
        {
          label: 'Kikoa & Utambulisho',
          value: 'bandolink.net',
          note: 'Utambuzi wa kifaa kwa Serial Number (?sn=SERIAL)',
        },
      ],
    },
    marquee: {
      heading: 'Inafanya kazi na MikroTik na Access Points ulizonazo tayari',
    },
    parallax: {
      kicker: 'Jukwaa Moja la Kiufundi',
      headline: 'Acha kuchanganya mifumo mingi. Kuza mtandao wako kiotomatiki.',
      paragraph1:
        'Kusajili PPPoE kwa mkono, kufuatilia malipo ya simu, kuchanganya MikroTik na Access Points za chapa tofauti na upotevu wa voucher: kuendesha ISP kunahitaji mfumo mmoja imara.',
      paragraph2:
        'BandoLink.net inaunganisha billing, RADIUS, WireGuard VPN, mawakala wa POS na ufuatiliaji wa vifaa kwenye dashibodi moja ya wingu.',
      cards: [
        {
          title: 'Dashibodi ya Mapato (TZS)',
          subtitle: 'M-Pesa · Mixx by Yas · Airtel Money · Halopesa',
          metric: '0% Kamisheni',
          tag: 'Malipo ya Moja kwa Moja',
        },
        {
          title: 'MikroTik & WireGuard VPN',
          subtitle: 'Skripti ya .rsc ya kubofya mara moja bila Public IP',
          metric: 'RouterOS v6 / v7',
          tag: 'Utambuzi wa Serial',
        },
        {
          title: 'Access Points & Captive Portal',
          subtitle: 'Ruijie Reyee · TP-Link Omada · Ubiquiti UniFi · cAP',
          metric: 'Bridge / Standalone',
          tag: 'Captive Portal',
        },
        {
          title: 'PPPoE, Burst Speed & FUP',
          subtitle: 'Kasi thabiti na kusitisha akaunti zinazoisha muda kiotomatiki',
          metric: 'Auto-Suspend',
          tag: 'Wateja wa Nyumbani',
        },
        {
          title: 'Mawakala (POS) & Tiketi',
          subtitle: 'Salio la wakala, kamisheni na tiketi za matengenezo kwa Serial',
          metric: 'RBAC & POS',
          tag: 'Usimamizi wa Timu',
        },
        {
          title: 'Captive Portal Auto-Connect',
          subtitle: 'Malipo ya simu yakikamilika, Wi-Fi ya mteja inawaka kiotomatiki',
          metric: 'Instant Login',
          tag: 'Bila Kuingiza Voucher',
        },
      ],
    },
    nightShift: {
      kicker: 'Kiotomatiki Saa 24',
      headline: 'Mtandao wako ulifanya kazi usiku kucha.',
      subheadline:
        'Malipo ya simu, utoaji wa voucher, PPPoE, ufuatiliaji wa MikroTik na mahesabu yanafanyika yenyewe ukiwa umelala.',
      takingsLabel: 'Mauzo ya Usiku Mmoja',
      logHeader: 'Usiku mmoja ulivyorekodiwa na BandoLink.net',
      logWindow: '00:00 hadi 07:30',
      events: [
        {
          time: '00:42',
          title: 'Voucher ya Saa 24 imeuzwa Hosteli ya Mabibo',
          detail: 'Imelipwa kwa M-Pesa USSD Push, intaneti imewaka ndani ya sekunde 3.',
          category: 'Hotspot Billing',
          amountTzs: 1500,
        },
        {
          time: '01:25',
          title: 'Mteja mpya wa PPPoE amewashwa kiotomatiki',
          detail: 'Profaili ya 10M/10M, Burst 15M na kikomo cha FUP vimetumwa kwenye MikroTik.',
          category: 'PPPoE Automation',
        },
        {
          time: '02:15',
          title: 'Ukaguzi wa MikroTik & Access Points: vifaa vyote viko hewani',
          detail: 'MikroTik CCR, Ruijie AP na Omada zote zinajibu kupitia WireGuard VPN.',
          category: 'Ufuatiliaji 24/7',
        },
        {
          time: '03:50',
          title: 'Kikomo cha FUP kimefikiwa kwenye kifurushi cha usiku',
          detail: 'Kasi imeshushwa kiotomatiki bila kukata mtandao; mteja anaweza kuongeza kifurushi.',
          category: 'Burst & FUP',
        },
        {
          time: '05:18',
          title: 'Voucher 14 zaidi zimeuzwa kabla ya alfajiri',
          detail: 'Zimelipwa kupitia Mixx by Yas, Airtel Money na Halopesa bila mhudumu kuwepo.',
          category: 'Malipo ya Simu',
          amountTzs: 21000,
        },
        {
          time: '06:30',
          title: 'Mahesabu ya mauzo na salio la mawakala yamelinganishwa',
          detail: 'Kila shilingi imehusishwa na voucher na kikao husika — hakuna upotevu wa mapato.',
          category: 'Ripoti & POS',
          amountTzs: 16500,
        },
      ],
      closingTime: '07:30',
      closingText: 'Unaamka asubuhi. Mauzo na ulinzi wote tayari umekamilika.',
    },
    stepsSection: {
      kicker: 'Jinsi Inavyofanya Kazi',
      headline: 'Anza kuuza Wi-Fi kwa hatua nne rahisi',
      subheadline:
        'Huhitaji seva za ziada za ofisini. Unganisha MikroTik na Access Points zako na BandoLink.net moja kwa moja.',
      items: [
        {
          step: '01',
          title: 'Unganisha MikroTik',
          description:
            'Tengeneza na ubandike skripti ya .rsc kwenye WinBox Terminal kuweka Bridge, DHCP, WireGuard VPN, Walled Garden ya bandolink.net na RADIUS 1812/1813.',
        },
        {
          step: '02',
          title: 'Funga Access Points',
          description:
            'Weka Ubiquiti UniFi, TP-Link Omada, Ruijie, Cambium au MikroTik cAP kwenye Bridge Mode au Standalone Captive Portal kwa Serial Number.',
        },
        {
          step: '03',
          title: 'Sanidi Bei, Burst & FUP',
          description:
            'Weka vifurushi vya TZS, kasi ya Mbps, Burst speed na FUP kwenye Dashibodi — mabadiliko huonekana papo hapo kwenye Captive Portal.',
        },
        {
          step: '04',
          title: 'Uza Wi-Fi Kiotomatiki',
          description:
            'Wateja wanalipa kwa M-Pesa, Mixx by Yas, Airtel Money au Halopesa (au voucher ya karatasi) na kupata intaneti mara moja.',
        },
      ],
    },
    wifiPlansSection: {
      kicker: 'Nunua Bando · Captive Portal Auto-Connect',
      headline: 'Chagua bando, lipa kwa simu na Wi-Fi iunganishwe kiotomatiki',
      subheadline:
        'Captive Portal iko hapa moja kwa moja — chagua kifurushi chako, lipa kwa M-Pesa, Mixx by Yas, Airtel Money au Halopesa, na intaneti itawaka yenyewe.',
      speedPrefix: 'Kasi',
      devicesPrefix: 'Vifaa',
      unlimitedData: 'Bila kikomo cha GB (Unlimited Data)',
      steadySpeed: 'Kasi thabiti hadi',
      simultaneousDevice: 'Inaruhusu vifaa kwa wakati mmoja:',
      buyOnPortal: 'Nunua Kwenye Portal',
    },
    saasPricing: {
      kicker: 'Bei ya Mfumo kwa Wamiliki & ISP',
      headline: 'Ada ya mwezi isiyobadilika — bila makato ya kamisheni',
      subheadline:
        'Mapato yote ya M-Pesa, Mixx by Yas, Airtel Money na Halopesa yanaingia kwako moja kwa moja (0% kamisheni ya miamala).',
      perMonth: '/ mwezi',
      standard: {
        name: 'BandoLink Standard',
        audience: 'Hotspot · Hosteli · Hoteli',
        desc: 'Kwa biashara zinazoanza kuuza Wi-Fi kwenye eneo moja kwa malipo ya simu na voucher.',
        price: 'TZS 15,000',
        setup: 'Usanidi wa awali: TZS 35,000 (mara moja)',
        features: [
          'Router 1 ya MikroTik / Gateway + Access Points zisizo na kikomo',
          'Captive Portal, Malipo ya Simu (Selcom USSD) & Kadi za Voucher',
          'WireGuard Cloud VPN (bila Public IP) & Utambuzi wa Serial Number',
          '0% makato kwenye mauzo yako ya kila siku',
        ],
        ctaPrimary: 'Anza na Standard',
        ctaSecondary: 'Omba Usanidi',
      },
      pro: {
        name: 'BandoLink Pro (ISP)',
        audience: 'Multi-Site · PPPoE · POS',
        desc: 'Kwa ISP wa mitaani na wamiliki wenye matawi mengi wanaohitaji PPPoE, FUP, Mawakala na Captive Portal Auto-Connect.',
        price: 'TZS 30,000',
        setup: 'Usanidi wa awali: TZS 50,000 (mara moja)',
        features: [
          'MikroTik Routers, Gateways & Matawi mengi ndani ya akaunti moja',
          'Wateja wa PPPoE, Burst Speed & Fair Usage Policy (FUP)',
          'Mawakala (Reseller POS & RBAC) + Tiketi za Msaada wa Kiufundi',
          'Ufuatiliaji wa Router Saa 24 (Live Watchdog) & White-label Portal',
        ],
        ctaPrimary: 'Fungua Dashibodi ya Pro',
        ctaSecondary: 'Wasiliana Nasi',
      },
    },
    toolsSection: {
      kicker: 'Zana Kamili za ISP & Hardware',
      headline: 'Inaendesha MikroTik na Access Points zako zote kwa usahihi',
      copy: 'Nakili',
      copied: 'Imenakiliwa',
      card1Title: '01. MikroTik, WireGuard Cloud VPN & Serial Number',
      card1Body:
        'Unganisha MikroTik yoyote (v6/v7), OpenWrt au pfSense bila kuhitaji Public IP kupitia skripti ya WireGuard VPN (.rsc). Kila kifaa kinatambuliwa kiotomatiki kwa Serial Number yake kama NAS-Identifier.',
      card1Footer: 'MikroTik · WireGuard · OpenWrt · pfSense',
      card1Cta: 'Fungua Skripti →',
      card2Header: 'Access Points (Ruijie · Omada · UniFi)',
      card2Title: '02. Ruijie POS, TP-Link Omada, UniFi & AP Yoyote',
      card2Body:
        'Inasaidia Access Point yoyote ya Captive Portal (Ubiquiti UniFi, TP-Link Omada SDN, Ruijie Reyee, Grandstream, Cambium, Aruba/Meraki, MikroTik cAP) kwa Standalone Captive Portal au Bridge Mode.',
      card2Footer: 'Standalone External Portal · Bridge Mode · Serial NAS-ID',
      card3Title: '03. PPPoE, Burst Speed & FUP',
      card3Body:
        'Simamia wateja wa nyumbani na ofisini (PPPoE Secrets), weka kasi ya Burst na Fair Usage Policy (FUP) na sitisha akaunti zinazoisha muda kiotomatiki.',
      card4Title: '04. Mawakala (POS), RBAC & Tiketi',
      card4Body:
        'Sajili mawakala wa voucher wenye kamisheni na salio la POS, panga ruhusa za mafundi na wahasibu, na fuatilia tiketi za msaada kwa Serial ya kifaa.',
      card5Title: '05. Captive Portal Auto-Connect & Ufuatiliaji',
      card5Body:
        'Mteja akilipa kwa M-Pesa, Mixx by Yas, Airtel Money au Halopesa, Wi-Fi yake huunganishwa kiotomatiki papo hapo bila kusubiri SMS, huku dashibodi ikifuatilia hali ya router zako saa 24.',
    },
    faqSection: {
      kicker: 'Maswali Yanayoulizwa Mara kwa Mara',
      headline: 'Maelezo ya kiufundi kuhusu BandoLink.net',
      subheadline:
        'Majibu ya haraka kuhusu MikroTik RouterOS, Access Points, malipo ya simu ya Tanzania na uendeshaji wa matawi mengi.',
      items: [
        {
          id: 'faq-mikrotik',
          question: 'Je, BandoLink.net inafanya kazi na MikroTik yoyote au vifaa vingine kama OpenWrt na pfSense?',
          answer:
            'Ndiyo. BandoLink.net inafanya kazi na MikroTik yoyote (RouterOS v6 na v7) pamoja na vifaa vingine vya Gateway/NAS kama OpenWrt/CoovaChilli, pfSense/OPNsense, Ubiquiti, TP-Link Omada, Ruijie na kifaa chochote kinachotumia RADIUS (1812/1813) na Captive Portal.',
        },
        {
          id: 'faq-aps',
          question: 'Naweza kutumia Access Point yoyote inayounga mkono Captive Portal hata bila MikroTik?',
          answer:
            'Ndiyo. Access Point yoyote yenye External Captive Portal (Ubiquiti UniFi, TP-Link Omada, Ruijie Reyee, Grandstream GWN, Cambium, Aruba/Meraki, OpenWrt AP, MikroTik cAP) inaweza kuunganishwa moja kwa moja kwenye BandoLink.net (Standalone Mode) au kupitia Bridge Mode nyuma ya Gateway.',
        },
        {
          id: 'faq-serial',
          question: 'Mfumo unatambuaje MikroTik au kifaa changu kiotomatiki?',
          answer:
            'Kila MikroTik, Gateway au Access Point inatambuliwa na BandoLink.net kupitia Serial Number yake (kama NAS-Identifier na kwenye kiungo cha portal ?sn=SERIAL). Unaweza kutafuta au kuunganisha kifaa chochote kwa Serial Number yake ndani ya Dashibodi.',
        },
        {
          id: 'faq-payments',
          question: 'Malipo ya M-Pesa, Mixx by Yas, Airtel Money na Halopesa yanafanyaje kazi?',
          answer:
            'Mteja anapochagua kifurushi kwenye Captive Portal na kuingiza namba yake ya simu, ombi la USSD Push hutumwa kupitia Selcom Gateway. Mara anapoweka PIN na malipo kuthibitishwa, voucher hutolewa na muunganisho wa intaneti huwashwa kiotomatiki.',
        },
        {
          id: 'faq-vouchers',
          question: 'Je, naweza kuchapisha voucher za kuuza mkononi kwa wateja wasiotumia malipo ya simu?',
          answer:
            'Ndiyo. Kwenye sehemu ya Voucher ndani ya Dashibodi unaweza kuzalisha kadi 1 hadi 100 kwa mkupuo, kuzichapisha moja kwa moja kwenye karatasi ya A4 au thermal printer, na kupakua orodha ya CSV.',
        },
        {
          id: 'faq-branches',
          question: 'Naweza kusimamia maeneo au matawi mengi ya Wi-Fi kwenye akaunti moja?',
          answer:
            'Ndiyo. Unaweza kusajili MikroTik routers na Access Points za maeneo tofauti (hosteli, hoteli, migahawa au stendi) ndani ya Dashibodi moja ya BandoLink.net na kufuatilia mapato na watumiaji wote sehemu moja.',
        },
      ],
    },
    closingCta: {
      prefix: 'Usimamizi wa mtandao umefanywa',
      kineticWord: 'rahisi',
      subheadline:
        'Jiunge na wamiliki wa Hotspot na ISP wanaoendesha MikroTik, Access Points, PPPoE na malipo ya simu kupitia BandoLink.net.',
      primaryCta: 'Anza Kutumia Dashibodi',
      secondaryCta: 'Nunua Bando la Wi-Fi',
    },
    contactSection: {
      kicker: 'Anza Leo na BandoLink.net',
      headline: 'Unahitaji msaada kuunganisha MikroTik na Access Points zako?',
      subheadline:
        'Tuachie taarifa za eneo lako na idadi ya Access Points, au ingia moja kwa moja kwenye Dashibodi ya Admin uanze kutengeneza skripti za router mara moja.',
      location: 'Dar es Salaam, Tanzania (Usaidizi Mikoa Yote)',
      whatsappBtn: 'Wasiliana WhatsApp',
      whatsappMsg: 'Habari BandoLink.net, nahitaji msaada wa kusanidi mfumo wa Wi-Fi Hotspot / PPPoE.',
      callBtn: 'Piga Simu Moja kwa Moja',
      form: {
        nameLabel: 'Jina Lako Kamili',
        namePlaceholder: 'Mfano: Asha Juma',
        businessLabel: 'Jina la Biashara / Eneo',
        businessPlaceholder: 'Mfano: Kilimanjaro Student Hostel',
        contactLabel: 'Namba ya Simu au Barua Pepe',
        contactPlaceholder: 'Mfano: 0754 123 456',
        apCountLabel: 'Idadi ya Access Points',
        apOptions: [
          { value: '1-5 APs', label: '1 – 5 Access Points' },
          { value: '6-15 APs', label: '6 – 15 Access Points' },
          { value: '16-50 APs', label: '16 – 50 Access Points' },
          { value: '50+ APs', label: 'Zaidi ya 50 Access Points (ISP)' },
        ],
        validationError: 'Tafadhali jaza jina, jina la biashara au eneo, na namba ya simu au barua pepe sahihi.',
        submitError: 'Imeshindwa kutuma ombi kwa sasa. Jaribu tena baada ya muda mfupi.',
        successMessage: 'Ombi lako limepokelewa! Timu ya usanidi ya BandoLink.net itawasiliana nawe hivi karibuni.',
        submitting: 'Inatuma...',
        submitBtn: 'Tuma Ombi la Usanidi',
      },
    },
    footer: {
      description:
        'Mfumo kamili wa Wi-Fi Hotspot Billing, malipo ya simu (M-Pesa, Mixx by Yas, Airtel Money, Halopesa), MikroTik RouterOS na usimamizi wa Access Points kwa biashara na ISP.',
      platformHeading: 'Mfumo wa BandoLink.net',
      portalLink: 'Nunua Bando la Wi-Fi',
      adminLink: 'Dashibodi ya Admin',
      scriptsLink: 'Skripti za MikroTik & Access Points',
      navHeading: 'Urambazaji',
      legalHeading: 'Mawasiliano & Sheria',
      termsLink: 'Masharti ya Matumizi',
      privacyLink: 'Sera ya Faragha',
      rights: 'Haki zote zimehifadhiwa.',
      modalTermsTitle: 'Masharti ya Matumizi — BandoLink.net',
      modalPrivacyTitle: 'Sera ya Faragha — BandoLink.net',
      modalCloseAria: 'Funga dirisha',
      modalAcknowledge: 'Nimeelewa',
      termsParagraphs: [
        'BandoLink.net inatoa jukwaa la kusimamia malipo ya Wi-Fi Hotspot, utoaji wa voucher, na muunganisho wa MikroTik RouterOS na Access Points kwa wamiliki wa mitandao.',
        'Mmiliki wa mtandao anawajibika kwa uhalali wa leseni za muunganisho wa intaneti (ISP), usalama wa nywila za MikroTik API-SSL/RADIUS, na huduma kwa wateja wa eneo husika.',
        'Kwa msaada wa kiufundi au maswali ya kibiashara, wasiliana kupitia msaada@bandolink.net.',
      ],
      privacyParagraphs: [
        'BandoLink.net hukusanya taarifa za msingi pekee zinazohitajika kuthibitisha malipo ya vifurushi (namba ya simu ya malipo, kumbukumbu ya oda, na anwani ya MAC/IP ya kifaa kilichounganishwa kwenye Hotspot).',
        'Funguo za siri za malipo (Selcom) na RADIUS huhifadhiwa upande wa seva pekee na hazionyeshwi kwenye kivinjari cha mteja. Taarifa za dashibodi zinalindwa kwa uthibitishaji wa akaunti ya msimamizi.',
      ],
    },
  },
  en: {
    navAriaLabel: 'Main Navigation',
    mobileNavAriaLabel: 'Mobile Menu',
    nav: {
      features: 'ISP Tools',
      plans: 'Buy Bundle',
      pricing: 'Pricing',
      faq: 'FAQ',
      portal: 'Buy Bundle',
      dashboard: 'Dashboard',
      howItWorks: 'How It Works',
      ispTools: 'ISP & MikroTik Tools',
      requestSetup: 'Request Setup',
      openPortal: 'Buy Wi-Fi Bundle',
      openMenu: 'Open menu',
      closeMenu: 'Close menu',
    },
    hero: {
      kicker: 'bandolink.net · MikroTik RouterOS · Access Points · Mobile Money',
      headline: 'Hotspot Billing System & ISP Automation for MikroTik and Access Points.',
      subheadline:
        'Sell Wi-Fi via M-Pesa, Mixx by Yas, Airtel Money and Halopesa, automate PPPoE, WireGuard Cloud VPN and identify every MikroTik or Access Point by Serial Number from one dashboard.',
      primaryCta: 'Open Dashboard',
      secondaryCta: 'Buy Wi-Fi Bundle',
      consoleLiveLabel: 'Live Network Billing Console',
      consoleGridTitle: 'Active Network Topology',
      gatewaysLabel: 'MikroTik & VPN',
      gatewaysSub: 'WireGuard · Serial ID',
      apsLabel: 'Access Points',
      apsSub: 'Ruijie · Omada · UniFi',
      hotspotPppoeLabel: 'Hotspot & PPPoE',
      hotspotPppoeSub: 'Burst · FUP · Auto-Login',
      popularPackages: 'Popular Wi-Fi Plans (Captive Portal)',
      openAll: 'Open All →',
      speedPrefix: 'Speed',
      specs: [
        {
          label: 'All MikroTik & Gateways',
          value: 'RouterOS · OpenWrt · pfSense',
          note: 'Automatic Serial Number (NAS-ID) detection, RADIUS 1812/1813 & API-SSL',
        },
        {
          label: 'Mobile Money (TZS)',
          value: 'Selcom · M-Pesa · Mixx · Airtel',
          note: 'Instant USSD Push & Halopesa checkout with automatic voucher delivery',
        },
        {
          label: 'Any Access Point',
          value: 'Captive Portal · Bridge Mode',
          note: 'UniFi, Omada, Ruijie, Grandstream, Cambium, Aruba & MikroTik cAP',
        },
        {
          label: 'Domain & Identity',
          value: 'bandolink.net',
          note: 'Hardware auto-identification via Serial Number (?sn=SERIAL)',
        },
      ],
    },
    marquee: {
      heading: 'Works with the MikroTik routers & Access Points you already run',
    },
    parallax: {
      kicker: 'Unified ISP Operations',
      headline: 'Stop juggling systems. Start scaling your network.',
      paragraph1:
        'Manual PPPoE onboarding, chasing mobile payments, mixed MikroTik and Access Point brands, and voucher leaks: running an ISP means fighting five systems at once.',
      paragraph2:
        'BandoLink.net replaces that stack with one cloud billing, RADIUS, WireGuard VPN, Reseller POS, and hardware monitoring platform.',
      cards: [
        {
          title: 'Revenue Console (TZS)',
          subtitle: 'M-Pesa · Mixx by Yas · Airtel Money · Halopesa',
          metric: '0% Commission',
          tag: 'Direct Settlement',
        },
        {
          title: 'MikroTik & WireGuard VPN',
          subtitle: 'One-paste .rsc cloud onboarding with zero Public IP needed',
          metric: 'RouterOS v6 / v7',
          tag: 'Serial ID Ready',
        },
        {
          title: 'Access Points & Captive Portal',
          subtitle: 'Ruijie Reyee · TP-Link Omada · Ubiquiti UniFi · cAP',
          metric: 'Bridge / Standalone',
          tag: 'External Portal',
        },
        {
          title: 'PPPoE, Burst Speed & FUP',
          subtitle: 'Queue profiles, Fair Usage throttling & auto-expiry cutoffs',
          metric: 'Auto-Suspend',
          tag: 'Home & Office',
        },
        {
          title: 'Resellers (POS) & Tickets',
          subtitle: 'Agent wallet balances, commissions & Serial-linked support tickets',
          metric: 'RBAC & POS',
          tag: 'Team Operations',
        },
        {
          title: 'Captive Portal Auto-Connect',
          subtitle: 'Instant Wi-Fi login the second mobile money payment clears — zero SMS needed',
          metric: 'Instant Login',
          tag: 'Zero Friction',
        },
      ],
    },
    nightShift: {
      kicker: '24/7 Automation',
      headline: 'Your network worked the night shift.',
      subheadline:
        'Mobile Money checkout, voucher provisioning, PPPoE queues, router monitoring, and revenue reconciliation run on their own while you sleep.',
      takingsLabel: "Last Night's Takings",
      logHeader: 'One night, as logged by BandoLink.net',
      logWindow: '00:00 to 07:30',
      events: [
        {
          time: '00:42',
          title: '24-Hour Hotspot voucher sold at Mabibo Hostel',
          detail: 'Paid via M-Pesa USSD Push; client connected automatically in 3 seconds.',
          category: 'Hotspot Billing',
          amountTzs: 1500,
        },
        {
          time: '01:25',
          title: 'New PPPoE subscriber provisioned automatically',
          detail: '10M/10M speed profile, 15M Burst, and FUP cap pushed straight to MikroTik.',
          category: 'PPPoE Automation',
        },
        {
          time: '02:15',
          title: 'MikroTik & Access Point heartbeat verified — all sites online',
          detail: 'MikroTik CCR, Ruijie AP, and Omada nodes responding over WireGuard VPN.',
          category: '24/7 Monitoring',
        },
        {
          time: '03:50',
          title: 'FUP data cap reached on an overnight plan',
          detail: 'Speed stepped down automatically without dropping the session; user can top up anytime.',
          category: 'Burst & FUP',
        },
        {
          time: '05:18',
          title: '14 more vouchers sold before dawn',
          detail: 'Settled via Mixx by Yas, Airtel Money, and Halopesa with zero cashier on duty.',
          category: 'Mobile Money',
          amountTzs: 21000,
        },
        {
          time: '06:30',
          title: 'Payments and reseller POS balances reconciled',
          detail: 'Every shilling matched to an authenticated session — zero revenue leakage.',
          category: 'Reports & POS',
          amountTzs: 16500,
        },
      ],
      closingTime: '07:30',
      closingText: 'You wake up. Everything above already happened.',
    },
    stepsSection: {
      kicker: 'How It Works',
      headline: 'Start selling Wi-Fi in four simple steps',
      subheadline:
        'No local billing server required. Connect your MikroTik routers and Access Points straight to BandoLink.net.',
      items: [
        {
          step: '01',
          title: 'Connect MikroTik',
          description:
            'Generate and paste the .rsc script into WinBox Terminal to configure Bridge, DHCP, WireGuard VPN, bandolink.net Walled Garden, and RADIUS 1812/1813.',
        },
        {
          step: '02',
          title: 'Attach Access Points',
          description:
            'Deploy Ubiquiti UniFi, TP-Link Omada, Ruijie, Cambium, or MikroTik cAP in Bridge Mode or Standalone Captive Portal identified by Serial Number.',
        },
        {
          step: '03',
          title: 'Set Prices, Burst & FUP',
          description:
            'Configure TZS packages, Mbps speeds, Burst limits, and FUP caps in the Dashboard — changes publish live to your Captive Portal.',
        },
        {
          step: '04',
          title: 'Sell Wi-Fi Automatically',
          description:
            'Customers pay via M-Pesa, Mixx by Yas, Airtel Money, or Halopesa (or printed vouchers) and get online immediately.',
        },
      ],
    },
    wifiPlansSection: {
      kicker: 'Buy Bundle · Captive Portal Auto-Connect',
      headline: 'Pick a bundle, pay via Mobile Money & connect automatically',
      subheadline:
        'The Captive Portal lives right here — pick your Wi-Fi bundle, pay with M-Pesa, Mixx by Yas, Airtel Money, or Halopesa, and your internet connects automatically.',
      speedPrefix: 'Speed',
      devicesPrefix: 'Devices',
      unlimitedData: 'Unlimited GB Data',
      steadySpeed: 'Steady speed up to',
      simultaneousDevice: 'Simultaneous devices allowed:',
      buyOnPortal: 'Buy on Portal',
    },
    saasPricing: {
      kicker: 'Operator & ISP Pricing',
      headline: 'Predictable monthly flat fee — zero commission cuts',
      subheadline:
        '100% of your M-Pesa, Mixx by Yas, Airtel Money, and Halopesa collections settle directly to you with 0% transaction fees.',
      perMonth: '/ month',
      standard: {
        name: 'BandoLink Standard',
        audience: 'Hotspot · Hostels · Hotels',
        desc: 'Built for single-site venues starting automated Wi-Fi sales via mobile money and printed vouchers.',
        price: 'TZS 15,000',
        setup: 'One-time setup fee: TZS 35,000',
        features: [
          '1 MikroTik / Gateway Router + Unlimited Access Points',
          'Captive Portal, Mobile Money (Selcom USSD) & Printable Vouchers',
          'WireGuard Cloud VPN (no Public IP needed) & Serial Number ID',
          '0% transaction commission on your daily sales',
        ],
        ctaPrimary: 'Start with Standard',
        ctaSecondary: 'Request Setup',
      },
      pro: {
        name: 'BandoLink Pro (ISP)',
        audience: 'Multi-Site · PPPoE · POS',
        desc: 'Built for ISPs and multi-branch operators needing PPPoE billing, FUP, Reseller POS, and automatic Captive Portal Wi-Fi login.',
        price: 'TZS 30,000',
        setup: 'One-time setup fee: TZS 50,000',
        features: [
          'Multiple MikroTik Routers, Gateways & Sites in one account',
          'PPPoE Subscribers, Burst Speed & Fair Usage Policy (FUP)',
          'Reseller POS Wallets, Staff RBAC & Serial-Linked Support Tickets',
          '24/7 Live Router Monitoring & White-Label Auto-Connect Portal',
        ],
        ctaPrimary: 'Launch Pro Dashboard',
        ctaSecondary: 'Contact Us',
      },
    },
    toolsSection: {
      kicker: 'Complete ISP & Hardware Engine',
      headline: 'Built for the MikroTik routers and Access Points you run',
      copy: 'Copy',
      copied: 'Copied',
      card1Title: '01. MikroTik, WireGuard Cloud VPN & Serial Number',
      card1Body:
        'Connect any MikroTik (v6/v7), OpenWrt, or pfSense router without a Public IP using our one-paste WireGuard VPN (.rsc) script. Every device is auto-recognized by its Serial Number as NAS-Identifier.',
      card1Footer: 'MikroTik · WireGuard · OpenWrt · pfSense',
      card1Cta: 'Open Scripts →',
      card2Header: 'Access Points (Ruijie · Omada · UniFi)',
      card2Title: '02. Ruijie POS, TP-Link Omada, UniFi & Any AP',
      card2Body:
        'Supports any Captive Portal Access Point (Ubiquiti UniFi, TP-Link Omada SDN, Ruijie Reyee, Grandstream, Cambium, Aruba/Meraki, MikroTik cAP) in Standalone Portal or Bridge Mode.',
      card2Footer: 'Standalone External Portal · Bridge Mode · Serial NAS-ID',
      card3Title: '03. PPPoE, Burst Speed & FUP',
      card3Body:
        'Manage home and office PPPoE subscribers, apply MikroTik Burst and Fair Usage Policy throttling, and auto-suspend expired accounts.',
      card4Title: '04. Resellers (POS), RBAC & Tickets',
      card4Body:
        'Onboard voucher resellers with POS wallet balances and commissions, assign technician/cashier roles, and track support tickets linked to hardware Serial Numbers.',
      card5Title: '05. Captive Portal Auto-Connect & Watchdog',
      card5Body:
        'Wi-Fi activates automatically right inside the Captive Portal the instant M-Pesa, Mixx by Yas, Airtel Money, or Halopesa settles — with live 24/7 router uptime tracking.',
    },
    faqSection: {
      kicker: 'Frequently Asked Questions',
      headline: 'Technical details about BandoLink.net',
      subheadline:
        'Quick answers covering MikroTik RouterOS, multi-vendor Access Points, mobile money checkout, and multi-site ISP management.',
      items: [
        {
          id: 'faq-mikrotik',
          question: 'Does BandoLink.net work with any MikroTik router or gateways like OpenWrt and pfSense?',
          answer:
            'Yes. BandoLink.net works with any MikroTik model (RouterOS v6 and v7) as well as OpenWrt/CoovaChilli, pfSense/OPNsense, Ubiquiti, TP-Link Omada, Ruijie, and any RADIUS (1812/1813) Captive Portal gateway.',
        },
        {
          id: 'faq-aps',
          question: 'Can I use any Captive Portal Access Point even without a MikroTik router?',
          answer:
            'Yes. Any Access Point supporting External Captive Portal (Ubiquiti UniFi, TP-Link Omada, Ruijie Reyee, Grandstream GWN, Cambium, Aruba/Meraki, OpenWrt AP, MikroTik cAP) connects directly in Standalone Mode or via Bridge Mode behind a gateway.',
        },
        {
          id: 'faq-serial',
          question: 'How does the system automatically recognize my MikroTik or Access Point?',
          answer:
            'Every MikroTik, gateway, or Access Point is recognized via its hardware Serial Number (used as NAS-Identifier and passed in the portal URL ?sn=SERIAL). You can look up or link any hardware by Serial Number in the Dashboard.',
        },
        {
          id: 'faq-payments',
          question: 'How do M-Pesa, Mixx by Yas, Airtel Money, and Halopesa payments work?',
          answer:
            'When a customer selects a plan on the Captive Portal and enters their phone number, a USSD Push prompt is sent via Selcom Gateway. Once they enter their PIN, a voucher is issued and internet access activates automatically.',
        },
        {
          id: 'faq-vouchers',
          question: 'Can I print paper vouchers for walk-in cash customers?',
          answer:
            'Yes. In the Dashboard Vouchers section you can generate batches of 1 to 100 vouchers, print them on A4 or thermal receipt printers, and export CSV files.',
        },
        {
          id: 'faq-branches',
          question: 'Can I manage multiple Wi-Fi locations or ISP branches in one account?',
          answer:
            'Yes. You can register MikroTik routers and Access Points across hostels, hotels, cafes, or transit hubs under one BandoLink.net Dashboard and monitor revenue and active sessions centrally.',
        },
      ],
    },
    closingCta: {
      prefix: 'Network management made',
      kineticWord: 'simple',
      subheadline:
        'Join Hotspot operators and ISPs automating MikroTik routers, Access Points, PPPoE, and mobile money collections on BandoLink.net.',
      primaryCta: 'Launch Admin Dashboard',
      secondaryCta: 'Buy Wi-Fi Bundle',
    },
    contactSection: {
      kicker: 'Get Started with BandoLink.net',
      headline: 'Need help onboarding your MikroTik & Access Points?',
      subheadline:
        'Share your site details and Access Point count, or jump straight into the Admin Dashboard to generate your router scripts right now.',
      location: 'Dar es Salaam, Tanzania (Nationwide & East Africa Support)',
      whatsappBtn: 'Chat on WhatsApp',
      whatsappMsg: 'Hello BandoLink.net, I need assistance setting up my Wi-Fi Hotspot / PPPoE network.',
      callBtn: 'Call Directly',
      form: {
        nameLabel: 'Full Name',
        namePlaceholder: 'e.g. Asha Juma',
        businessLabel: 'Business / Site Name',
        businessPlaceholder: 'e.g. Kilimanjaro Student Hostel',
        contactLabel: 'Phone Number or Email',
        contactPlaceholder: 'e.g. +255 754 123 456',
        apCountLabel: 'Number of Access Points',
        apOptions: [
          { value: '1-5 APs', label: '1 – 5 Access Points' },
          { value: '6-15 APs', label: '6 – 15 Access Points' },
          { value: '16-50 APs', label: '16 – 50 Access Points' },
          { value: '50+ APs', label: '50+ Access Points (ISP)' },
        ],
        validationError: 'Please provide your name, business/site name, and a valid phone number or email.',
        submitError: 'Unable to submit your request right now. Please try again shortly.',
        successMessage: 'Request received! The BandoLink.net onboarding team will contact you shortly.',
        submitting: 'Submitting...',
        submitBtn: 'Send Setup Request',
      },
    },
    footer: {
      description:
        'Complete Wi-Fi Hotspot & ISP Billing platform with Mobile Money (M-Pesa, Mixx by Yas, Airtel Money, Halopesa), MikroTik RouterOS, WireGuard VPN, and multi-vendor Access Point management.',
      platformHeading: 'BandoLink.net Platform',
      portalLink: 'Buy Wi-Fi Bundle',
      adminLink: 'Admin Dashboard',
      scriptsLink: 'MikroTik & Access Point Scripts',
      navHeading: 'Navigation',
      legalHeading: 'Contact & Legal',
      termsLink: 'Terms of Service',
      privacyLink: 'Privacy Policy',
      rights: 'All rights reserved.',
      modalTermsTitle: 'Terms of Service — BandoLink.net',
      modalPrivacyTitle: 'Privacy Policy — BandoLink.net',
      modalCloseAria: 'Close modal',
      modalAcknowledge: 'Got it',
      termsParagraphs: [
        'BandoLink.net provides cloud Wi-Fi Hotspot billing, voucher management, PPPoE subscriber automation, and MikroTik/Access Point connectivity tools for network operators.',
        'Network operators are responsible for maintaining valid upstream ISP licensing, securing their MikroTik API-SSL/RADIUS credentials, and supporting end users at their premises.',
        'For technical assistance or commercial inquiries, reach us at msaada@bandolink.net.',
      ],
      privacyParagraphs: [
        'BandoLink.net collects only essential billing telemetry needed to verify package payments (payment phone number, order reference, and connected client MAC/IP address).',
        'Payment gateway secrets (Selcom) and RADIUS shared secrets remain strictly server-side and are never exposed to client browsers. Dashboard records are protected by authenticated admin access.',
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
      'You are viewing a sandbox workspace with sample data. Sign in with Google to save your plans, vouchers, MikroTik routers, and Access Points to Firebase.',
    navLabels: {
      overview: 'Overview',
      plans: 'Plans & FUP',
      vouchers: 'Vouchers',
      pppoe: 'PPPoE & Clients',
      mikrotik: 'MikroTik & VPN',
      'access-points': 'Access Points',
      payments: 'Payments & Reports',
      'team-tickets': 'Resellers & Tickets',
      subscription: 'Monthly Fee',
      settings: 'Settings',
    },
  },
};
