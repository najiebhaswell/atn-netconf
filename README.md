# NetEngine Console (`atn-netconf`)

Enterprise web console for monitoring and managing **Huawei VRP8 / NetEngine / ATN** routers (tested on **ATN 910C-G, VRP 8.191**) over **NETCONF** (`ncclient`) with safe **candidate + validate + confirmed-commit** change control.

---

## Screenshots

> Sample captures using sanitized demo inventory (`CORE-ATN-1`, RFC 5737 / RFC 3849 documentation prefixes).

### Overview Dashboard
![Overview Dashboard](docs/screenshots/overview.png)

### Interfaces & Bulk Operations
![Interfaces and Bulk Operations](docs/screenshots/interfaces.png)

### BGP Sessions & Policy Filters
![BGP Sessions](docs/screenshots/bgp.png)

### CLI Diagnostics (`BGP Routing Table`)
![CLI Diagnostics](docs/screenshots/diagnostics.png)

### Routing Table (Dark Mode)
![Routing Table Dark Mode](docs/screenshots/routing-dark.png)

---

## Features

- **Multi-Router Inventory**: Switch between routers dynamically from the top bar, add/edit/delete devices, test NETCONF & SSH connectivity, and isolate pending commits per device (`webui/routers.json`).
- **Safe Change Control (`confirmed-commit` & `commit trial`)**:
  - Every NETCONF edit goes through `edit-config` on `<candidate>` → `<validate>` → `<commit confirmed>` with automatic device rollback if unconfirmed before `CONFIRM_TIMEOUT`.
  - Features unavailable in VRP 8.191 YANG (e.g. static route `track nqa` bindings) use two-stage CLI `commit trial` (`dry-run` → `trial` → `confirm` / `abort`).
  - Protected interfaces (NETCONF management IP, `__LOCAL_OAM_VPN__` / `__dcn_vpn__`, and `PROTECTED_IFS`) are locked against modification or deletion.
- **Full Monitoring & Provisioning**:
  - **Overview**: KPI summary, health alerts, top interface utilization, and recent audit activity.
  - **System Resources**: Boards/slots CPU & memory, thermal sensors, fans, PSUs, voltages, flash/CF storage, and forwarding tables.
  - **Interfaces**: Physical ports, LoopBacks, Eth-Trunks (LACP/manual/members), dot1q & QinQ sub-interfaces, IPv4/IPv6 addressing, NQA bindings, and **multi-select bulk actions** (`Disable`, `Enable`, `Bulk Edit`, `Bulk Delete`).
  - **BGP Sessions**: IPv4/IPv6 peer inventory, prefix counters, policies/filters, BFD status, and peer CRUD.
  - **Routing Policy**: `route-policy`, `ip prefix-list` (IPv4 & IPv6), `as-path-filter`, and `community-filter` CRUD with dependency checks.
  - **Routing Table**: Static routes (including NQA tracking) + IPv4/IPv6 RIB lookup with longest-prefix match filtering.
  - **ARP / Neighbor Discovery**: IPv4 ARP & IPv6 ND table with one-click ping launch.
  - **Gateway SLA (NQA)**: ICMP probe health monitoring, history bars, start/stop execution, and tracked-route correlation.
  - **NAT**: Destination NAT (`nat server`), Source NAT (`nat bind`), NAT instances/pools, and session counters.
  - **CLI Diagnostics**: Streaming `ping` (IPv4/IPv6 + range sweep), `tracert`, **Show Route** (`display ip/ipv6 routing-table`), and **BGP Routing Table** (`display bgp routing-table` / `peer received-routes` & `advertised-routes`).
  - **Audit Log & Startup Config**: Full XML/CLI audit trail and `save` configuration status check & commit.
- **Bilingual Enterprise UI**: Full **English (`EN`)** and **Indonesian (`ID`)** localization + **Light / Dark** themes.

---

## Requirements

- **Python** 3.10+ (tested on 3.13)
- **Node.js** 18+ (only needed if rebuilding the React/TypeScript frontend; pre-built assets are included in `webui/static/`)
- **Huawei VRP8 router** with NETCONF (`port 830`) and SSH CLI (`port 22`) enabled.
  - *Note*: VRP 8.191 uses legacy `ssh-rsa` (SHA-1) signatures, so `requirements.txt` pins `paramiko>=3.5.1,<4.0` (`LEGACY_RSA=1` by default).

---

## Quick Start

### 1. Python Backend Setup

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

### 2. Configure Router Access

Option A — Add routers via the Web UI (**Router dropdown → Manage Routers**) after starting, or copy `webui/routers.example.json` to `webui/routers.json`:

```bash
cp webui/routers.example.json webui/routers.json
chmod 600 webui/routers.json
```

Option B — Use environment variables (see `.env.example`):

```bash
export ATN_HOST=192.0.2.1
export ATN_USER=netconf
export ATN_KEY=~/.ssh/id_rsa_netconf
# or export ATN_PASSWORD=...
```

> Make sure the router's SSH host key is present in `~/.ssh/known_hosts` when `hostkey_verify` is enabled (`ssh-keyscan -p 830 <host> >> ~/.ssh/known_hosts`).

### 3. Run the Console

```bash
.venv/bin/python webui/app.py
```

Open **http://127.0.0.1:8088** in your browser.

---

## Frontend Development & Build

The frontend is built with **React 18 + TypeScript + Vite** (`frontend/`) and outputs static assets directly to `webui/static/`.

```bash
npm --prefix frontend install
npm --prefix frontend run typecheck
npm --prefix frontend run build
```

For hot-reload development:

```bash
npm --prefix frontend run dev
```

---

## Running Unit Tests

All backend modules (`ifwrite`, `bgpwrite`, `routes`, `rtpolicy`, `gwcheck`, `nat`, `resources`, `diag`, `app` FastAPI endpoints) include offline unit tests using mocked NETCONF/CLI sessions:

```bash
.venv/bin/python -m unittest discover -s tests -v
```

---

## Project Structure

```text
.
├── fetch_yang.py          # Helper to download YANG schemas from VRP8 via <get-schema>
├── requirements.txt       # Python runtime dependencies
├── webui/
│   ├── app.py             # FastAPI server, multi-router manager, NETCONF Device.stage()
│   ├── ifwrite.py         # Interface NETCONF payload builder (create/edit/delete/bulk)
│   ├── bgpwrite.py        # BGP peer NETCONF builder
│   ├── routes.py          # Static routes & RIB parser/builder
│   ├── rtpolicy.py        # Route-policy, prefix-list, AS-path & community filters
│   ├── gwcheck.py         # NQA ICMP probes & CLI track-nqa enrichment
│   ├── nat.py             # NAT server & source binding management
│   ├── resources.py       # Hardware boards, sensors, storage & forwarding tables
│   ├── diag.py            # Validated CLI streaming runner (ping/tracert/route/bgp)
│   ├── cliconf.py         # Two-stage VRP8 CLI commit trial session handler
│   └── static/            # Pre-built production React frontend assets
├── frontend/              # React + TypeScript + Vite source
└── tests/                 # Python unit test suite
```
