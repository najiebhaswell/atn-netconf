export type Lang = "id" | "en";

export interface Translations {
  common: {
    loading: string;
    loadingEllipsis: string;
    refresh: string;
    close: string;
    cancel: string;
    save: string;
    apply: string;
    edit: string;
    delete: string;
    remove: string;
    add: string;
    test: string;
    select: string;
    active: string;
    inactive: string;
    all: string;
    none: string;
    optional: string;
    automatic: string;
    enabled: string;
    disabled: string;
    protectedLabel: string;
    ping: string;
    copy: string;
    clear: string;
    detail: string;
    normal: string;
    dataPrefix: string;
    noMatchingData: string;
    failedToLoad: string;
    clipboardCopied: (what: string) => string;
    clipboardFailed: string;
  };
  pages: {
    groups: { monitoring: string; tools: string; compliance: string };
    items: {
      home: string;
      resource: string;
      if: string;
      bgp: string;
      rtpolicy: string;
      route: string;
      arp: string;
      gw: string;
      nat: string;
      diag: string;
      audit: string;
    };
    brandSub: string;
    shortcutPre: string;
    shortcutPost: string;
    collapseTitle: string;
    pendingBadge: string;
    downBadgeSuffix: string;
    offBadgeSuffix: string;
  };
  topbar: {
    selectRouterTitle: string;
    loadingDeviceInfo: string;
    manageRouters: string;
    manageRoutersTitle: string;
    connectedTitle: string;
    errorTitle: (err: string) => string;
    updatedJustNow: string;
    updatedAgo: (sec: number) => string;
    autoCycle: (sec: number) => string;
    autoLabel: string;
    autoTitle: string;
    saveStartup: string;
    saveStartupUnsavedTitle: (file: string) => string;
    saveStartupSyncedTitle: (file: string) => string;
    themeTitle: string;
    langTitle: string;
    metaHost: string;
    metaModel: string;
    metaVersion: string;
    metaPatch: string;
    metaUptime: string;
    metaLocation: string;
    metaEsn: string;
  };
  pending: {
    title: string;
    rollbackNote: string;
    seconds: (n: number) => string;
    confirmBtn: string;
    cancelBtn: string;
    payloadSummary: string;
    confirmedMsg: (sum: string) => string;
    cancelledMsg: (sum: string) => string;
    expiredMsg: (sum: string) => string;
  };
  drawer: {
    testingMsg: string;
    validatedMsg: (sum: string) => string;
    warningsTitle: string;
    cliPathMsg: (sec: number) => string;
    cliCommandsSummary: string;
    cliDiffSummary: string;
    netconfPayloadSummary: string;
    previewValidateBtn: string;
    applyConfirmedBtn: string;
    applyTrialBtn: string;
    deleteConfirmedBtn: string;
  };
  routers: {
    modalTitle: string;
    colRouter: string;
    colStatus: string;
    statusPending: string;
    statusError: string;
    statusConnected: string;
    statusIdle: string;
    addSection: string;
    editSection: (name: string) => string;
    nameLabel: string;
    namePlaceholder: string;
    hostLabel: string;
    hostPlaceholder: string;
    netconfPortLabel: string;
    cliPortLabel: string;
    userLabel: string;
    keyLabel: string;
    keyPlaceholder: string;
    passwordLabelCreate: string;
    passwordLabelEdit: string;
    passwordPlaceholder: string;
    sshOptionsLabel: string;
    legacyRsaLabel: string;
    hostkeyVerifyLabel: string;
    saveChangesBtn: string;
    addRouterBtn: string;
    cancelEditBtn: string;
    testingConnection: string;
    connectedInfo: (name: string, model: string, ver: string) => string;
    deletedToast: string;
    updatedToast: (name: string) => string;
    addedToast: (name: string) => string;
  };
  saveStartup: {
    modalTitle: string;
    checkingDiff: string;
    loadFailed: (err: string) => string;
    startupFileLabel: string;
    lastSavedLabel: string;
    unsavedSummary: (count: number) => string;
    syncedMsg: string;
    pendingBlockedMsg: string;
    savingMsg: string;
    savedToast: (file: string) => string;
    saveBtn: string;
    bytesUnit: string;
  };
  alerts: {
    ifOperDown: (name: string, oper: string) => string;
    bgpDown: (addr: string, info: string, state: string) => string;
    nqaDown: (name: string, dest: string) => string;
    nqaStopped: (name: string) => string;
    staticInactive: (prefix: string) => string;
    ifErrors: (name: string) => string;
    arpIncomplete: (famLabel: string, ip: string) => string;
    cpuHigh: (slot: string, pct: number) => string;
    memHigh: (slot: string, pct: number) => string;
    hwAbnormal: (count: number) => string;
    cfgUnsaved: (file: string) => string;
    cfgUnsavedSub: string;
    pendingCommit: (sum: string) => string;
  };
  home: {
    routerFleet: (count: number) => string;
    manageShort: string;
    kvDevice: string;
    kvNetconfAddr: string;
    kvVrpVersion: string;
    kvPatch: string;
    kvEsn: string;
    kvUptime: string;
    kvLocation: string;
    kpiCpuMem: string;
    kpiResSub: (temp?: number | null, storage?: number | null) => string;
    kpiResFallback: string;
    kpiIfUp: string;
    kpiPhysPorts: (n: number) => string;
    kpiBgpEst: string;
    kpiGwCheck: string;
    kpiGwSub: string;
    kpiStaticActive: string;
    kpiStaticSub: string;
    kpiArpNd: string;
    kpiArpUnresolved: (n: number) => string;
    attentionTitle: string;
    attentionCount: (n: number) => string;
    allHealthy: string;
    topIfTitle: string;
    topIfSub: string;
    noIfData: string;
    recentAuditTitle: string;
    viewAuditBtn: string;
    noRecentAudit: string;
  };
  resource: {
    kpiMaxCpu: string;
    kpiBoards: (n: number) => string;
    kpiMaxMem: string;
    kpiMemSub: string;
    kpiMaxTemp: string;
    kpiSensors: (n: number) => string;
    kpiStorage: string;
    kpiStorageSub: (n: number) => string;
    kpiHwStatus: string;
    kpiHwAnomalies: (n: number) => string;
    kpiHwSub: (fans: number, psus: number) => string;
    searchPlaceholder: string;
    boardsTitle: string;
    colSlot: string;
    colBoard: string;
    colRoleStatus: string;
    colCpuUsage: string;
    colMemUsage: string;
    colFlashSdram: string;
    colLastReset: string;
    noBoards: string;
    tempTitle: string;
    colLocation: string;
    colSensorBoard: string;
    colTemp: string;
    colThresholds: string;
    colState: string;
    noTemps: string;
    envTitle: string;
    colComponent: string;
    colEnvDetails: string;
    noEnv: string;
    storageTitle: string;
    colStorageType: string;
    colUsed: string;
    colTotal: string;
    colFree: string;
    noStorage: string;
    fwdTitle: string;
    colResource: string;
    colAllocatedTotal: string;
    colAvailable: string;
    noFwd: string;
    chassisSlots: (slots: string | number, svc: string) => string;
  };
  iface: {
    kpiTotal: string;
    kpiTotalSub: (phys: number, logical: number) => string;
    kpiOperUp: string;
    kpiOperUpSub: string;
    kpiAdmDown: string;
    kpiAdmDownWarn: string;
    kpiAdmDownOk: string;
    kpiErrors: string;
    kpiErrorsWarn: string;
    kpiErrorsOk: string;
    searchPlaceholder: string;
    filterPhysOnly: string;
    filterUpOnly: string;
    filterSubIf: string;
    filterSubIfDisabledTitle: string;
    addBtn: string;
    colInterface: string;
    colAdmin: string;
    colOper: string;
    colStatus: string;
    colDesc: string;
    colIp: string;
    colVrf: string;
    colIpVrf: string;
    colSpeed: string;
    colMtu: string;
    colSpeedMtu: string;
    colIn: string;
    colOut: string;
    colInPct: string;
    colOutPct: string;
    colErrDrop: string;
    noMatch: string;
    loadFailed: string;
    protectedTitle: string;
    protectedText: string;
    createTitle: string;
    editTitle: (name: string) => string;
    deleteTitle: (name: string) => string;
    deleteConfirmBody: (name: string, ips: string[]) => string;
    kindLabel: string;
    kindSubIf: string;
    parentLabel: string;
    numberLabel: string;
    numberPlaceholder: string;
    numberHint: string;
    descLabel: string;
    descClearHint: string;
    adminLabel: string;
    adminDefaultOpt: string;
    mtuLabel: string;
    mtuPlaceholder: string;
    ipv4MainLabel: string;
    ipv4MainPlaceholder: string;
    ipv4MainPlaceholderEdit: string;
    ipv4MainClearHint: string;
    ipv4SubLabel: string;
    ipv4SubPlaceholder: string;
    ipv4SubCreateHint: string;
    ipv4SubEditHint: string;
    ipv6Label: string;
    ipv6Placeholder: string;
    ipv6CreateHint: string;
    ipv6EditHint: string;
    ipv6LlLabel: string;
    ipv6LlCheck: string;
    trunkMemberHint: (trunk: string) => string;
    encapSection: string;
    encapType: string;
    encapDot1q: string;
    encapQinq: string;
    encapNone: string;
    encapNoLabel: string;
    dot1qVlanLabel: string;
    dot1qPlaceholderCreate: string;
    dot1qPlaceholderEdit: string;
    qinqVlanLabel: string;
    qinqSvlan: string;
    qinqCvlan: string;
    qinqAddPair: string;
    qinqRemovePair: string;
    qinqHint: string;
    qinqOptionsLabel: string;
    qinqRtProto: string;
    qinqArpBcast: string;
    trunkSection: string;
    trunkMode: string;
    trunkModeHint: string;
    trunkHash: string;
    trunkMinUp: string;
    trunkMinUpHint: string;
    trunkMaxActive: string;
    trunkTimeout: string;
    trunkPreempt: string;
    trunkPreemptCheck: string;
    trunkMembers: string;
    trunkNoCandidates: string;
    selectedCount: (n: number) => string;
    selectAllTitle: string;
    bulkDisableBtn: string;
    bulkEnableBtn: string;
    bulkEditBtn: string;
    bulkDeleteBtn: string;
    bulkDeleteDisabledTitle: string;
    bulkClearBtn: string;
    bulkEditTitle: (n: number) => string;
    bulkDisableTitle: (n: number) => string;
    bulkEnableTitle: (n: number) => string;
    bulkDeleteTitle: (n: number) => string;
    bulkTargetsLabel: string;
    bulkAdminKeep: string;
    bulkDescMode: string;
    bulkDescKeep: string;
    bulkDescSet: string;
    bulkDescClear: string;
    bulkMtuPlaceholder: string;
    bulkDeleteBody: (n: number) => string;
  };
  bgp: {
    kpiStatus: string;
    kpiActive: string;
    kpiInactive: string;
    kpiLocalAs: (as: string) => string;
    kpiRouterId: string;
    kpiEstablished: string;
    kpiVrfCount: string;
    kpiVrfSub: string;
    searchPlaceholder: string;
    allIp: string;
    allVrf: string;
    allAf: string;
    allState: string;
    notEstablished: string;
    addBtn: string;
    colPeer: string;
    colRemoteAs: string;
    colStateTimer: string;
    colDesc: string;
    colAfPrefix: string;
    colCounters: string;
    colPolicyFilter: string;
    noMatch: string;
    createTitle: string;
    editTitle: (addr: string) => string;
    deleteTitle: (addr: string) => string;
    deleteBody: (addr: string, remoteAs: string, vrf: string, state: string) => string;
    peerAddrLabel: string;
    peerAddrPlaceholder: string;
    peerAddrHint: string;
    remoteAsLabel: string;
    remoteAsPlaceholder: string;
    afLabel: string;
    afHint: string;
    sourceIfLabel: string;
    sourceIfAuto: string;
    sourceIfHint: string;
    maxHopLabel: string;
    maxHopPlaceholder: string;
    optsCommLabel: string;
    policySection: string;
    impPolicyLabel: string;
    impPolicyHint: string;
    expPolicyLabel: string;
    impPfxLabel: string;
    expPfxLabel: string;
    impAsLabel: string;
    expAsLabel: string;
    noneOption: string;
  };
  rtpolicy: {
    kpiRp: string;
    kpiRpSub: string;
    kpiPfx: string;
    kpiAs: string;
    kpiAsSub: string;
    kpiCm: string;
    kpiCmSub: string;
    searchPlaceholder: string;
    rpTitle: string;
    rpAdd: string;
    colName: string;
    colNodeMode: string;
    colConditions: string;
    colActions: string;
    colMatch: string;
    noRp: string;
    pfxTitle: string;
    pfxAdd4: string;
    pfxAdd6: string;
    colFamily: string;
    colRules: string;
    colHits: string;
    colDesc: string;
    noPfx: string;
    asTitle: string;
    asAdd: string;
    colNameId: string;
    colRegexRules: string;
    noAs: string;
    cmTitle: string;
    cmAdd: string;
    colType: string;
    colRule: string;
    noCm: string;
    pfxModalTitle: (edit: boolean, fam: 4 | 6) => string;
    pfxNameLabel: string;
    pfxRulesSect: string;
    colSeq: string;
    colAction: string;
    colPrefixCidr: string;
    addRuleBtn: string;
    quickLabel: string;
    quickDefault: (zero: string) => string;
    quickPermitAll: string;
    quickDenyRest: string;
    asModalTitle: (edit: boolean) => string;
    asNameLabel: string;
    asNamePlaceholder: string;
    asHelperSect: string;
    asRegexCol: string;
    asTplPeer: string;
    asTplOrig: string;
    asTplVia: string;
    asTplLocal: string;
    asTplDenyAll: string;
    cmModalTitle: (edit: boolean) => string;
    cmNamePlaceholder: string;
    cmNameHint: string;
    cmTypeBasic: string;
    cmTypeAdv: string;
    cmRulesSect: string;
    insertLabel: string;
    cmColRegex: string;
    cmColValues: string;
    rpModalTitle: (edit: boolean) => string;
    rpNameLabel: string;
    nodeLabel: string;
    nodeDescPlaceholder: string;
    ifMatchSect: string;
    applySect: string;
    addNodeBtn: string;
    deleteTitle: (name: string) => string;
    deleteBody: (kind: string, name: string) => string;
    noPfx4Opt: string;
    noPfx6Opt: string;
    noAsOpt: string;
    noCmOpt: string;
  };
  route: {
    kpiStatic: string;
    kpiStaticSub: (act: number, v4: number, v6: number) => string;
    kpiInactive: string;
    kpiInactiveWarn: string;
    kpiInactiveOk: string;
    kpiTrackNqa: string;
    kpiTrackNqaSub: string;
    kpiRibTotal: string;
    staticTitle: string;
    staticSearchPlaceholder: string;
    addStaticBtn: string;
    colPrefix: string;
    colVrf: string;
    colOutIf: string;
    colNextHop: string;
    colNhIf: string;
    colPref: string;
    colTag: string;
    colPrefTag: string;
    colPrefCost: string;
    colOpts: string;
    colTrack: string;
    colDesc: string;
    colRibStatus: string;
    noStatic: string;
    statusActive: string;
    statusInRibInactive: string;
    statusNotInRib: string;
    ribTitle: string;
    ribCount: (shown: number, total: number, limit: number) => string;
    ribSearchPlaceholder: string;
    allProtos: string;
    lpmLabel: string;
    colProtocol: string;
    colCost: string;
    colFlag: string;
    colFlagTag: string;
    colStatus: string;
    colAge: string;
    noRib: string;
    noRibLpm: (q: string) => string;
    createTitle: string;
    editTitle: (pfx: string) => string;
    deleteTitle: string;
    deleteBody: (pfx: string, via: string, vrf: string, track?: string | null) => string;
    destPrefixLabel: string;
    nextHopOnlyOpt: string;
    outIfHint: string;
    nhVrfLabel: string;
    nhVrfHint: string;
    prefHint: string;
    trackNqaLabel: string;
    noTrackOpt: string;
    trackNqaHint: string;
  };
  arp: {
    kpiTotal: string;
    kpiDynamic: string;
    kpiDynamicSub: string;
    kpiLocalIf: string;
    kpiLocalIfSub: string;
    kpiStatic: string;
    kpiStaticSub: string;
    kpiUnresolved: string;
    kpiUnresolvedWarn: string;
    kpiUnresolvedOk: string;
    searchPlaceholder: string;
    allTypes: string;
    unresolvedOnly: string;
    colIfVrf: string;
    colVlan: string;
    colExpire: string;
    incompleteBadge: string;
    noEntries: string;
  };
  gw: {
    kpiTotal: string;
    kpiTotalSub: string;
    kpiUp: string;
    kpiHealthyPct: (pct: number) => string;
    kpiDown: string;
    kpiDownWarn: string;
    kpiDownOk: string;
    kpiStopped: string;
    kpiStoppedSub: string;
    kpiWithdrawn: string;
    kpiWithdrawnWarn: string;
    kpiWithdrawnOk: string;
    searchPlaceholder: string;
    allStatus: string;
    statusStopped: string;
    addBtn: string;
    colStatus: string;
    colTest: string;
    colDestSrc: string;
    colInterface: string;
    colParams: string;
    colLastResult: string;
    colHistory: string;
    colTrackedRoutes: string;
    noResultYet: string;
    startBtn: string;
    stopBtn: string;
    noTests: string;
    noMatch: string;
    orphanWarningTitle: string;
    footerNote: string;
    createTitle: string;
    deleteTitle: (admin: string, name: string) => string;
    deleteBody: (admin: string, name: string, dest?: string | null) => string;
    deleteTrackedWarn: (routes: string) => string;
    execToast: (admin: string, name: string, started: boolean) => string;
    nqaStartedToast: (admin: string, name: string) => string;
    healthLabels: Record<string, [string, string]>;
    noteMap: Record<string, string>;
  };
  nat: {
    kpiInstances: string;
    kpiInstancesSub: string;
    kpiDst: string;
    kpiDstSub: string;
    kpiSrc: string;
    kpiSrcSub: string;
    kpiSessions: string;
    dstTitle: string;
    searchPlaceholder: string;
    addDstBtn: string;
    colInstance: string;
    colModeProto: string;
    colGlobal: string;
    colInside: string;
    colVrfOpts: string;
    noDst: string;
    noDstMatch: string;
    srcTitle: string;
    addSrcBtn: string;
    colOutIf: string;
    colAclRule: string;
    colPool: string;
    colPrecedence: string;
    noSrc: string;
    noSrcMatch: string;
    instTitle: string;
    colPoolGroup: string;
    colDstCount: string;
    noInst: string;
    footerNote: string;
    needInstToast: string;
    dstCreateTitle: string;
    dstDeleteTitle: string;
    srcCreateTitle: string;
    srcDeleteTitle: string;
    noIpLabel: string;
  };
  diag: {
    tools: {
      ping: string;
      tracert: string;
      route: string;
      bgp_route: string;
    };
    destPlaceholder: string;
    destLookupPlaceholder: string;
    famTitle: string;
    globalVrf: string;
    runBtn: string;
    stopBtn: string;
    moreOptions: string;
    commandLabel: string;
    statusReady: string;
    statusRunning: string;
    statusDone: string;
    statusRejected: string;
    statusStopped: string;
    statusFailed: string;
    defaultOutput: string;
    copyOutBtn: string;
    rangeLabel: string;
    abortedLine: string;
    rejectedPrefix: string;
    optLabels: Record<string, string>;
    optHints: Record<string, string>;
  };
  audit: {
    searchPlaceholder: string;
    allEvents: string;
    allPaths: string;
    countLabel: (shown: number, total: number) => string;
    colTime: string;
    colEvent: string;
    colPath: string;
    colSummary: string;
    colHost: string;
    noMatch: string;
  };
}

export const TRANSLATIONS: Record<Lang, Translations> = {
  id: {
    common: {
      loading: "Memuat…",
      loadingEllipsis: "Memuat",
      refresh: "Muat Ulang",
      close: "Tutup",
      cancel: "Batal",
      save: "Simpan",
      apply: "Terapkan",
      edit: "Ubah",
      delete: "Hapus",
      remove: "Cabut",
      add: "Tambah",
      test: "Uji",
      select: "Pilih",
      active: "Aktif",
      inactive: "Tidak Aktif",
      all: "Semua",
      none: "Tidak ada",
      optional: "Opsional",
      automatic: "Otomatis",
      enabled: "Aktif",
      disabled: "Nonaktif",
      protectedLabel: "Dilindungi",
      ping: "Ping",
      copy: "Salin",
      clear: "Bersihkan",
      detail: "Detail",
      normal: "Normal",
      dataPrefix: "Data:",
      noMatchingData: "Tidak ada data yang sesuai filter.",
      failedToLoad: "Gagal memuat data.",
      clipboardCopied: (what) => `${what} berhasil disalin.`,
      clipboardFailed: "Gagal menyalin ke clipboard.",
    },
    pages: {
      groups: { monitoring: "Pemantauan", tools: "Diagnostik", compliance: "Kepatuhan" },
      items: {
        home: "Ringkasan",
        resource: "Sumber Daya Sistem",
        if: "Interface",
        bgp: "Sesi BGP",
        rtpolicy: "Kebijakan Routing",
        route: "Tabel Routing",
        arp: "ARP / Neighbor Discovery",
        gw: "Pemantauan Gateway (NQA)",
        nat: "NAT",
        diag: "Diagnostik CLI",
        audit: "Log Audit",
      },
      brandSub: "Huawei VRP · NETCONF",
      shortcutPre: "Tekan",
      shortcutPost: "untuk mencari",
      collapseTitle: "Ciutkan / lebarkan bilah sisi",
      pendingBadge: "Tertunda",
      downBadgeSuffix: "down",
      offBadgeSuffix: "nonaktif",
    },
    topbar: {
      selectRouterTitle: "Pilih router aktif",
      loadingDeviceInfo: "Memuat informasi perangkat…",
      manageRouters: "Kelola Router",
      manageRoutersTitle: "Kelola daftar perangkat router",
      connectedTitle: "Terhubung ke perangkat",
      errorTitle: (err) => `Gangguan konektivitas / data: ${err}`,
      updatedJustNow: "Baru saja diperbarui",
      updatedAgo: (sec) => `Diperbarui ${sec} dtk lalu`,
      autoCycle: (sec) => `otomatis ${sec} dtk`,
      autoLabel: "Otomatis",
      autoTitle: "Pembaruan data otomatis setiap 30 detik",
      saveStartup: "Simpan Startup",
      saveStartupUnsavedTitle: (file) => `Terdapat perubahan yang belum disimpan ke ${file}`,
      saveStartupSyncedTitle: (file) => `Konfigurasi startup (${file}) sudah sinkron`,
      themeTitle: "Ubah tema tampilan (terang / gelap)",
      langTitle: "Ubah bahasa antarmuka (ID / EN)",
      metaHost: "Host",
      metaModel: "Model",
      metaVersion: "Versi",
      metaPatch: "Patch",
      metaUptime: "Uptime",
      metaLocation: "Lokasi",
      metaEsn: "ESN",
    },
    pending: {
      title: "Kontrol Perubahan · Menunggu Konfirmasi:",
      rollbackNote: "Perangkat akan melakukan rollback otomatis apabila tidak dikonfirmasi dalam",
      seconds: (n) => `${n} detik`,
      confirmBtn: "Konfirmasi Permanen",
      cancelBtn: "Batalkan (Rollback)",
      payloadSummary: "Payload konfigurasi yang diterapkan",
      confirmedMsg: (sum) => `Perubahan dikonfirmasi permanen: "${sum}".`,
      cancelledMsg: (sum) => `Perubahan dibatalkan dan di-rollback: "${sum}".`,
      expiredMsg: (sum) => `Batas waktu konfirmasi habis: "${sum}" telah di-rollback otomatis oleh perangkat.`,
    },
    drawer: {
      testingMsg: "Menguji konfigurasi pada datastore candidate (validasi tanpa commit)…",
      validatedMsg: (sum) => `${sum} — Validasi perangkat berhasil (belum di-commit).`,
      warningsTitle: "Peringatan",
      cliPathMsg: (sec) =>
        `Jalur eksekusi: CLI two-stage (commit trial ${sec} detik; rollback otomatis apabila tidak dikonfirmasi).`,
      cliCommandsSummary: "Daftar perintah CLI",
      cliDiffSummary: "Selisih konfigurasi candidate pada perangkat",
      netconfPayloadSummary: "Payload NETCONF edit-config",
      previewValidateBtn: "Pratinjau & Validasi",
      applyConfirmedBtn: "Terapkan (Confirmed-Commit)",
      applyTrialBtn: "Terapkan (Commit Trial)",
      deleteConfirmedBtn: "Hapus (Confirmed-Commit)",
    },
    routers: {
      modalTitle: "Manajemen Perangkat Multi-Router",
      colRouter: "Perangkat",
      colStatus: "Status",
      statusPending: "Tertunda",
      statusError: "Gangguan",
      statusConnected: "Terhubung",
      statusIdle: "Siaga",
      addSection: "Tambah Perangkat Baru",
      editSection: (name) => `Ubah Perangkat: ${name}`,
      nameLabel: "Nama Perangkat",
      namePlaceholder: "mis. ATN-POP-JKT",
      hostLabel: "Host / IP NETCONF",
      hostPlaceholder: "mis. 10.1.1.202",
      netconfPortLabel: "Port NETCONF",
      cliPortLabel: "Port SSH CLI",
      userLabel: "Username",
      keyLabel: "Kunci Privat SSH",
      keyPlaceholder: "~/.ssh/id_rsa_netconf (kosongkan jika memakai kata sandi)",
      passwordLabelCreate: "Kata Sandi (Opsional)",
      passwordLabelEdit: "Kata Sandi Baru (Opsional)",
      passwordPlaceholder: "Kosongkan untuk memakai SSH key / kata sandi saat ini",
      sshOptionsLabel: "Parameter SSH",
      legacyRsaLabel: "Legacy ssh-rsa SHA1 (VRP 8)",
      hostkeyVerifyLabel: "Verifikasi SSH known_hosts",
      saveChangesBtn: "Simpan Perubahan",
      addRouterBtn: "+ Tambah Router",
      cancelEditBtn: "Batal Ubah",
      testingConnection: "Menguji konektivitas NETCONF ke perangkat…",
      connectedInfo: (name, model, ver) => `Terhubung ke ${name} (${model}, ${ver}).`,
      deletedToast: "Perangkat router berhasil dihapus.",
      updatedToast: (name) => `Konfigurasi router ${name} diperbarui.`,
      addedToast: (name) => `Router ${name} berhasil ditambahkan.`,
    },
    saveStartup: {
      modalTitle: "Simpan Konfigurasi ke Startup",
      checkingDiff: "Memeriksa selisih antara running config dan startup config…",
      loadFailed: (err) => `Gagal membaca status konfigurasi startup: ${err}`,
      startupFileLabel: "Berkas Startup",
      lastSavedLabel: "Terakhir Disimpan",
      unsavedSummary: (count) => `Perubahan belum tersimpan (${count} baris)`,
      syncedMsg: "Running configuration telah sinkron dengan berkas startup.",
      pendingBlockedMsg: "Masih terdapat perubahan yang menunggu konfirmasi; selesaikan sebelum menyimpan ke startup.",
      savingMsg: "Menulis running configuration ke berkas startup perangkat…",
      savedToast: (file) => `Konfigurasi berhasil disimpan ke ${file}.`,
      saveBtn: "Simpan ke Startup",
      bytesUnit: "byte",
    },
    alerts: {
      ifOperDown: (name, oper) => `Interface ${name} berstatus admin up namun operasional ${oper}`,
      bgpDown: (addr, info, state) => `Sesi BGP ${addr} (${info}) berstatus ${state}`,
      nqaDown: (name, dest) => `Pemantauan gateway NQA ${name} DOWN (${dest})`,
      nqaStopped: (name) => `Instance NQA ${name} tidak aktif berjalan`,
      staticInactive: (prefix) => `Static route ${prefix} tidak aktif di RIB`,
      ifErrors: (name) => `Interface ${name} mencatat paket error`,
      arpIncomplete: (famLabel, ip) => `Entri ${famLabel} ${ip} belum ter-resolve`,
      cpuHigh: (slot, pct) => `Utilisasi CPU Slot ${slot} tinggi: ${pct}%`,
      memHigh: (slot, pct) => `Utilisasi Memori Slot ${slot} tinggi: ${pct}%`,
      hwAbnormal: (count) => `${count} sensor perangkat keras (suhu/kipas/PSU/tegangan) di luar batas normal`,
      cfgUnsaved: (file) => `Running configuration memiliki perubahan yang belum disimpan ke ${file}`,
      cfgUnsavedSub: "Gunakan Simpan Startup di bilah atas untuk menyimpan secara permanen",
      pendingCommit: (sum) => `Perubahan menunggu konfirmasi: ${sum}`,
    },
    home: {
      routerFleet: (count) => `Perangkat (${count}):`,
      manageShort: "+ Kelola",
      kvDevice: "Model Perangkat",
      kvNetconfAddr: "Alamat NETCONF",
      kvVrpVersion: "Versi VRP",
      kvPatch: "Versi Patch",
      kvEsn: "Nomor Seri (ESN)",
      kvUptime: "Waktu Aktif",
      kvLocation: "Lokasi",
      kpiCpuMem: "CPU / Memori",
      kpiResSub: (temp, storage) =>
        temp != null ? `Suhu maks ${temp}°C · Storage ${storage ?? "–"}%` : "Sumber daya sistem",
      kpiResFallback: "Sumber daya sistem",
      kpiIfUp: "Interface Aktif",
      kpiPhysPorts: (n) => `${n} port fisik`,
      kpiBgpEst: "Sesi BGP Established",
      kpiGwCheck: "Pemantauan Gateway",
      kpiGwSub: "Instance NQA aktif",
      kpiStaticActive: "Static Route Aktif",
      kpiStaticSub: "Termasuk rute dengan track NQA",
      kpiArpNd: "Entri ARP / ND",
      kpiArpUnresolved: (n) => `${n} belum ter-resolve`,
      attentionTitle: "Anomali & Peringatan",
      attentionCount: (n) => `${n} temuan`,
      allHealthy: "Seluruh subsistem beroperasi normal tanpa anomali.",
      topIfTitle: "Utilisasi Interface Tertinggi",
      topIfSub: "Rata-rata 5 menit terakhir",
      noIfData: "Belum ada data interface tersedia.",
      recentAuditTitle: "Aktivitas Perubahan Terakhir",
      viewAuditBtn: "Lihat Log Audit",
      noRecentAudit: "Belum ada riwayat aktivitas perubahan.",
    },
    resource: {
      kpiMaxCpu: "Utilisasi CPU Tertinggi",
      kpiBoards: (n) => `${n} modul / slot`,
      kpiMaxMem: "Utilisasi Memori Tertinggi",
      kpiMemSub: "Penggunaan memori OS / VRP",
      kpiMaxTemp: "Suhu Tertinggi",
      kpiSensors: (n) => `${n} sensor suhu`,
      kpiStorage: "Kapasitas CF / Flash",
      kpiStorageSub: (n) => `${n} media penyimpanan terdeteksi`,
      kpiHwStatus: "Kesehatan Perangkat Keras",
      kpiHwAnomalies: (n) => `${n} anomali`,
      kpiHwSub: (fans, psus) => `${fans} kipas · ${psus} catu daya`,
      searchPlaceholder: "Cari slot, sensor, kipas, PSU, atau tabel forwarding…",
      boardsTitle: "Modul / Slot (CPU, Memori & Perangkat Keras)",
      colSlot: "Slot",
      colBoard: "Tipe Board",
      colRoleStatus: "Peran / Status",
      colCpuUsage: "Utilisasi CPU",
      colMemUsage: "Memori (OS / VRP)",
      colFlashSdram: "Flash / SDRAM",
      colLastReset: "Reset Terakhir",
      noBoards: "Data modul / board tidak tersedia.",
      tempTitle: "Sensor Suhu",
      colLocation: "Lokasi",
      colSensorBoard: "Board",
      colTemp: "Suhu",
      colThresholds: "Ambang (Min/Maj/Fat)",
      colState: "Status",
      noTemps: "Tidak ada data sensor suhu.",
      envTitle: "Kipas, Catu Daya & Tegangan",
      colComponent: "Komponen",
      colEnvDetails: "Detail / Kecepatan / Tegangan",
      noEnv: "Tidak ada data kipas, PSU, atau tegangan.",
      storageTitle: "Penyimpanan (CF / Flash) & Chassis",
      colStorageType: "Tipe / Nomor Seri",
      colUsed: "Terpakai",
      colTotal: "Total",
      colFree: "Tersedia",
      noStorage: "Tidak ada data penyimpanan atau chassis.",
      fwdTitle: "Kapasitas Tabel Forwarding",
      colResource: "Sumber Daya",
      colAllocatedTotal: "Dialokasikan / Total",
      colAvailable: "Tersisa",
      noFwd: "Tidak ada data kapasitas tabel forwarding.",
      chassisSlots: (slots, svc) => `Total slot: ${slots} · Layanan: ${svc}`,
    },
    iface: {
      kpiTotal: "Total Interface",
      kpiTotalSub: (phys, logical) => `${phys} fisik · ${logical} logis`,
      kpiOperUp: "Status Operasional Up",
      kpiOperUpSub: "Interface aktif beroperasi",
      kpiAdmDown: "Admin Up · Oper Down",
      kpiAdmDownWarn: "Memerlukan pemeriksaan tautan",
      kpiAdmDownOk: "Seluruh tautan admin up normal",
      kpiErrors: "Penghitung Error",
      kpiErrorsWarn: "Terdeteksi error RX/TX pada interface",
      kpiErrorsOk: "Tidak ada paket error terdeteksi",
      searchPlaceholder: "Cari nama interface, deskripsi, IP, atau VRF…",
      filterPhysOnly: "Hanya port fisik",
      filterUpOnly: "Hanya berstatus up",
      filterSubIf: "Tampilkan sub-interface",
      filterSubIfDisabledTitle: "Sub-interface bukan merupakan port fisik",
      addBtn: "+ Tambah Interface",
      colInterface: "Interface",
      colAdmin: "Admin",
      colOper: "Oper",
      colStatus: "Status",
      colDesc: "Deskripsi",
      colIp: "Alamat IPv4 / IPv6",
      colVrf: "VRF",
      colIpVrf: "Alamat IP / VRF",
      colSpeed: "Kecepatan",
      colMtu: "MTU",
      colSpeedMtu: "Speed / MTU",
      colIn: "Masuk",
      colOut: "Keluar",
      colInPct: "Masuk %",
      colOutPct: "Keluar %",
      colErrDrop: "Err / Drop",
      noMatch: "Tidak ada interface yang sesuai kriteria filter.",
      loadFailed: "Gagal memuat daftar interface.",
      protectedTitle: "Interface manajemen / DCN dilindungi sistem",
      protectedText: "Dilindungi",
      createTitle: "Tambah Interface Baru",
      editTitle: (name) => `Ubah Konfigurasi ${name}`,
      deleteTitle: (name) => `Hapus Interface ${name}`,
      deleteConfirmBody: (name, ips) =>
        ips.length
          ? `Interface ${name} dengan alamat IP ${ips.join(", ")} akan dihapus beserta seluruh konfigurasinya.`
          : `Interface ${name} akan dihapus beserta seluruh konfigurasinya.`,
      kindLabel: "Jenis Interface",
      kindSubIf: "Sub-interface",
      parentLabel: "Interface Induk",
      numberLabel: "Nomor Unit",
      numberPlaceholder: "mis. 100",
      numberHint: "Sub-interface: ID setelah titik. LoopBack: 0–1023. Eth-Trunk: 0–511.",
      descLabel: "Deskripsi",
      descClearHint: "Kosongkan kolom untuk menghapus deskripsi.",
      adminLabel: "Status Administratif",
      adminDefaultOpt: "Default perangkat",
      mtuLabel: "MTU",
      mtuPlaceholder: "Kosongkan untuk nilai default",
      ipv4MainLabel: "IPv4 Utama",
      ipv4MainPlaceholder: "mis. 10.0.0.1/30 (opsional)",
      ipv4MainPlaceholderEdit: "mis. 10.0.0.1/30",
      ipv4MainClearHint: "Kosongkan untuk menghapus IP utama (seluruh IP sekunder harus dihapus terlebih dahulu).",
      ipv4SubLabel: "IPv4 Sekunder",
      ipv4SubPlaceholder: "Satu alamat per baris, mis. 10.0.1.1/30",
      ipv4SubCreateHint: "Opsional. Memerlukan alamat IPv4 utama terlebih dahulu.",
      ipv4SubEditHint: "Tambah, ubah, atau hapus baris. Hanya selisih perubahan yang dikirim ke perangkat.",
      ipv6Label: "IPv6 Global",
      ipv6Placeholder: "Satu alamat per baris, mis. 2001:db8::1/64",
      ipv6CreateHint: "Opsional. Mengaktifkan IPv6 pada interface secara otomatis.",
      ipv6EditHint: "Tambah, ubah, atau hapus alamat unicast global IPv6.",
      ipv6LlLabel: "IPv6 Link-Local",
      ipv6LlCheck: "Aktifkan IPv6 link-local otomatis",
      trunkMemberHint: (trunk) => `Anggota ${trunk}: alamat IP dikonfigurasi pada interface Eth-Trunk induk.`,
      encapSection: "Enkapsulasi",
      encapType: "Jenis Enkapsulasi",
      encapDot1q: "IEEE 802.1Q (vlan-type dot1q)",
      encapQinq: "QinQ Termination",
      encapNone: "Tanpa enkapsulasi",
      encapNoLabel: "VLAN dot1q",
      dot1qVlanLabel: "VLAN ID (dot1q)",
      dot1qPlaceholderCreate: "Kosongkan untuk menyamakan dengan nomor unit",
      dot1qPlaceholderEdit: "1–4094",
      qinqVlanLabel: "Pasangan VLAN QinQ",
      qinqSvlan: "S-VLAN (Outer / PE)",
      qinqCvlan: "C-VLAN (Inner / CE)",
      qinqAddPair: "+ Tambah Pasangan",
      qinqRemovePair: "Hapus pasangan",
      qinqHint: "Masukkan angka 1–4094 atau rentang a-b. Mode rt-protocol hanya mendukung satu pasangan tanpa rentang.",
      qinqOptionsLabel: "Opsi QinQ",
      qinqRtProto: "rt-protocol (BGP/OSPF)",
      qinqArpBcast: "ARP broadcast",
      trunkSection: "Konfigurasi Eth-Trunk",
      trunkMode: "Mode Operasi",
      trunkModeHint: "Penggantian mode umumnya mensyaratkan penghapusan seluruh port anggota terlebih dahulu.",
      trunkHash: "Algoritma Load-Balance",
      trunkMinUp: "Minimum Link Aktif",
      trunkMinUpHint: "Interface trunk akan down apabila jumlah anggota aktif kurang dari batas ini.",
      trunkMaxActive: "Maksimum Link Aktif",
      trunkTimeout: "LACP Timeout",
      trunkPreempt: "LACP Preempt",
      trunkPreemptCheck: "Aktifkan preemption, jeda (detik)",
      trunkMembers: "Anggota Port",
      trunkNoCandidates: "Tidak tersedia port fisik yang memenuhi syarat sebagai anggota.",
      selectedCount: (n) => `${n} interface dipilih`,
      selectAllTitle: "Pilih semua interface yang dapat diubah di daftar ini (Shift+klik untuk rentang)",
      bulkDisableBtn: "Disable (Admin Down)",
      bulkEnableBtn: "Enable (Admin Up)",
      bulkEditBtn: "Ubah Massal…",
      bulkDeleteBtn: "Hapus Terpilih",
      bulkDeleteDisabledTitle: "Port fisik tidak dapat dihapus; pilih hanya sub-interface, LoopBack, atau Eth-Trunk",
      bulkClearBtn: "Batal Pilih",
      bulkEditTitle: (n) => `Ubah Massal ${n} Interface`,
      bulkDisableTitle: (n) => `Nonaktifkan (Admin Down) ${n} Interface`,
      bulkEnableTitle: (n) => `Aktifkan (Admin Up) ${n} Interface`,
      bulkDeleteTitle: (n) => `Hapus ${n} Interface Terpilih`,
      bulkTargetsLabel: "Target Terpilih",
      bulkAdminKeep: "– Biarkan tetap –",
      bulkDescMode: "Deskripsi",
      bulkDescKeep: "– Biarkan tetap –",
      bulkDescSet: "Atur deskripsi baru",
      bulkDescClear: "Hapus deskripsi",
      bulkMtuPlaceholder: "Kosongkan untuk membiarkan MTU tetap",
      bulkDeleteBody: (n) =>
        `${n} interface terpilih akan dihapus dalam satu transaksi NETCONF. Klik Pratinjau & Validasi untuk memeriksa dampak BGP/NQA.`,
    },
    bgp: {
      kpiStatus: "Status Proses BGP",
      kpiActive: "Aktif",
      kpiInactive: "Nonaktif",
      kpiLocalAs: (as) => `Local AS ${as}`,
      kpiRouterId: "Router-ID (_public_)",
      kpiEstablished: "Peer Established",
      kpiVrfCount: "VRF dengan BGP",
      kpiVrfSub: "Instance routing aktif",
      searchPlaceholder: "Cari peer IP (v4/v6), remote AS, deskripsi, atau router-ID…",
      allIp: "Semua Keluarga IP",
      allVrf: "Semua VRF",
      allAf: "Semua AF",
      allState: "Semua Status",
      notEstablished: "Tidak established",
      addBtn: "+ Tambah BGP Peer",
      colPeer: "Peer",
      colRemoteAs: "Remote AS",
      colStateTimer: "Status / Timer",
      colDesc: "Deskripsi",
      colAfPrefix: "AF / Prefix",
      colCounters: "Pesan / Update",
      colPolicyFilter: "Kebijakan & Filter",
      noMatch: "Tidak ada peer BGP yang sesuai kriteria.",
      createTitle: "Tambah BGP Peer Baru",
      editTitle: (addr) => `Ubah BGP Peer ${addr}`,
      deleteTitle: (addr) => `Hapus BGP Peer ${addr}`,
      deleteBody: (addr, remoteAs, vrf, state) =>
        `Peer BGP ${addr} (AS ${remoteAs}, VRF ${vrf}, status ${state}) akan dihapus dari konfigurasi. Jalankan Pratinjau & Validasi terlebih dahulu.`,
      peerAddrLabel: "Alamat Peer",
      peerAddrPlaceholder: "mis. 10.0.0.2 atau 2001:db8::2",
      peerAddrHint: "Alamat IPv4 atau IPv6 unicast global (bukan link-local).",
      remoteAsLabel: "Remote AS",
      remoteAsPlaceholder: "mis. 65001 atau 65000.1",
      afLabel: "Address Family",
      afHint: "Terpilih otomatis sesuai alamat peer; sesuaikan apabila diperlukan.",
      sourceIfLabel: "Interface Sumber",
      sourceIfAuto: "– (Otomatis)",
      sourceIfHint: "Direkomendasikan memakai LoopBack untuk sesi iBGP atau multihop.",
      maxHopLabel: "EBGP Max-Hop",
      maxHopPlaceholder: "Opsional, 1–255",
      optsCommLabel: "Opsi & Atribut Community",
      policySection: "Kebijakan & Filter Rute",
      impPolicyLabel: "Import Route-Policy",
      impPolicyHint: "Kelola definisi policy pada menu Kebijakan Routing.",
      expPolicyLabel: "Export Route-Policy",
      impPfxLabel: "Import Prefix-List",
      expPfxLabel: "Export Prefix-List",
      impAsLabel: "Import AS-Path Filter",
      expAsLabel: "Export AS-Path Filter",
      noneOption: "– Tidak diterapkan –",
    },
    rtpolicy: {
      kpiRp: "Route-Policy",
      kpiRpSub: "Definisi kebijakan BGP & routing",
      kpiPfx: "Prefix List",
      kpiAs: "AS-Path Filter",
      kpiAsSub: "Ekspresi reguler AS_Path",
      kpiCm: "Community Filter",
      kpiCmSub: "Tipe basic & advanced",
      searchPlaceholder: "Cari nama policy, prefix, regex AS-path, atau community…",
      rpTitle: "Route-Policy",
      rpAdd: "+ Tambah Route-Policy",
      colName: "Nama",
      colNodeMode: "Node / Mode",
      colConditions: "Kondisi (if-match)",
      colActions: "Aksi (apply)",
      colMatch: "Hit",
      noRp: "Belum ada route-policy yang dikonfigurasi.",
      pfxTitle: "Prefix List IPv4 & IPv6",
      pfxAdd4: "+ IPv4 Prefix-List",
      pfxAdd6: "+ IPv6 Prefix-List",
      colFamily: "Keluarga IP",
      colRules: "Aturan (Urutan · Mode · Prefix · ge/le)",
      colHits: "Hit (P/D)",
      colDesc: "Deskripsi",
      noPfx: "Belum ada prefix-list yang dikonfigurasi.",
      asTitle: "AS-Path Filter",
      asAdd: "+ Tambah AS-Path Filter",
      colNameId: "Nama / ID",
      colRegexRules: "Aturan Regex",
      noAs: "Belum ada as-path filter.",
      cmTitle: "BGP Community Filter",
      cmAdd: "+ Tambah Community Filter",
      colType: "Tipe",
      colRule: "Aturan",
      noCm: "Belum ada community filter.",
      pfxModalTitle: (edit, fam) => `${edit ? "Ubah" : "Tambah"} IPv${fam} Prefix-List`,
      pfxNameLabel: "Nama Prefix-List",
      pfxRulesSect: "Aturan Prefix List",
      colSeq: "Urutan",
      colAction: "Aksi",
      colPrefixCidr: "Prefix / CIDR",
      addRuleBtn: "+ Tambah Aturan",
      quickLabel: "Templat:",
      quickDefault: (zero) => `+ Rute Default (${zero})`,
      quickPermitAll: "+ Izinkan Semua",
      quickDenyRest: "+ Tolak Sisanya",
      asModalTitle: (edit) => `${edit ? "Ubah" : "Tambah"} AS-Path Filter`,
      asNameLabel: "Nama atau ID",
      asNamePlaceholder: "Nama (mis. AS_CUST) atau angka 1–256",
      asHelperSect: "Templat Ekspresi Reguler AS-Path",
      asRegexCol: "Regex AS-Path",
      asTplPeer: "+ Peer Langsung (^ASN_)",
      asTplOrig: "+ Dari AS Asal (_ASN$)",
      asTplVia: "+ Transit (_ASN_)",
      asTplLocal: "+ Rute Lokal (^$)",
      asTplDenyAll: "+ Tolak Semua (.*)",
      cmModalTitle: (edit) => `${edit ? "Ubah" : "Tambah"} Community Filter`,
      cmNamePlaceholder: "mis. CM_TRANSIT (atau 1–99 basic / 100–199 adv)",
      cmNameHint: "Disarankan menggunakan penamaan berbasis teks (mis. CM_CUST).",
      cmTypeBasic: "Basic — nilai community (aa:nn / no-export)",
      cmTypeAdv: "Advanced — ekspresi reguler",
      cmRulesSect: "Aturan Community Filter",
      insertLabel: "Sisipkan:",
      cmColRegex: "Regex Community",
      cmColValues: "Nilai Community (pisahkan spasi)",
      rpModalTitle: (edit) => `${edit ? "Ubah" : "Tambah"} Route-Policy`,
      rpNameLabel: "Nama Route-Policy",
      nodeLabel: "Node",
      nodeDescPlaceholder: "Deskripsi node (opsional)",
      ifMatchSect: "Kondisi Pencocokan (if-match) — Opsional",
      applySect: "Tindakan (apply) — Opsional",
      addNodeBtn: "+ Tambah Node",
      deleteTitle: (name) => `Hapus ${name}`,
      deleteBody: (kind, name) =>
        `Objek ${kind} "${name}" akan dihapus dari konfigurasi. Jalankan Pratinjau & Validasi untuk memeriksa ketergantungan pada perangkat.`,
      noPfx4Opt: "IPv4: Tidak difilter",
      noPfx6Opt: "IPv6: Tidak difilter",
      noAsOpt: "AS-Path: Tidak difilter",
      noCmOpt: "Community: Tidak difilter",
    },
    route: {
      kpiStatic: "Static Route",
      kpiStaticSub: (act, v4, v6) => `${act} aktif · ${v4} IPv4 / ${v6} IPv6`,
      kpiInactive: "Static Tidak Aktif",
      kpiInactiveWarn: "Jalur cadangan / next-hop tidak terjangkau",
      kpiInactiveOk: "Seluruh static route aktif",
      kpiTrackNqa: "Dengan Track NQA",
      kpiTrackNqaSub: "Dikelola via CLI commit trial",
      kpiRibTotal: "Total Entri RIB",
      staticTitle: "Static Route",
      staticSearchPlaceholder: "Cari prefix (v4/v6), next-hop, interface, deskripsi…",
      addStaticBtn: "+ Tambah Static Route",
      colPrefix: "Prefix",
      colVrf: "VRF",
      colOutIf: "Interface Keluar",
      colNextHop: "Next-Hop",
      colNhIf: "Next-Hop / Interface",
      colPref: "Pref",
      colTag: "Tag",
      colPrefTag: "Pref / Tag",
      colPrefCost: "Pref / Cost",
      colOpts: "Opsi",
      colTrack: "Track NQA",
      colDesc: "Deskripsi",
      colRibStatus: "Status RIB",
      noStatic: "Tidak ada static route yang sesuai filter.",
      statusActive: "Aktif",
      statusInRibInactive: "Di RIB, Tidak Aktif",
      statusNotInRib: "Tidak di RIB",
      ribTitle: "Tabel Routing (RIB IPv4 / IPv6)",
      ribCount: (shown, total, limit) => `${shown} dari ${total} entri${total > limit ? ` (dibatasi ${limit})` : ""}`,
      ribSearchPlaceholder: "Cari prefix/next-hop, atau masukkan IP untuk longest-match…",
      allProtos: "Semua Protokol",
      lpmLabel: "Longest-match",
      colProtocol: "Protokol",
      colCost: "Cost",
      colFlag: "Flag",
      colFlagTag: "Flag / Tag",
      colStatus: "Status",
      colAge: "Umur",
      noRib: "Tidak ada entri routing yang sesuai filter.",
      noRibLpm: (q) => `Tidak ditemukan rute yang mencakup ${q}.`,
      createTitle: "Tambah Static Route",
      editTitle: (pfx) => `Ubah Static Route ${pfx}`,
      deleteTitle: "Hapus Static Route",
      deleteBody: (pfx, via, vrf, track) =>
        `Static route ${pfx} → ${via} pada VRF ${vrf} akan dihapus.${track ? ` Rute ini terikat dengan NQA ${track}; instance NQA tidak ikut terhapus.` : ""} Jalankan Pratinjau & Validasi terlebih dahulu.`,
      destPrefixLabel: "Prefix Tujuan",
      nextHopOnlyOpt: "– (Gunakan next-hop saja)",
      outIfHint: "NULL0 = blackhole. Untuk sub-interface atau Ethernet sebaiknya tentukan next-hop.",
      nhVrfLabel: "VRF Next-Hop",
      nhVrfHint: "Umumnya sama dengan VRF rute. Lintas VRF hanya didukung dari/ke _public_.",
      prefHint: "Nilai lebih kecil memiliki prioritas lebih tinggi (BGP 255, OSPF 10, direct 0).",
      trackNqaLabel: "Track NQA",
      noTrackOpt: "– Tanpa Track NQA –",
      trackNqaHint:
        "Rute ditarik apabila uji NQA gagal. Diterapkan melalui CLI (commit trial) karena track nqa belum diekspos di YANG VRP 8.191.",
    },
    arp: {
      kpiTotal: "Total ARP / ND",
      kpiDynamic: "Dinamis",
      kpiDynamicSub: "Ter-resolve otomatis (ARP/ND)",
      kpiLocalIf: "Interface (Lokal)",
      kpiLocalIfSub: "Alamat IP lokal perangkat",
      kpiStatic: "Statis",
      kpiStaticSub: "Binding manual",
      kpiUnresolved: "Belum Ter-resolve",
      kpiUnresolvedWarn: "Entri incomplete terdeteksi",
      kpiUnresolvedOk: "Seluruh entri ter-resolve",
      searchPlaceholder: "Cari IPv4/IPv6, MAC, atau interface…",
      allTypes: "Semua Tipe",
      unresolvedOnly: "Belum ter-resolve",
      colIfVrf: "Interface / VRF",
      colVlan: "S / C-VLAN",
      colExpire: "Kedaluwarsa (mnt)",
      incompleteBadge: "incomplete",
      noEntries: "Tidak ada entri ARP / ND yang sesuai filter.",
    },
    gw: {
      kpiTotal: "Instance Gateway Check",
      kpiTotalSub: "Total probe NQA",
      kpiUp: "Status Up",
      kpiHealthyPct: (pct) => `${pct}% sehat`,
      kpiDown: "Status Down",
      kpiDownWarn: "Gateway tidak merespons",
      kpiDownOk: "Tidak ada gangguan",
      kpiStopped: "Tidak Berjalan",
      kpiStoppedSub: "Dihentikan / idle",
      kpiWithdrawn: "Rute Ditarik",
      kpiWithdrawnWarn: "Tidak aktif di RIB",
      kpiWithdrawnOk: "Seluruh rute ber-track aktif",
      searchPlaceholder: "Cari nama NQA, IP, interface, atau prefix…",
      allStatus: "Semua Status",
      statusStopped: "Tidak Berjalan",
      addBtn: "+ Tambah Gateway Check",
      colStatus: "Status",
      colTest: "Instance NQA",
      colDestSrc: "Tujuan ← Sumber",
      colInterface: "Interface",
      colParams: "Parameter",
      colLastResult: "Hasil Terakhir",
      colHistory: "Riwayat",
      colTrackedRoutes: "Rute Ber-Track",
      noResultYet: "Belum tersedia",
      startBtn: "Mulai",
      stopBtn: "Hentikan",
      noTests: "Belum ada konfigurasi NQA pada perangkat.",
      noMatch: "Tidak ada gateway check yang sesuai filter.",
      orphanWarningTitle: "Rute men-track instance NQA yang tidak ditemukan:",
      footerNote:
        "Status NQA dan RIB diambil melalui NETCONF. Binding track nqa pada static route dibaca dari CLI (maksimal cache 60 detik atau diperbarui saat Muat Ulang).",
      createTitle: "Tambah Gateway Check (NQA ICMP)",
      deleteTitle: (admin, name) => `Hapus Gateway Check ${admin}/${name}`,
      deleteBody: (admin, name, dest) =>
        `Instance NQA ${admin}/${name}${dest ? ` (tujuan ${dest})` : ""} akan dihapus dari konfigurasi.`,
      deleteTrackedWarn: (routes) => `Peringatan: Instance NQA ini men-track static route ${routes}.`,
      execToast: (admin, name, started) => `NQA ${admin}/${name} ${started ? "mulai dijalankan" : "dihentikan"}.`,
      nqaStartedToast: (admin, name) => `Uji NQA ${admin}/${name} mulai dijalankan.`,
      healthLabels: {
        up: ["Up", "up"],
        down: ["Down", "down"],
        stopped: ["Berhenti", "off"],
        pending: ["Menunggu", "warn"],
      },
      noteMap: {
        "Tidak ada static route yang men-track test ini": "Belum ada static route yang terikat ke probe NQA ini",
        "NQA sukses tetapi ada route yang tidak aktif di RIB (cek next-hop/interface)":
          "Probe NQA sukses namun rute di RIB belum aktif (periksa next-hop/interface)",
        "NQA gagal tetapi route masih aktif (cek test-fails/fail-percent)":
          "Probe NQA gagal namun rute masih aktif (periksa test-fails/fail-percent)",
      },
    },
    nat: {
      kpiInstances: "NAT Instance",
      kpiInstancesSub: "Instance NAT aktif",
      kpiDst: "Destination NAT",
      kpiDstSub: "Aturan nat server",
      kpiSrc: "Source NAT Bind",
      kpiSrcSub: "Binding ACL pada interface",
      kpiSessions: "Sesi NAT Aktif",
      dstTitle: "Destination NAT",
      searchPlaceholder: "Cari instance, IP, port, interface, atau ACL…",
      addDstBtn: "+ Tambah Dst-NAT",
      colInstance: "Instance",
      colModeProto: "Mode / Protokol",
      colGlobal: "Global (Publik)",
      colInside: "Inside (Internal)",
      colVrfOpts: "VRF / Opsi",
      noDst: "Belum ada aturan dst-nat (nat server).",
      noDstMatch: "Tidak ada aturan dst-nat yang sesuai filter.",
      srcTitle: "Source NAT",
      addSrcBtn: "+ Tambah Src-NAT",
      colOutIf: "Interface Keluar",
      colAclRule: "ACL & Aturan",
      colPool: "Address-Group / Pool",
      colPrecedence: "Precedence",
      noSrc: "Belum ada binding src-nat pada interface.",
      noSrcMatch: "Tidak ada binding src-nat yang sesuai filter.",
      instTitle: "NAT Instance & Address-Group",
      colPoolGroup: "Address-Group (Pool)",
      colDstCount: "Jumlah Dst-NAT",
      noInst: "Belum ada NAT instance.",
      footerNote:
        "ATN 910C-G tidak mengekspos modul YANG NAT melalui NETCONF; seluruh pembacaan dan konfigurasi NAT dieksekusi melalui CLI two-stage (commit trial).",
      needInstToast: "Buat NAT instance (Source NAT) terlebih dahulu sebelum menambahkan Destination NAT.",
      dstCreateTitle: "Tambah Destination NAT (nat server)",
      dstDeleteTitle: "Hapus Aturan Destination NAT",
      srcCreateTitle: "Tambah Source NAT (nat bind)",
      srcDeleteTitle: "Cabut Source NAT Binding",
      noIpLabel: "Tanpa IP",
    },
    diag: {
      tools: {
        ping: "Ping",
        tracert: "Traceroute",
        route: "Show Route (RIB)",
        bgp_route: "BGP Routing Table",
      },
      destPlaceholder: "Tujuan: IPv4, IPv6, atau hostname",
      destLookupPlaceholder: "Opsional: IP atau prefix/len (mis. 8.8.8.8 atau 10.0.0.0/24)",
      famTitle: "Pilih keluarga IP (IP/prefix terdeteksi otomatis)",
      globalVrf: "_public_ (Global)",
      runBtn: "Jalankan",
      stopBtn: "Hentikan",
      moreOptions: "Opsi Lanjutan",
      commandLabel: "Perintah CLI:",
      statusReady: "Siap",
      statusRunning: "Berjalan…",
      statusDone: "Selesai",
      statusRejected: "Ditolak",
      statusStopped: "Dihentikan",
      statusFailed: "Gagal",
      defaultOutput: "Hasil eksekusi diagnostik CLI (ping, traceroute, show route, BGP table) akan ditampilkan di sini.",
      copyOutBtn: "Salin Output",
      rangeLabel: "Variasi ukuran paket (-range)",
      abortedLine: "\n[Dihentikan oleh operator; Ctrl+C dikirim ke perangkat]\n",
      rejectedPrefix: "Ditolak: ",
      optLabels: {
        count: "Jumlah paket (-c)",
        size: "Ukuran data, byte (-s)",
        timeout: "Timeout balasan, ms (-t/-w)",
        interval: "Jeda antar paket, ms (-m)",
        ttl: "TTL / Hop limit (-h)",
        first_ttl: "TTL / Hop limit awal (-f)",
        max_ttl: "TTL / Hop limit maksimum (-m)",
        probes: "Probe per hop (-q)",
        port: "Port UDP (-p)",
        source: "IP Sumber (-a)",
        interface: "Interface keluar (-i)",
        source_if: "Interface sumber (-si)",
        nexthop: "Next-hop (-nexthop)",
        tos: "TOS (-tos)",
        dscp: "DSCP (-dscp)",
        p8021: "Prioritas 802.1p (-8021p)",
        tc: "Traffic class (-tc)",
        pad: "Pola pad hex (-p)",
        df: "Don't Fragment (-f)",
        record: "Record route (-r)",
        reply_if: "Tampilkan interface balasan (-ri)",
        systime: "Tampilkan waktu kirim (-system-time)",
        name: "Resolusi hostname (-name)",
        verbose: "Rinci / Verbose",
        quiet: "Ringkas / Quiet (-q)",
        brief: "Ringkas (-brief)",
        detail: "Detail (-detail)",
        debug: "SO_DEBUG (-d)",
        ignore_mtu: "Abaikan MTU interface (ignore-mtu)",
        passroute: "Lewati tabel routing (-passroute)",
        mpls: "Tampilkan label MPLS (-v)",
        protocol: "Protokol (protocol)",
        longer_match: "Longest-prefix children (longer-match)",
        longer_prefixes: "Sub-prefix lebih spesifik (longer-prefixes)",
        statistics: "Statistik tabel (statistics)",
        peer: "Filter Peer BGP (peer)",
        peer_dir: "Arah rute peer",
      },
      optHints: {
        source: "default IP interface keluar",
        pad: "maks 8 digit hex, mis. f2",
        longer_match: "perlu format prefix/mask, mis. 10.0.0.0/24",
        longer_prefixes: "perlu format prefix/mask, mis. 111.68.24.0/24",
        statistics: "ringkasan jumlah entri (tanpa filter lain)",
        peer: "opsional: IP peer BGP",
      },
    },
    audit: {
      searchPlaceholder: "Cari ringkasan, perintah, atau pesan error…",
      allEvents: "Semua Kejadian",
      allPaths: "Semua Jalur",
      countLabel: (shown, total) => `${shown} dari ${total} entri`,
      colTime: "Waktu",
      colEvent: "Kejadian",
      colPath: "Jalur",
      colSummary: "Ringkasan",
      colHost: "Host",
      noMatch: "Tidak ada entri audit yang sesuai filter.",
    },
  },
  en: {
    common: {
      loading: "Loading…",
      loadingEllipsis: "Loading",
      refresh: "Refresh",
      close: "Close",
      cancel: "Cancel",
      save: "Save",
      apply: "Apply",
      edit: "Edit",
      delete: "Delete",
      remove: "Unbind",
      add: "Add",
      test: "Test",
      select: "Select",
      active: "Active",
      inactive: "Inactive",
      all: "All",
      none: "None",
      optional: "Optional",
      automatic: "Automatic",
      enabled: "Enabled",
      disabled: "Disabled",
      protectedLabel: "Protected",
      ping: "Ping",
      copy: "Copy",
      clear: "Clear",
      detail: "Details",
      normal: "Normal",
      dataPrefix: "Updated:",
      noMatchingData: "No matching records found.",
      failedToLoad: "Failed to load data.",
      clipboardCopied: (what) => `${what} copied to clipboard.`,
      clipboardFailed: "Failed to copy to clipboard.",
    },
    pages: {
      groups: { monitoring: "Monitoring", tools: "Diagnostics", compliance: "Compliance" },
      items: {
        home: "Overview",
        resource: "System Resources",
        if: "Interfaces",
        bgp: "BGP Sessions",
        rtpolicy: "Routing Policy",
        route: "Routing Table",
        arp: "ARP / Neighbor Discovery",
        gw: "Gateway SLA (NQA)",
        nat: "NAT",
        diag: "CLI Diagnostics",
        audit: "Audit Log",
      },
      brandSub: "Huawei VRP · NETCONF",
      shortcutPre: "Press",
      shortcutPost: "to search",
      collapseTitle: "Collapse / expand sidebar",
      pendingBadge: "Pending",
      downBadgeSuffix: "down",
      offBadgeSuffix: "down",
    },
    topbar: {
      selectRouterTitle: "Select active router",
      loadingDeviceInfo: "Loading device details…",
      manageRouters: "Manage Routers",
      manageRoutersTitle: "Manage multi-router inventory",
      connectedTitle: "Connected to device",
      errorTitle: (err) => `Connectivity / data error: ${err}`,
      updatedJustNow: "Updated just now",
      updatedAgo: (sec) => `Updated ${sec}s ago`,
      autoCycle: (sec) => `auto ${sec}s`,
      autoLabel: "Auto",
      autoTitle: "Automatically refresh telemetry every 30 seconds",
      saveStartup: "Save Startup",
      saveStartupUnsavedTitle: (file) => `Unsaved configuration changes pending for ${file}`,
      saveStartupSyncedTitle: (file) => `Startup configuration (${file}) is in sync`,
      themeTitle: "Switch color theme (light / dark)",
      langTitle: "Switch display language (EN / ID)",
      metaHost: "Host",
      metaModel: "Model",
      metaVersion: "Version",
      metaPatch: "Patch",
      metaUptime: "Uptime",
      metaLocation: "Location",
      metaEsn: "ESN",
    },
    pending: {
      title: "Change Control · Pending Confirmation:",
      rollbackNote: "Device will automatically roll back changes if not confirmed within",
      seconds: (n) => `${n}s`,
      confirmBtn: "Confirm Commit",
      cancelBtn: "Abort (Rollback)",
      payloadSummary: "Staged configuration payload",
      confirmedMsg: (sum) => `Commit permanently confirmed: "${sum}".`,
      cancelledMsg: (sum) => `Changes aborted and rolled back: "${sum}".`,
      expiredMsg: (sum) => `Confirmation timeout reached: "${sum}" was automatically rolled back by device.`,
    },
    drawer: {
      testingMsg: "Validating candidate configuration on device (dry-run without commit)…",
      validatedMsg: (sum) => `${sum} — Candidate validation succeeded (not yet committed).`,
      warningsTitle: "Operational Warnings",
      cliPathMsg: (sec) =>
        `Execution path: Two-stage CLI (commit trial ${sec}s; automatic rollback unless confirmed).`,
      cliCommandsSummary: "CLI Command Sequence",
      cliDiffSummary: "Candidate Configuration Diff",
      netconfPayloadSummary: "NETCONF edit-config Payload",
      previewValidateBtn: "Preview & Validate",
      applyConfirmedBtn: "Apply (Confirmed-Commit)",
      applyTrialBtn: "Apply (Commit Trial)",
      deleteConfirmedBtn: "Delete (Confirmed-Commit)",
    },
    routers: {
      modalTitle: "Multi-Router Inventory Management",
      colRouter: "Device",
      colStatus: "Status",
      statusPending: "Pending",
      statusError: "Error",
      statusConnected: "Connected",
      statusIdle: "Idle",
      addSection: "Register New Router",
      editSection: (name) => `Edit Router: ${name}`,
      nameLabel: "Device Name",
      namePlaceholder: "e.g. ATN-POP-JKT",
      hostLabel: "NETCONF Host / IP",
      hostPlaceholder: "e.g. 10.1.1.202",
      netconfPortLabel: "NETCONF Port",
      cliPortLabel: "SSH CLI Port",
      userLabel: "Username",
      keyLabel: "SSH Private Key",
      keyPlaceholder: "~/.ssh/id_rsa_netconf (leave blank to use password)",
      passwordLabelCreate: "Password (Optional)",
      passwordLabelEdit: "New Password (Optional)",
      passwordPlaceholder: "Leave empty to keep existing SSH key / password",
      sshOptionsLabel: "SSH Options",
      legacyRsaLabel: "Legacy ssh-rsa SHA1 (VRP 8)",
      hostkeyVerifyLabel: "Verify SSH known_hosts",
      saveChangesBtn: "Save Changes",
      addRouterBtn: "+ Add Router",
      cancelEditBtn: "Cancel Edit",
      testingConnection: "Testing NETCONF connectivity to router…",
      connectedInfo: (name, model, ver) => `Connected to ${name} (${model}, ${ver}).`,
      deletedToast: "Router removed from inventory.",
      updatedToast: (name) => `Router ${name} updated.`,
      addedToast: (name) => `Router ${name} added to inventory.`,
    },
    saveStartup: {
      modalTitle: "Save Configuration to Startup",
      checkingDiff: "Comparing running configuration against startup file…",
      loadFailed: (err) => `Failed to inspect startup configuration: ${err}`,
      startupFileLabel: "Startup File",
      lastSavedLabel: "Last Saved",
      unsavedSummary: (count) => `Unsaved changes (${count} lines)`,
      syncedMsg: "Running configuration is fully synchronized with startup file.",
      pendingBlockedMsg: "Pending unconfirmed commit exists; confirm or roll back before saving to startup.",
      savingMsg: "Writing running configuration to device startup storage…",
      savedToast: (file) => `Configuration saved to ${file}.`,
      saveBtn: "Save to Startup",
      bytesUnit: "bytes",
    },
    alerts: {
      ifOperDown: (name, oper) => `Interface ${name} is admin up but operationally ${oper}`,
      bgpDown: (addr, info, state) => `BGP peer ${addr} (${info}) is ${state}`,
      nqaDown: (name, dest) => `Gateway NQA probe ${name} DOWN (${dest})`,
      nqaStopped: (name) => `NQA probe ${name} is stopped`,
      staticInactive: (prefix) => `Static route ${prefix} is inactive in RIB`,
      ifErrors: (name) => `Interface ${name} recorded packet errors`,
      arpIncomplete: (famLabel, ip) => `${famLabel} entry ${ip} is unresolved`,
      cpuHigh: (slot, pct) => `High CPU utilization on Slot ${slot}: ${pct}%`,
      memHigh: (slot, pct) => `High memory utilization on Slot ${slot}: ${pct}%`,
      hwAbnormal: (count) => `${count} hardware sensors (thermal/fan/PSU/voltage) abnormal`,
      cfgUnsaved: (file) => `Running configuration has unsaved changes for ${file}`,
      cfgUnsavedSub: "Click Save Startup in the top bar to persist configuration",
      pendingCommit: (sum) => `Pending confirmation: ${sum}`,
    },
    home: {
      routerFleet: (count) => `Routers (${count}):`,
      manageShort: "+ Manage",
      kvDevice: "Hardware Model",
      kvNetconfAddr: "NETCONF Endpoint",
      kvVrpVersion: "VRP Version",
      kvPatch: "Patch Version",
      kvEsn: "Serial (ESN)",
      kvUptime: "System Uptime",
      kvLocation: "Location",
      kpiCpuMem: "CPU / Memory",
      kpiResSub: (temp, storage) =>
        temp != null ? `Max temp ${temp}°C · Storage ${storage ?? "–"}%` : "System resources",
      kpiResFallback: "System resources",
      kpiIfUp: "Interfaces Up",
      kpiPhysPorts: (n) => `${n} physical ports`,
      kpiBgpEst: "BGP Established",
      kpiGwCheck: "Gateway Probes",
      kpiGwSub: "NQA tests up",
      kpiStaticActive: "Active Static Routes",
      kpiStaticSub: "Including NQA-tracked routes",
      kpiArpNd: "ARP / ND Entries",
      kpiArpUnresolved: (n) => `${n} unresolved`,
      attentionTitle: "Alerts & Anomalies",
      attentionCount: (n) => `${n} items`,
      allHealthy: "All monitored subsystems are healthy.",
      topIfTitle: "Top Interface Utilization",
      topIfSub: "5-minute average",
      noIfData: "No interface telemetry available.",
      recentAuditTitle: "Recent Configuration Activity",
      viewAuditBtn: "View Audit Log",
      noRecentAudit: "No recent change events recorded.",
    },
    resource: {
      kpiMaxCpu: "Peak CPU Usage",
      kpiBoards: (n) => `${n} boards / slots`,
      kpiMaxMem: "Peak Memory Usage",
      kpiMemSub: "OS / VRP memory allocation",
      kpiMaxTemp: "Peak Temperature",
      kpiSensors: (n) => `${n} thermal sensors`,
      kpiStorage: "CF / Flash Usage",
      kpiStorageSub: (n) => `${n} storage devices`,
      kpiHwStatus: "Hardware Health",
      kpiHwAnomalies: (n) => `${n} anomalies`,
      kpiHwSub: (fans, psus) => `${fans} fans · ${psus} PSUs`,
      searchPlaceholder: "Search slots, sensors, fans, PSUs, forwarding tables…",
      boardsTitle: "Boards / Slots (CPU, Memory & Hardware)",
      colSlot: "Slot",
      colBoard: "Board Model",
      colRoleStatus: "Role / Status",
      colCpuUsage: "CPU Usage",
      colMemUsage: "Memory (OS / VRP)",
      colFlashSdram: "Flash / SDRAM",
      colLastReset: "Last Reset",
      noBoards: "No board telemetry available.",
      tempTitle: "Thermal Sensors",
      colLocation: "Location",
      colSensorBoard: "Board",
      colTemp: "Temperature",
      colThresholds: "Thresholds (Min/Maj/Fat)",
      colState: "State",
      noTemps: "No thermal sensors reported.",
      envTitle: "Fans, Power Supplies & Voltages",
      colComponent: "Component",
      colEnvDetails: "Details / Speed / Voltage",
      noEnv: "No fan, PSU, or voltage data available.",
      storageTitle: "Storage (CF / Flash) & Chassis",
      colStorageType: "Type / Serial",
      colUsed: "Used",
      colTotal: "Total",
      colFree: "Free",
      noStorage: "No storage or chassis entries.",
      fwdTitle: "Forwarding Table Capacity",
      colResource: "Resource",
      colAllocatedTotal: "Allocated / Total",
      colAvailable: "Available",
      noFwd: "No forwarding table resource data.",
      chassisSlots: (slots, svc) => `Total slots: ${slots} · Service: ${svc}`,
    },
    iface: {
      kpiTotal: "Total Interfaces",
      kpiTotalSub: (phys, logical) => `${phys} physical · ${logical} logical`,
      kpiOperUp: "Operational Up",
      kpiOperUpSub: "Active links",
      kpiAdmDown: "Admin Up · Oper Down",
      kpiAdmDownWarn: "Link diagnostics required",
      kpiAdmDownOk: "All admin-up links operational",
      kpiErrors: "Error Counters",
      kpiErrorsWarn: "RX/TX errors detected",
      kpiErrorsOk: "Zero interface errors",
      searchPlaceholder: "Filter by name, description, IP, VRF…",
      filterPhysOnly: "Physical ports only",
      filterUpOnly: "Operational up only",
      filterSubIf: "Sub-interfaces",
      filterSubIfDisabledTitle: "Sub-interfaces are logical ports",
      addBtn: "+ Add Interface",
      colInterface: "Interface",
      colAdmin: "Admin",
      colOper: "Oper",
      colStatus: "Status",
      colDesc: "Description",
      colIp: "IPv4 / IPv6",
      colVrf: "VRF",
      colIpVrf: "IP / VRF",
      colSpeed: "Speed",
      colMtu: "MTU",
      colSpeedMtu: "Speed / MTU",
      colIn: "In",
      colOut: "Out",
      colInPct: "In %",
      colOutPct: "Out %",
      colErrDrop: "Err / Drop",
      noMatch: "No interfaces match the current filter.",
      loadFailed: "Failed to load interface data.",
      protectedTitle: "Management / DCN path locked by policy",
      protectedText: "Locked",
      createTitle: "Create Interface",
      editTitle: (name) => `Edit ${name}`,
      deleteTitle: (name) => `Delete ${name}`,
      deleteConfirmBody: (name, ips) =>
        ips.length
          ? `Interface ${name} with IP ${ips.join(", ")} and its entire configuration will be deleted.`
          : `Interface ${name} and its entire configuration will be deleted.`,
      kindLabel: "Interface Type",
      kindSubIf: "Sub-interface",
      parentLabel: "Parent Port",
      numberLabel: "Unit Number",
      numberPlaceholder: "e.g. 100",
      numberHint: "Sub-interface: unit ID after dot. LoopBack: 0–1023. Eth-Trunk: 0–511.",
      descLabel: "Description",
      descClearHint: "Leave blank to remove description.",
      adminLabel: "Admin Status",
      adminDefaultOpt: "Device default",
      mtuLabel: "MTU",
      mtuPlaceholder: "Blank = device default",
      ipv4MainLabel: "Primary IPv4",
      ipv4MainPlaceholder: "e.g. 10.0.0.1/30 (optional)",
      ipv4MainPlaceholderEdit: "e.g. 10.0.0.1/30",
      ipv4MainClearHint: "Clear to remove primary IP (secondary addresses must be removed as well).",
      ipv4SubLabel: "Secondary IPv4",
      ipv4SubPlaceholder: "One address per line, e.g. 10.0.1.1/30",
      ipv4SubCreateHint: "Optional. Requires a primary IPv4 address.",
      ipv4SubEditHint: "Add, modify, or remove lines. Only incremental deltas are pushed.",
      ipv6Label: "Global IPv6",
      ipv6Placeholder: "One address per line, e.g. 2001:db8::1/64",
      ipv6CreateHint: "Optional. Automatically enables IPv6 on the interface.",
      ipv6EditHint: "Add, modify, or remove global IPv6 unicast addresses.",
      ipv6LlLabel: "IPv6 Link-Local",
      ipv6LlCheck: "Auto link-local (enable IPv6 on interface)",
      trunkMemberHint: (trunk) => `Member of ${trunk}: IP addresses are managed on the parent Eth-Trunk.`,
      encapSection: "Encapsulation",
      encapType: "Encapsulation Mode",
      encapDot1q: "IEEE 802.1Q (vlan-type dot1q)",
      encapQinq: "QinQ Termination",
      encapNone: "Untagged / None",
      encapNoLabel: "dot1q VLAN",
      dot1qVlanLabel: "dot1q VLAN ID",
      dot1qPlaceholderCreate: "Blank = match unit number",
      dot1qPlaceholderEdit: "1–4094",
      qinqVlanLabel: "QinQ VLAN Pairs",
      qinqSvlan: "S-VLAN (Outer / PE)",
      qinqCvlan: "C-VLAN (Inner / CE)",
      qinqAddPair: "+ Add Pair",
      qinqRemovePair: "Remove pair",
      qinqHint: "Enter 1–4094 or range a-b. Mode rt-protocol permits only a single discrete pair.",
      qinqOptionsLabel: "QinQ Options",
      qinqRtProto: "rt-protocol (BGP/OSPF)",
      qinqArpBcast: "ARP broadcast",
      trunkSection: "Eth-Trunk",
      trunkMode: "Aggregation Mode",
      trunkModeHint: "Changing mode typically requires detaching all member ports first.",
      trunkHash: "Load-Balance Hash",
      trunkMinUp: "Minimum Up Links",
      trunkMinUpHint: "Trunk transitions down when active members fall below this threshold.",
      trunkMaxActive: "Max Active Links",
      trunkTimeout: "LACP Timeout",
      trunkPreempt: "LACP Preemption",
      trunkPreemptCheck: "Enable preemption, delay (sec)",
      trunkMembers: "Member Ports",
      trunkNoCandidates: "No eligible physical ports available.",
      selectedCount: (n) => `${n} selected`,
      selectAllTitle: "Select all editable interfaces in current view (Shift+click for range)",
      bulkDisableBtn: "Disable (Admin Down)",
      bulkEnableBtn: "Enable (Admin Up)",
      bulkEditBtn: "Bulk Edit…",
      bulkDeleteBtn: "Delete Selected",
      bulkDeleteDisabledTitle: "Physical ports cannot be deleted; select only sub-interfaces, LoopBacks, or Eth-Trunks",
      bulkClearBtn: "Clear",
      bulkEditTitle: (n) => `Bulk Edit ${n} Interfaces`,
      bulkDisableTitle: (n) => `Disable (Admin Down) ${n} Interfaces`,
      bulkEnableTitle: (n) => `Enable (Admin Up) ${n} Interfaces`,
      bulkDeleteTitle: (n) => `Delete ${n} Selected Interfaces`,
      bulkTargetsLabel: "Selected Targets",
      bulkAdminKeep: "– Keep unchanged –",
      bulkDescMode: "Description",
      bulkDescKeep: "– Keep unchanged –",
      bulkDescSet: "Set new description",
      bulkDescClear: "Clear description",
      bulkMtuPlaceholder: "Leave blank to keep existing MTU",
      bulkDeleteBody: (n) =>
        `${n} selected interfaces will be deleted in a single NETCONF transaction. Click Preview & Validate to verify BGP/NQA impact.`,
    },
    bgp: {
      kpiStatus: "BGP Status",
      kpiActive: "Enabled",
      kpiInactive: "Disabled",
      kpiLocalAs: (as) => `Local AS ${as}`,
      kpiRouterId: "Router-ID (_public_)",
      kpiEstablished: "Peers Established",
      kpiVrfCount: "BGP VRFs",
      kpiVrfSub: "Active routing instances",
      searchPlaceholder: "Search peer IP (v4/v6), remote AS, description, router-ID…",
      allIp: "All IP Families",
      allVrf: "All VRFs",
      allAf: "All AFs",
      allState: "All States",
      notEstablished: "Not established",
      addBtn: "+ Add BGP Peer",
      colPeer: "Peer",
      colRemoteAs: "Remote AS",
      colStateTimer: "State / Timer",
      colDesc: "Description",
      colAfPrefix: "AF / Prefix",
      colCounters: "Msg / Update",
      colPolicyFilter: "Policy & Filters",
      noMatch: "No matching BGP peers found.",
      createTitle: "Add BGP Peer",
      editTitle: (addr) => `Edit BGP Peer ${addr}`,
      deleteTitle: (addr) => `Delete BGP Peer ${addr}`,
      deleteBody: (addr, remoteAs, vrf, state) =>
        `BGP peer ${addr} (AS ${remoteAs}, VRF ${vrf}, state ${state}) will be removed from configuration. Click Preview & Validate to verify impact first.`,
      peerAddrLabel: "Peer Address",
      peerAddrPlaceholder: "e.g. 10.0.0.2 or 2001:db8::2",
      peerAddrHint: "Global unicast IPv4 or IPv6 address (non link-local).",
      remoteAsLabel: "Remote AS",
      remoteAsPlaceholder: "e.g. 65001 or 65000.1",
      afLabel: "Address Family",
      afHint: "Auto-detected from peer address family; override if needed.",
      sourceIfLabel: "Update Source",
      sourceIfAuto: "– (Automatic)",
      sourceIfHint: "LoopBack recommended for iBGP and multihop sessions.",
      maxHopLabel: "EBGP Max-Hop",
      maxHopPlaceholder: "Optional, 1–255",
      optsCommLabel: "Session Options & Communities",
      policySection: "Route Policies & Filters",
      impPolicyLabel: "Import Route-Policy",
      impPolicyHint: "Create reusable policies in the Routing Policy view.",
      expPolicyLabel: "Export Route-Policy",
      impPfxLabel: "Import Prefix-List",
      expPfxLabel: "Export Prefix-List",
      impAsLabel: "Import AS-Path Filter",
      expAsLabel: "Export AS-Path Filter",
      noneOption: "– None –",
    },
    rtpolicy: {
      kpiRp: "Route-Policy",
      kpiRpSub: "BGP & routing policy definitions",
      kpiPfx: "Prefix Lists",
      kpiAs: "AS-Path Filters",
      kpiAsSub: "AS_Path regex filters",
      kpiCm: "Community Filters",
      kpiCmSub: "Basic & advanced rules",
      searchPlaceholder: "Search policy names, prefixes, AS-path regex, communities…",
      rpTitle: "Route-Policy",
      rpAdd: "+ Add Route-Policy",
      colName: "Name",
      colNodeMode: "Node / Mode",
      colConditions: "Conditions (if-match)",
      colActions: "Actions (apply)",
      colMatch: "Hits",
      noRp: "No route-policy configured.",
      pfxTitle: "IPv4 & IPv6 Prefix Lists",
      pfxAdd4: "+ IPv4 Prefix-List",
      pfxAdd6: "+ IPv6 Prefix-List",
      colFamily: "Family",
      colRules: "Entries (Seq · Mode · Prefix · ge/le)",
      colHits: "Hits (P/D)",
      colDesc: "Description",
      noPfx: "No prefix-list configured.",
      asTitle: "AS-Path Filters",
      asAdd: "+ Add AS-Path Filter",
      colNameId: "Name / ID",
      colRegexRules: "Regex Rules",
      noAs: "No AS-path filter configured.",
      cmTitle: "BGP Community Filters",
      cmAdd: "+ Add Community Filter",
      colType: "Type",
      colRule: "Rules",
      noCm: "No community filter configured.",
      pfxModalTitle: (edit, fam) => `${edit ? "Edit" : "Create"} IPv${fam} Prefix-List`,
      pfxNameLabel: "Prefix-List Name",
      pfxRulesSect: "Prefix List Entries",
      colSeq: "Seq",
      colAction: "Action",
      colPrefixCidr: "Prefix / CIDR",
      addRuleBtn: "+ Add Entry",
      quickLabel: "Presets:",
      quickDefault: (zero) => `+ Default (${zero})`,
      quickPermitAll: "+ Permit Any",
      quickDenyRest: "+ Deny Remaining",
      asModalTitle: (edit) => `${edit ? "Edit" : "Create"} AS-Path Filter`,
      asNameLabel: "Name or ID",
      asNamePlaceholder: "Name (e.g. AS_CUST) or ID 1–256",
      asHelperSect: "AS-Path Regex Builder",
      asRegexCol: "AS-Path Regex",
      asTplPeer: "+ Direct Peer (^ASN_)",
      asTplOrig: "+ Originating AS (_ASN$)",
      asTplVia: "+ Transit (_ASN_)",
      asTplLocal: "+ Local Routes (^$)",
      asTplDenyAll: "+ Deny All (.*)",
      cmModalTitle: (edit) => `${edit ? "Edit" : "Create"} Community Filter`,
      cmNamePlaceholder: "e.g. CM_TRANSIT (or 1–99 basic / 100–199 adv)",
      cmNameHint: "Named filters (e.g. CM_CUST) are recommended.",
      cmTypeBasic: "Basic — community values (aa:nn / no-export)",
      cmTypeAdv: "Advanced — regular expression",
      cmRulesSect: "Community Filter Entries",
      insertLabel: "Insert:",
      cmColRegex: "Community Regex",
      cmColValues: "Community Values (space-separated)",
      rpModalTitle: (edit) => `${edit ? "Edit" : "Create"} Route-Policy`,
      rpNameLabel: "Route-Policy Name",
      nodeLabel: "Node",
      nodeDescPlaceholder: "Node description (optional)",
      ifMatchSect: "Match Conditions (if-match) — Optional",
      applySect: "Actions (apply) — Optional",
      addNodeBtn: "+ Add Node",
      deleteTitle: (name) => `Delete ${name}`,
      deleteBody: (kind, name) =>
        `Object ${kind} "${name}" will be removed from configuration. Click Preview & Validate to verify dependencies on device.`,
      noPfx4Opt: "IPv4: Not filtered",
      noPfx6Opt: "IPv6: Not filtered",
      noAsOpt: "AS-Path: Not filtered",
      noCmOpt: "Community: Not filtered",
    },
    route: {
      kpiStatic: "Static Routes",
      kpiStaticSub: (act, v4, v6) => `${act} active · ${v4} IPv4 / ${v6} IPv6`,
      kpiInactive: "Inactive Static",
      kpiInactiveWarn: "Standby / unreachable next-hop",
      kpiInactiveOk: "All static routes active",
      kpiTrackNqa: "NQA-Tracked",
      kpiTrackNqaSub: "Managed via CLI commit trial",
      kpiRibTotal: "Total RIB Entries",
      staticTitle: "Static Routes",
      staticSearchPlaceholder: "Filter prefix (v4/v6), next-hop, interface, description…",
      addStaticBtn: "+ Add Static Route",
      colPrefix: "Prefix",
      colVrf: "VRF",
      colOutIf: "Egress Interface",
      colNextHop: "Next-Hop",
      colNhIf: "Next-Hop / Interface",
      colPref: "Pref",
      colTag: "Tag",
      colPrefTag: "Pref / Tag",
      colPrefCost: "Pref / Cost",
      colOpts: "Flags",
      colTrack: "NQA Track",
      colDesc: "Description",
      colRibStatus: "RIB Status",
      noStatic: "No matching static routes.",
      statusActive: "Active",
      statusInRibInactive: "In RIB, Inactive",
      statusNotInRib: "Not in RIB",
      ribTitle: "Routing Table (IPv4 / IPv6 RIB)",
      ribCount: (shown, total, limit) => `${shown} of ${total} routes${total > limit ? ` (capped at ${limit})` : ""}`,
      ribSearchPlaceholder: "Filter prefix/next-hop, or enter IP for longest-match…",
      allProtos: "All Protocols",
      lpmLabel: "Longest-match",
      colProtocol: "Protocol",
      colCost: "Cost",
      colFlag: "Flags",
      colFlagTag: "Flags / Tag",
      colStatus: "Status",
      colAge: "Age",
      noRib: "No matching routes.",
      noRibLpm: (q) => `No route matches ${q}.`,
      createTitle: "Add Static Route",
      editTitle: (pfx) => `Edit Static Route ${pfx}`,
      deleteTitle: "Delete Static Route",
      deleteBody: (pfx, via, vrf, track) =>
        `Static route ${pfx} → ${via} in VRF ${vrf} will be deleted.${track ? ` Tracked NQA probe ${track} will remain configured.` : ""} Click Preview & Validate first.`,
      destPrefixLabel: "Destination Prefix",
      nextHopOnlyOpt: "– (Next-hop lookup only)",
      outIfHint: "NULL0 = blackhole. Specify next-hop alongside Ethernet or sub-interfaces.",
      nhVrfLabel: "Next-Hop VRF",
      nhVrfHint: "Typically matches route VRF. Inter-VRF leaks require _public_.",
      prefHint: "Lower value wins. Defaults: BGP 255, OSPF 10, direct 0.",
      trackNqaLabel: "Track NQA",
      noTrackOpt: "– Untracked –",
      trackNqaHint:
        "Route is withdrawn when NQA fails. Pushed via CLI (commit trial) since track nqa is unavailable in VRP 8.191 YANG.",
    },
    arp: {
      kpiTotal: "Total ARP / ND",
      kpiDynamic: "Dynamic",
      kpiDynamicSub: "Dynamically resolved (ARP/ND)",
      kpiLocalIf: "Local Interface",
      kpiLocalIfSub: "Device interface IPs",
      kpiStatic: "Static",
      kpiStaticSub: "Manual bindings",
      kpiUnresolved: "Unresolved",
      kpiUnresolvedWarn: "Incomplete ARP/ND entries",
      kpiUnresolvedOk: "All entries resolved",
      searchPlaceholder: "Search IPv4/IPv6, MAC, interface…",
      allTypes: "All Types",
      unresolvedOnly: "Unresolved only",
      colIfVrf: "Interface / VRF",
      colVlan: "S / C-VLAN",
      colExpire: "Expire (min)",
      incompleteBadge: "incomplete",
      noEntries: "No matching ARP / ND entries.",
    },
    gw: {
      kpiTotal: "Gateway Probes",
      kpiTotalSub: "Total NQA instances",
      kpiUp: "Probes Up",
      kpiHealthyPct: (pct) => `${pct}% healthy`,
      kpiDown: "Probes Down",
      kpiDownWarn: "Unreachable gateway detected",
      kpiDownOk: "No probe failures",
      kpiStopped: "Stopped",
      kpiStoppedSub: "Scheduled stop / idle",
      kpiWithdrawn: "Routes Withdrawn",
      kpiWithdrawnWarn: "Inactive in RIB",
      kpiWithdrawnOk: "All tracked routes active",
      searchPlaceholder: "Search probe name, IP, interface, prefix…",
      allStatus: "All Statuses",
      statusStopped: "Stopped",
      addBtn: "+ Add Gateway Probe",
      colStatus: "Health",
      colTest: "NQA Instance",
      colDestSrc: "Target ← Source",
      colInterface: "Interface",
      colParams: "Parameters",
      colLastResult: "Last Result",
      colHistory: "History",
      colTrackedRoutes: "Tracked Routes",
      noResultYet: "No results yet",
      startBtn: "Start",
      stopBtn: "Stop",
      noTests: "No NQA tests configured on device.",
      noMatch: "No matching gateway probes.",
      orphanWarningTitle: "Static routes tracking non-existent NQA probes:",
      footerNote:
        "NQA telemetry and RIB states are collected via NETCONF. Static route track nqa bindings are parsed from CLI (refreshed every 60s or on demand).",
      createTitle: "Create Gateway Probe (NQA ICMP)",
      deleteTitle: (admin, name) => `Delete Gateway Probe ${admin}/${name}`,
      deleteBody: (admin, name, dest) =>
        `NQA instance ${admin}/${name}${dest ? ` (target ${dest})` : ""} will be removed from configuration.`,
      deleteTrackedWarn: (routes) => `Warning: This NQA probe is currently tracked by static routes: ${routes}.`,
      execToast: (admin, name, started) => `NQA ${admin}/${name} ${started ? "started" : "stopped"}.`,
      nqaStartedToast: (admin, name) => `NQA probe ${admin}/${name} started.`,
      healthLabels: {
        up: ["Up", "up"],
        down: ["Down", "down"],
        stopped: ["Stopped", "off"],
        pending: ["Pending", "warn"],
      },
      noteMap: {
        "Tidak ada static route yang men-track test ini": "No static route is tracking this NQA probe",
        "NQA sukses tetapi ada route yang tidak aktif di RIB (cek next-hop/interface)":
          "NQA probe succeeded, but tracked route(s) are inactive in RIB (verify next-hop/interface)",
        "NQA gagal tetapi route masih aktif (cek test-fails/fail-percent)":
          "NQA probe failed, but tracked route(s) remain active (verify test-fails/fail-percent)",
      },
    },
    nat: {
      kpiInstances: "NAT Instances",
      kpiInstancesSub: "Active NAT instances",
      kpiDst: "Destination NAT",
      kpiDstSub: "nat server rules",
      kpiSrc: "Source NAT Binds",
      kpiSrcSub: "Interface ACL bindings",
      kpiSessions: "Active NAT Sessions",
      dstTitle: "Destination NAT",
      searchPlaceholder: "Filter instance, IP, port, interface, ACL…",
      addDstBtn: "+ Add Dst-NAT",
      colInstance: "Instance",
      colModeProto: "Mode / Protocol",
      colGlobal: "Global (External)",
      colInside: "Inside (Internal)",
      colVrfOpts: "VRF / Options",
      noDst: "No destination NAT (nat server) rules configured.",
      noDstMatch: "No matching destination NAT rules.",
      srcTitle: "Source NAT",
      addSrcBtn: "+ Add Src-NAT",
      colOutIf: "Egress Interface",
      colAclRule: "ACL & Rules",
      colPool: "Address Group / Pool",
      colPrecedence: "Precedence",
      noSrc: "No source NAT interface bindings configured.",
      noSrcMatch: "No matching source NAT bindings.",
      instTitle: "NAT Instances & Address Groups",
      colPoolGroup: "Address Group (Pool)",
      colDstCount: "Dst-NAT Rules",
      noInst: "No NAT instances found.",
      footerNote:
        "ATN 910C-G does not expose NAT YANG modules over NETCONF; NAT inspection and changes operate via two-stage CLI (commit trial).",
      needInstToast: "Create a NAT instance (Source NAT) before adding Destination NAT rules.",
      dstCreateTitle: "Add Destination NAT (nat server)",
      dstDeleteTitle: "Delete Destination NAT Rule",
      srcCreateTitle: "Add Source NAT (nat bind)",
      srcDeleteTitle: "Unbind Source NAT",
      noIpLabel: "No IP",
    },
    diag: {
      tools: {
        ping: "Ping",
        tracert: "Traceroute",
        route: "Show Route (RIB)",
        bgp_route: "BGP Routing Table",
      },
      destPlaceholder: "Destination: IPv4, IPv6, or hostname",
      destLookupPlaceholder: "Optional: IP or prefix/len (e.g. 8.8.8.8 or 10.0.0.0/24)",
      famTitle: "IP family (numeric IP/prefix is auto-detected)",
      globalVrf: "_public_ (Global)",
      runBtn: "Execute",
      stopBtn: "Stop",
      moreOptions: "Advanced Options",
      commandLabel: "CLI Command:",
      statusReady: "Ready",
      statusRunning: "Running…",
      statusDone: "Completed",
      statusRejected: "Rejected",
      statusStopped: "Aborted",
      statusFailed: "Failed",
      defaultOutput: "CLI diagnostic output (ping, traceroute, route lookup, BGP table) will appear here.",
      copyOutBtn: "Copy Output",
      rangeLabel: "Sweep packet sizes (-range)",
      abortedLine: "\n[Aborted by operator; Ctrl+C sent to device]\n",
      rejectedPrefix: "Rejected: ",
      optLabels: {
        count: "Packet count (-c)",
        size: "Payload size, bytes (-s)",
        timeout: "Reply timeout, ms (-t/-w)",
        interval: "Packet interval, ms (-m)",
        ttl: "TTL / Hop limit (-h)",
        first_ttl: "Initial TTL / Hop limit (-f)",
        max_ttl: "Max TTL / Hop limit (-m)",
        probes: "Probes per hop (-q)",
        port: "UDP port (-p)",
        source: "Source IP (-a)",
        interface: "Egress interface (-i)",
        source_if: "Source interface (-si)",
        nexthop: "Next-hop (-nexthop)",
        tos: "TOS (-tos)",
        dscp: "DSCP (-dscp)",
        p8021: "802.1p priority (-8021p)",
        tc: "Traffic class (-tc)",
        pad: "Hex pad pattern (-p)",
        df: "Don't Fragment (-f)",
        record: "Record route (-r)",
        reply_if: "Show reply interface (-ri)",
        systime: "Show send timestamp (-system-time)",
        name: "Resolve hostnames (-name)",
        verbose: "Verbose",
        quiet: "Quiet summary (-q)",
        brief: "Brief (-brief)",
        detail: "Detail (-detail)",
        debug: "SO_DEBUG (-d)",
        ignore_mtu: "Ignore interface MTU (ignore-mtu)",
        passroute: "Bypass routing table (-passroute)",
        mpls: "Show MPLS labels (-v)",
        protocol: "Protocol (protocol)",
        longer_match: "Longest-prefix children (longer-match)",
        longer_prefixes: "More-specific prefixes (longer-prefixes)",
        statistics: "Table statistics (statistics)",
        peer: "BGP Peer filter (peer)",
        peer_dir: "Peer route direction",
      },
      optHints: {
        source: "defaults to egress interface IP",
        pad: "up to 8 hex digits, e.g. f2",
        longer_match: "requires prefix/mask format, e.g. 10.0.0.0/24",
        longer_prefixes: "requires prefix/mask format, e.g. 111.68.24.0/24",
        statistics: "table summary counters (cannot combine with filters)",
        peer: "optional: BGP peer IP",
      },
    },
    audit: {
      searchPlaceholder: "Search summary, commands, or error output…",
      allEvents: "All Events",
      allPaths: "All Channels",
      countLabel: (shown, total) => `${shown} of ${total} entries`,
      colTime: "Timestamp",
      colEvent: "Event",
      colPath: "Channel",
      colSummary: "Summary",
      colHost: "Host",
      noMatch: "No audit entries match the current filter.",
    },
  },
};
