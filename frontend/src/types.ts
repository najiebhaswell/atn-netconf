export type TabId =
  | "home"
  | "resource"
  | "if"
  | "bgp"
  | "rtpolicy"
  | "route"
  | "arp"
  | "gw"
  | "nat"
  | "diag"
  | "audit";

export interface RouterSummary {
  id: string;
  name: string;
  host: string;
  port: number;
  cli_port: number;
  user: string;
  key: string;
  has_password: boolean;
  legacy_rsa: boolean;
  hostkey_verify: boolean;
  connected: boolean;
  last_error: string | null;
  pending: boolean;
  system?: Record<string, string | null> | null;
}

export interface RoutersResponse {
  default: string;
  routers: RouterSummary[];
}

export interface SystemInfo {
  router_id?: string;
  router_name?: string;
  host: string;
  fetched: number;
  sys_name?: string | null;
  sys_desc?: string | null;
  sys_uptime?: string | null;
  sys_location?: string | null;
  product_name?: string | null;
  product_version?: string | null;
  patch_version?: string | null;
  esn?: string | null;
  system_gmt_time?: string | null;
}

export interface TrunkMember {
  name: string;
  status?: string | null;
  weight?: number | null;
  lacp?: string | null;
}

export interface TrunkConfig {
  mode: string;
  hash?: string | null;
  min_up?: number | null;
  max_up?: number | null;
  up_members?: number | null;
  member_num?: number | null;
  max_bandwidth?: string | number | null;
  lacp_timeout?: string | null;
  lacp_preempt?: boolean;
  lacp_preempt_delay?: number | null;
  lacp_max_active?: number | null;
  members?: TrunkMember[];
}

export interface QinqInfo {
  tag?: string | null;
  arp?: boolean;
  vids: string[];
}

export interface InterfaceItem {
  name: string;
  class: string;
  type: string;
  physical: boolean;
  parent?: string | null;
  position?: string | null;
  trunk?: string | null;
  description?: string | null;
  admin?: string | null;
  oper?: string | null;
  phy?: string | null;
  mtu?: number | null;
  bandwidth?: number | null;
  mac?: string | null;
  vrf: string;
  ipv4: string[];
  ipv4_main?: string | null;
  ipv4_sub: string[];
  ipv6: string[];
  ipv6_ll: string[];
  ipv6_auto_ll?: boolean;
  encap?: string | null;
  qinq?: QinqInfo | null;
  trunk_cfg?: TrunkConfig | null;
  in_bps?: number | null;
  out_bps?: number | null;
  in_use?: string | number | null;
  out_use?: string | number | null;
  rx_err?: number | null;
  tx_err?: number | null;
  rx_drop?: number | null;
  tx_drop?: number | null;
}

export interface BgpAfDetail {
  type: string;
  state: string;
  rx_prefix?: number | null;
  rx_active_prefix?: number | null;
  tx_prefix?: number | null;
  import_policy?: string | null;
  export_policy?: string | null;
  import_ip_prefix?: string | null;
  export_ip_prefix?: string | null;
  import_as_path_filter?: string | null;
  export_as_path_filter?: string | null;
  advertise_community?: boolean;
  advertise_ext_community?: boolean;
  advertise_large_community?: boolean;
  nexthop_local?: boolean;
}

export interface BgpPeer {
  vrf: string;
  family?: number;
  address: string;
  remote_as?: string | null;
  description?: string;
  local_if?: string | null;
  ebgp_max_hop?: number | null;
  afs: string[];
  af_details?: BgpAfDetail[];
  type?: string | null;
  state: string;
  last_state?: string | null;
  uptime?: string | null;
  remote_router_id?: string | null;
  hold?: number | null;
  keepalive?: number | null;
  msg_rx?: number | null;
  msg_tx?: number | null;
  upd_rx?: number | null;
  upd_tx?: number | null;
  bfd: boolean;
  import_policy?: string | null;
  export_policy?: string | null;
}

export interface BgpData {
  fetched: number;
  enabled: boolean;
  as?: string | null;
  instances: { vrf: string; router_id?: string | null; afs: string[] }[];
  peers: BgpPeer[];
}

export interface PrefixRuleNode {
  sequence: number | string;
  match_mode: string;
  ip: string;
  mask_length?: number | string | null;
  lower?: number | string | null;
  upper?: number | string | null;
  match_network?: boolean;
}

export interface PrefixList {
  name: string;
  description?: string;
  permit_count?: number;
  deny_count?: number;
  nodes: PrefixRuleNode[];
}

export interface AsPathNode {
  sequence: number | string;
  match_mode: string;
  regular: string;
}

export interface AsPathFilter {
  name: string;
  nodes: AsPathNode[];
}

export interface CommunityNode {
  sequence: number | string;
  match_mode: string;
  members?: string[];
  regular?: string;
}

export interface CommunityFilter {
  name: string;
  filter_type: "basic" | "advanced" | string;
  nodes: CommunityNode[];
}

export interface RoutePolicyConditions {
  ipv4_prefix?: string;
  ipv6_prefix?: string;
  ipv4_nexthop_prefix?: string;
  ipv6_nexthop_prefix?: string;
  as_path_filters?: string[];
  community_filters?: { name: string; match?: string }[];
  tag?: number | string | null;
  route_types?: string[];
}

export interface RoutePolicyActions {
  local_pref?: { op: string; value: number | string };
  cost?: { op: string; value?: number | string | null };
  as_path?: { op: string; value?: string };
  community?: { op: string; values: string[] };
  community_delete?: string;
  origin?: { type: string; value?: string };
  preference?: number | string | null;
  tag?: number | string | null;
  ipv4_nexthop?: string;
  ipv6_nexthop?: string;
}

export interface RoutePolicyNode {
  sequence: number | string;
  match_mode: string;
  description?: string;
  match_count?: number;
  conditions?: RoutePolicyConditions;
  actions?: RoutePolicyActions;
}

export interface RoutePolicy {
  name: string;
  nodes: RoutePolicyNode[];
}

export interface RtPolicyData {
  fetched: number;
  route_policies: RoutePolicy[];
  ipv4_prefixes: PrefixList[];
  ipv6_prefixes: PrefixList[];
  as_path_filters: AsPathFilter[];
  community_filters: CommunityFilter[];
}

export interface ResourceData {
  fetched: number;
  summary?: {
    cpu_max?: number | null;
    mem_max?: number | null;
    temp_max?: number | null;
    storage_max?: number | null;
    abnormal_sensors?: number;
  };
  boards?: Array<{
    position: string;
    board_type?: string | null;
    board_name?: string | null;
    up_time?: number | string | null;
    role?: string | null;
    registered?: boolean;
    cpu_usage?: number | null;
    cpu_state?: string | null;
    cpu_overload_threshold?: number | null;
    mem_usage?: number | null;
    mem_used_kb?: number | null;
    mem_total_kb?: number | null;
    do_mem_usage?: number | null;
    flash_mb?: number | null;
    sdram_mb?: number | null;
    cfcard_mb?: number | null;
    last_reset_reason?: string | null;
    last_reset_time?: string | null;
  }>;
  temperatures?: Array<{
    position: string;
    channel?: number | null;
    pcb_name?: string | null;
    current?: number | null;
    minor?: number | null;
    major?: number | null;
    fatal?: number | null;
    state?: string | null;
  }>;
  fans?: Array<{
    position: string;
    board_type?: string | null;
    work_mode?: string | null;
    speed?: number | null;
    cable_state?: string | null;
  }>;
  power_supplies?: Array<{
    position: string;
    board_type?: string | null;
    work_mode?: string | null;
    cable_state?: string | null;
    environments?: Array<{ index?: number | null; voltage?: number | string | null; power?: number | string | null }>;
  }>;
  voltages?: Array<{
    position: string;
    channel?: number | null;
    pcb_name?: string | null;
    current?: number | string | null;
    required?: number | string | null;
    state?: string | null;
  }>;
  storages?: Array<{
    position: string;
    card_type?: string | null;
    serial?: string | null;
    usage_pct?: number | null;
    size_kb?: number | null;
    free_kb?: number | null;
  }>;
  chassis?: Array<{
    position: string;
    type?: string | null;
    board_num?: number | null;
    fan_num?: number | null;
    power_num?: number | null;
    slot_num?: number | null;
    service_type?: string | null;
  }>;
  table_resources?: Array<{
    slot: string;
    name: string;
    usage_pct?: number | null;
    allocated?: number | null;
    total?: number | null;
    free?: number | null;
  }>;
}

export interface StaticRoute {
  id: string;
  family?: number;
  vrf: string;
  prefix: string;
  mask_length: number;
  interface?: string | null;
  nexthop?: string | null;
  nh_vrf: string;
  preference?: number | null;
  tag?: number | null;
  description?: string | null;
  permanent?: boolean;
  no_advertise?: boolean;
  inherit_cost?: boolean;
  no_install?: boolean;
  bfd?: boolean;
  track_nqa?: string | null;
  track_health?: string | null;
  active: boolean;
  in_rib?: boolean;
}

export interface RibEntry {
  family?: number;
  vrf: string;
  prefix: string;
  mask_length: number;
  protocol: string;
  preference?: number | null;
  cost?: number | null;
  nexthop?: string | null;
  interface?: string | null;
  flag?: string | null;
  active: boolean;
  state?: string | null;
  tag?: number | null;
  age?: string | null;
}

export interface ArpEntry {
  family?: number;
  vrf: string;
  ip: string;
  mac?: string | null;
  type?: string | null;
  state?: string | null;
  interface?: string | null;
  expire?: number | null;
  svlan?: number | null;
  cvlan?: number | null;
}

export interface GwTest {
  admin: string;
  name: string;
  type?: string;
  vrf: string;
  dest?: string | null;
  source?: string | null;
  interface?: string | null;
  health: string;
  start?: string | null;
  frequency?: number | null;
  probe_count?: number | null;
  interval?: number | null;
  timeout?: number | null;
  fail_percent?: number | null;
  description?: string | null;
  last?: {
    received?: number | null;
    sent?: number | null;
    loss?: number | null;
    rtt_min?: number | null;
    rtt_avg?: number | null;
    rtt_max?: number | null;
    time?: string | null;
  } | null;
  results: Array<{ completion: string; loss?: number | null; time?: string | null }>;
  routes: Array<{
    prefix: string;
    mask_length: number;
    nexthop?: string | null;
    interface?: string | null;
    vrf: string;
    description?: string | null;
    active: boolean;
  }>;
  notes: string[];
}

export interface GwData {
  fetched: number;
  tracked_fetched: number;
  tracked_error?: string | null;
  tests: GwTest[];
  orphan_routes: Array<{ line: string }>;
}

export interface NatData {
  fetched: number;
  session_total?: number;
  server_map_total?: number;
  servers: Array<{
    id: string;
    instance: string;
    mode: string;
    protocol?: string | null;
    global_type?: string | null;
    global_if?: string | null;
    global_resolved?: string | null;
    global_ip?: string | null;
    global_port?: number | string | null;
    inside_ip?: string | null;
    inside_port?: number | string | null;
    vrf: string;
    extendable?: boolean;
    raw: string;
  }>;
  binds: Array<{
    id: string;
    interface: string;
    if_ips?: string[];
    acl: string | number;
    rules?: string[];
    instance: string;
    pools?: Array<{ type: string; interface?: string; start_ip?: string; end_ip?: string }>;
    precedence?: number | null;
  }>;
  instances: Array<{
    name: string;
    id: number | string;
    pools?: Array<{ name: string; group_id: number | string; type: string; interface?: string; start_ip?: string; end_ip?: string }>;
    servers?: unknown[];
  }>;
}

export type DiagToolId = "ping" | "tracert" | "route" | "bgp_route";

export interface DiagOptionSpec {
  key: string;
  label: string;
  flag: string;
  kind: "flag" | "iface" | "int" | "ipv4" | "ipv6" | "enum" | "hex8" | string;
  min?: number | null;
  max?: number | null;
  choices?: string[] | null;
  hint?: string;
}

export type DiagSpec = Record<string, DiagOptionSpec[]>;

export interface AuditEntry {
  time: string;
  event: string;
  via?: string;
  summary: string;
  host?: string;
  router_id?: string;
  router_name?: string;
  xml?: string;
  lines?: string[];
  diff?: string;
  error?: string;
  note?: string;
  output?: string;
}

export interface PendingCommit {
  summary: string;
  xml: string;
  remaining: number;
  path?: string;
}

export interface StartupInfo {
  fetched: number;
  current_file?: string | null;
  next_file?: string | null;
  filename?: string | null;
  size?: number | null;
  create_time?: string | null;
  changes: string[];
  unsaved: boolean;
}

export interface PlanResponse {
  summary: string;
  warnings?: string[];
  xml?: string;
  lines?: string[];
  diff?: string;
  path?: string;
  pending?: PendingCommit | null;
}

export interface ApplyResponse {
  summary: string;
  warnings?: string[];
  pending?: PendingCommit | null;
  started?: boolean;
}
