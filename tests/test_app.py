import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

import tests  # noqa: F401 - menambahkan webui/ ke sys.path
from tests.helpers import parse_stripped
import app
import cliconf
import gwcheck
import nat
import resources
import rtpolicy


IFM_XML = """
<rpc-reply xmlns="urn:ietf:params:xml:ns:netconf:base:1.0">
  <data>
    <ifm xmlns="urn:huawei:yang:huawei-ifm">
      <interfaces>
        <interface>
          <name>Eth-Trunk1.100</name><class>sub-interface</class><type>Eth-Trunk</type>
          <parent-name>Eth-Trunk1</parent-name><admin-status>up</admin-status><vrf-name>_public_</vrf-name>
          <dynamic><oper-status>up</oper-status></dynamic>
          <ipv4 xmlns="urn:huawei:yang:huawei-ip"><addresses><address>
            <ip>172.16.10.1</ip><mask>255.255.255.252</mask><type>main</type>
          </address></addresses></ipv4>
        </interface>
      </interfaces>
    </ifm>
  </data>
</rpc-reply>
"""

NQA_XML = """
<rpc-reply xmlns="urn:ietf:params:xml:ns:netconf:base:1.0">
  <data>
    <nqa xmlns="urn:huawei:yang:huawei-nqa">
      <instances/>
      <record><results/></record>
    </nqa>
  </data>
</rpc-reply>
"""

VRF_XML = """
<rpc-reply xmlns="urn:ietf:params:xml:ns:netconf:base:1.0">
  <data>
    <network-instance xmlns="urn:huawei:yang:huawei-network-instance">
      <instances><instance><name>_public_</name></instance></instances>
    </network-instance>
  </data>
</rpc-reply>
"""


class FakeNetconfSession:
    def __init__(self):
        self.connected = True
        self.edited = []
        self.committed = False
        self.dispatched = []

    def get(self, filter):
        raise AssertionError("not used directly")

    def lock(self, target):
        pass

    def unlock(self, target):
        pass

    def discard_changes(self):
        pass

    def edit_config(self, target, config):
        self.edited.append(config)

    def validate(self, source):
        pass

    def commit(self, confirmed=False, timeout=None):
        self.committed = True

    def dispatch(self, elem):
        self.dispatched.append(elem)
        return elem

    def close_session(self):
        self.connected = False


class TestApp(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.orig_audit = app.AUDIT_LOG
        self.orig_routers_file = app.ROUTERS_FILE
        app.AUDIT_LOG = Path(self.tmp.name) / "audit.log"
        app.ROUTERS_FILE = Path(self.tmp.name) / "routers.json"
        app._load_routers()
        app.dev = app.ROUTERS[app.DEFAULT_ROUTER_ID]
        app.cli = app.dev.cli
        app._tracked_cache = app.dev.tracked_cache
        app._nat_cache = app.dev.nat_cache

    def tearDown(self):
        app.AUDIT_LOG = self.orig_audit
        app.ROUTERS_FILE = self.orig_routers_file
        app._load_routers()
        app.dev = app.ROUTERS[app.DEFAULT_ROUTER_ID]
        app.cli = app.dev.cli
        app._tracked_cache = app.dev.tracked_cache
        app._nat_cache = app.dev.nat_cache
        self.tmp.cleanup()

    def test_load_tracked_detects_semaphore_limit_and_keeps_previous_routes(self):
        app._tracked_cache.update({
            "ts": 0.0,
            "routes": [{"vrf": "_public_", "prefix": "0.0.0.0", "mask_length": 0}],
            "error": None,
        })
        with patch.object(app.cli, "stream", return_value=iter(["Masih ada 2 diagnostik yang berjalan; tunggu salah satunya selesai.\n"])):
            routes_out, _, err = app.load_tracked(fresh=True)
        self.assertIn("Masih ada 2 diagnostik", err)
        self.assertEqual(len(routes_out), 1)

    def test_cli_pending_cleared_when_confirm_or_abort_fails(self):
        class DeadSession:
            def __exit__(self, *exc):
                pass

        app.dev.pending = {
            "summary": "Ubah static route",
            "kind": "cli",
            "session": DeadSession(),
            "deadline": time.time() + 60,
            "xml": "ip route-static ...",
        }
        with patch.object(cliconf, "confirm", side_effect=cliconf.CliConfigError("socket closed")):
            with self.assertRaises(app.HTTPException) as ctx:
                app.dev.confirm()
        self.assertEqual(ctx.exception.status_code, 502)
        self.assertIsNone(app.dev.pending)

        app.dev.pending = {
            "summary": "Ubah static route",
            "kind": "cli",
            "session": DeadSession(),
            "deadline": time.time() + 60,
            "xml": "ip route-static ...",
        }
        with patch.object(cliconf, "abort", side_effect=cliconf.CliConfigError("socket closed")):
            res = app.dev.cancel()
        self.assertTrue(res["cancelled"])
        self.assertIsNone(app.dev.pending)

    def test_gwcheck_plan_apply_and_exec_endpoints(self):
        fake_m = FakeNetconfSession()
        app.dev.m = fake_m

        def fake_get(flt, max_age=0):
            if flt == app.FILTER_IFM:
                return parse_stripped(IFM_XML), 1.0
            if flt == gwcheck.FILTER_NQA:
                return parse_stripped(NQA_XML), 1.0
            if flt == app.FILTER_VRF:
                return parse_stripped(VRF_XML), 1.0
            raise AssertionError(f"unexpected filter {flt}")

        client = TestClient(app.app)
        with patch.object(app.dev, "get", side_effect=fake_get), \
             patch.object(app.cli, "stream", return_value=iter(["<10.1.1.201> display ...\n"])):
            r_plan = client.post("/api/gwcheck/plan", json={
                "action": "create",
                "admin": "admin",
                "name": "GW_ISP1",
                "dest": "172.16.10.2",
                "interface": "Eth-Trunk1.100",
                "frequency": 15,
                "start_now": True,
            })
            self.assertEqual(r_plan.status_code, 200, r_plan.text)
            self.assertTrue(r_plan.json()["validated"])
            self.assertIn("<test-name>GW_ISP1</test-name>", r_plan.json()["xml"])

            r_apply = client.post("/api/gwcheck/apply", json={
                "action": "create",
                "admin": "admin",
                "name": "GW_ISP1",
                "dest": "172.16.10.2",
                "interface": "Eth-Trunk1.100",
                "frequency": 15,
                "start_now": True,
            })
            self.assertEqual(r_apply.status_code, 200, r_apply.text)
            body = r_apply.json()
            self.assertTrue(body["started"])
            self.assertIsNotNone(body["pending"])
            self.assertEqual(len(fake_m.dispatched), 1)

            r_exec = client.post("/api/gwcheck/exec", json={"admin": "admin", "name": "GW_ISP1", "op": "stop"})
            self.assertEqual(r_exec.status_code, 200, r_exec.text)
            self.assertEqual(r_exec.json()["op"], "stop")
            self.assertEqual(len(fake_m.dispatched), 2)

    def test_nat_get_plan_and_apply_endpoints(self):
        fake_m = FakeNetconfSession()
        app.dev.m = fake_m

        def fake_get(flt, max_age=0):
            if flt == app.FILTER_IFM:
                return parse_stripped(IFM_XML), 1.0
            if flt == app.FILTER_VRF:
                return parse_stripped(VRF_XML), 1.0
            raise AssertionError(f"unexpected filter {flt}")

        class FakeCliSession:
            def __init__(self, runner, read_only=False):
                pass
            def __enter__(self):
                return self
            def __exit__(self, *exc):
                pass
            def cmd(self, line, limit=30, answer="n"):
                if line == nat.CLI_INSTANCES:
                    return "nat instance NAT_ET500 id 1\n nat address-group UPLINK group-id 1 unnumbered interface Eth-Trunk1.100\n"
                if line == nat.CLI_BINDS:
                    return "interface Eth-Trunk1.100\n nat bind acl 3500 instance NAT_ET500 precedence 0\n"
                if line == nat.CLI_ACLS:
                    return "Advanced ACL 3500, 1 rule\n rule 5 permit ip source 10.90.80.0 0.0.0.3\n"
                if line == nat.CLI_SESSIONS:
                    return "Current total sessions: 2.\n"
                if line == nat.CLI_SERVER_MAP:
                    return "Total number: 0.\n"
                return ""

        client = TestClient(app.app)
        with patch.object(app.dev, "get", side_effect=fake_get), \
             patch.object(cliconf, "CliSession", FakeCliSession), \
             patch.object(cliconf, "dry_run", return_value=("+  nat server ...", "ok")) as m_dry, \
             patch.object(cliconf, "trial", return_value=("+  nat server ...", "ok", object())) as m_trial:
            r_get = client.get("/api/nat")
            self.assertEqual(r_get.status_code, 200, r_get.text)
            self.assertEqual(r_get.json()["session_total"], 2)

            req = {
                "action": "create_dst",
                "instance": "NAT_ET500",
                "mode": "port",
                "protocol": "tcp",
                "global_type": "unnumbered",
                "global_if": "Eth-Trunk1.100",
                "global_port": "8443",
                "inside_ip": "10.90.80.2",
                "inside_port": "443",
            }
            r_plan = client.post("/api/nat/plan", json=req)
            self.assertEqual(r_plan.status_code, 200, r_plan.text)
            self.assertEqual(m_dry.call_args.kwargs["answer"], "y")

            r_apply = client.post("/api/nat/apply", json=req)
            self.assertEqual(r_apply.status_code, 200, r_apply.text)
            self.assertEqual(m_trial.call_args.kwargs["answer"], "y")
            self.assertIsNotNone(r_apply.json()["pending"])

    def test_config_startup_and_save_endpoints(self):
        startup_xml = """
        <rpc-reply xmlns="urn:ietf:params:xml:ns:netconf:base:1.0">
          <data>
            <cfg xmlns="urn:huawei:yang:huawei-cfg">
              <startup-infos>
                <startup-info>
                  <current-cfg-file>cfcard:/vrpcfg.zip</current-cfg-file>
                  <next-cfg-file>cfcard:/vrpcfg.zip</next-cfg-file>
                </startup-info>
              </startup-infos>
            </cfg>
          </data>
        </rpc-reply>
        """
        cfgfile_xml = """
        <rpc-reply xmlns="urn:ietf:params:xml:ns:netconf:base:1.0">
          <data>
            <cfg xmlns="urn:huawei:yang:huawei-cfg">
              <cfg-files>
                <cfg-file>
                  <filename>vrpcfg.zip</filename>
                  <size>4060</size>
                  <create-time>2026-11-27T02:31:02Z</create-time>
                  <file-current-changes>
                    <file-current-change><index>1</index><config-change>+  undo shutdown</config-change></file-current-change>
                  </file-current-changes>
                </cfg-file>
              </cfg-files>
            </cfg>
          </data>
        </rpc-reply>
        """

        def fake_get(flt, max_age=0):
            if flt == app.FILTER_STARTUP:
                return parse_stripped(startup_xml), 1.0
            if flt == app._cfg_file_filter("vrpcfg.zip"):
                return parse_stripped(cfgfile_xml), 1.0
            raise AssertionError(f"unexpected filter {flt}")

        saved_cmds = []

        class FakeCliSession:
            def __init__(self, runner, read_only=False):
                pass
            def __enter__(self):
                return self
            def __exit__(self, *exc):
                pass
            def cmd(self, line, limit=30, answer="n"):
                saved_cmds.append((line, answer))
                return "Info: Save the configuration successfully."

        client = TestClient(app.app)
        with patch.object(app.dev, "get", side_effect=fake_get), \
             patch.object(cliconf, "CliSession", FakeCliSession):
            r_st = client.get("/api/config/startup")
            self.assertEqual(r_st.status_code, 200, r_st.text)
            body = r_st.json()
            self.assertTrue(body["unsaved"])
            self.assertEqual(body["next_file"], "cfcard:/vrpcfg.zip")
            self.assertEqual(body["changes"], ["+  undo shutdown"])

            app.dev.pending = {"summary": "pending change", "deadline": time.time() + 60, "xml": ""}
            r_blk = client.post("/api/config/save")
            self.assertEqual(r_blk.status_code, 409)
            app.dev.pending = None

            r_save = client.post("/api/config/save")
            self.assertEqual(r_save.status_code, 200, r_save.text)
            self.assertTrue(r_save.json()["saved"])
            self.assertEqual(saved_cmds, [("save", "y")])
            self.assertIn('"event": "save"', app.AUDIT_LOG.read_text())

    def test_ipv6_if_arp_nd_bgp_and_rib_endpoints(self):
        fake_m = FakeNetconfSession()
        app.dev.m = fake_m
        ifm_v6 = """
        <rpc-reply xmlns="urn:ietf:params:xml:ns:netconf:base:1.0">
          <data>
            <ifm xmlns="urn:huawei:yang:huawei-ifm">
              <interfaces>
                <interface>
                  <name>Eth-Trunk1.100</name><class>sub-interface</class><type>Eth-Trunk</type>
                  <parent-name>Eth-Trunk1</parent-name><admin-status>up</admin-status><vrf-name>_public_</vrf-name>
                  <dynamic><oper-status>up</oper-status></dynamic>
                  <ipv4 xmlns="urn:huawei:yang:huawei-ip"><addresses><address>
                    <ip>172.16.10.1</ip><mask>255.255.255.252</mask><type>main</type>
                  </address></addresses></ipv4>
                  <ipv6 xmlns="urn:huawei:yang:huawei-ip">
                    <auto-link-local>true</auto-link-local>
                    <addresses>
                      <address><ip>2001:db8:1::1</ip><prefix-length>64</prefix-length><type>global</type></address>
                    </addresses>
                    <state><addresses>
                      <address><ip>fe80::1</ip><prefix-length>64</prefix-length><type>link-local</type></address>
                    </addresses></state>
                  </ipv6>
                </interface>
              </interfaces>
            </ifm>
          </data>
        </rpc-reply>
        """
        arp_xml = """
        <rpc-reply xmlns="urn:ietf:params:xml:ns:netconf:base:1.0">
          <data>
            <arp xmlns="urn:huawei:yang:huawei-arp"><query-entries><query-entry>
              <ni-name>_public_</ni-name><ip-addr>172.16.10.2</ip-addr><mac-addr>0011-2233-4455</mac-addr>
              <style-type>dynamic-arp</style-type><if-name>Eth-Trunk1.100</if-name><expire-time>15</expire-time>
            </query-entry></query-entries></arp>
          </data>
        </rpc-reply>
        """
        nd_xml = """
        <rpc-reply xmlns="urn:ietf:params:xml:ns:netconf:base:1.0">
          <data>
            <ipv6-nd xmlns="urn:huawei:yang:huawei-ipv6-nd"><ipv6-neighbors><ipv6-neighbor>
              <vpn-name>_public_</vpn-name><ipv6-addr>2001:db8:1::2</ipv6-addr><mac-addr>0011-2233-4455</mac-addr>
              <state>reachable</state><static-flag>dynamic</static-flag><if-name>Eth-Trunk1.100</if-name><age>10</age>
            </ipv6-neighbor><ipv6-neighbor>
              <vpn-name>_public_</vpn-name><ipv6-addr>2001:db8:1::9</ipv6-addr>
              <state>incomplete</state><static-flag>dynamic</static-flag><if-name>Eth-Trunk1.100</if-name>
            </ipv6-neighbor></ipv6-neighbors></ipv6-nd>
          </data>
        </rpc-reply>
        """
        bgp_xml = """
        <rpc-reply xmlns="urn:ietf:params:xml:ns:netconf:base:1.0">
          <data>
            <bgp xmlns="urn:huawei:yang:huawei-bgp"><base-process><enable>true</enable><as>65000</as></base-process></bgp>
            <network-instance xmlns="urn:huawei:yang:huawei-network-instance"><instances><instance>
              <name>_public_</name>
              <bgp xmlns="urn:huawei:yang:huawei-bgp"><base-process>
                <effect-router-id>10.255.255.1</effect-router-id>
                <afs><af><type>ipv4uni</type></af></afs>
                <peers><peer>
                  <address>2001:db8:1::3</address><remote-as>65001</remote-as>
                  <afs><af><type>ipv6uni</type><state>
                    <current-state>established</current-state><receive-prefix>12</receive-prefix>
                    <receive-active-prefix>10</receive-active-prefix><advertise-prefix>5</advertise-prefix>
                  </state></af></afs>
                </peer></peers>
              </base-process></bgp>
            </instance></instances></network-instance>
          </data>
        </rpc-reply>
        """
        rib_v6_xml = """
        <rpc-reply xmlns="urn:ietf:params:xml:ns:netconf:base:1.0">
          <data>
            <network-instance xmlns="urn:huawei:yang:huawei-network-instance"><instances><instance>
              <name>_public_</name>
              <afs xmlns="urn:huawei:yang:huawei-l3vpn"><af><type>ipv6-unicast</type>
                <routing xmlns="urn:huawei:yang:huawei-routing"><routing-manage><topologys><topology>
                  <name>base</name><routes><ipv6-unicast-routes><ipv6-unicast-route>
                    <prefix>::</prefix><mask-length>0</mask-length><protocol-type>static</protocol-type>
                    <preference>60</preference><interface-name>Eth-Trunk1.100</interface-name><nexthop>2001:db8:1::2</nexthop>
                    <active>true</active><state>active adv</state>
                  </ipv6-unicast-route></ipv6-unicast-routes></routes>
                </topology></topologys></routing-manage></routing>
              </af></afs>
            </instance></instances></network-instance>
          </data>
        </rpc-reply>
        """

        def fake_get(flt, max_age=0):
            if flt == app.FILTER_IFM:
                return parse_stripped(ifm_v6), 1.0
            if flt == app.FILTER_ARP:
                return parse_stripped(arp_xml), 1.0
            if flt == app.FILTER_ND:
                return parse_stripped(nd_xml), 1.0
            if flt == app.FILTER_BGP:
                return parse_stripped(bgp_xml), 1.0
            if flt == app.FILTER_VRF:
                return parse_stripped(VRF_XML), 1.0
            if isinstance(flt, tuple) and "ipv6-unicast" in flt[0] and "routing-manage" in flt[0]:
                return parse_stripped(rib_v6_xml), 1.0
            raise AssertionError(f"unexpected filter {flt}")

        client = TestClient(app.app)
        with patch.object(app.dev, "get", side_effect=fake_get):
            r_if = client.get("/api/interfaces")
            self.assertEqual(r_if.status_code, 200, r_if.text)
            iface = r_if.json()["interfaces"][0]
            self.assertEqual(iface["ipv6"], ["2001:db8:1::1/64"])
            self.assertTrue(iface["ipv6_auto_ll"])
            self.assertEqual(iface["ipv6_ll"], ["fe80::1/64"])

            r_arp = client.get("/api/arp")
            self.assertEqual(r_arp.status_code, 200, r_arp.text)
            entries = r_arp.json()["entries"]
            self.assertEqual(len(entries), 3)
            nd_inc = next(e for e in entries if e["ip"] == "2001:db8:1::9")
            self.assertEqual(nd_inc["family"], 6)
            self.assertIsNone(nd_inc["mac"])
            self.assertEqual(nd_inc["state"], "incomplete")

            r_bgp = client.get("/api/bgp")
            self.assertEqual(r_bgp.status_code, 200, r_bgp.text)
            peer = r_bgp.json()["peers"][0]
            self.assertEqual(peer["family"], 6)
            self.assertEqual(peer["rx_prefix"], 12)
            self.assertEqual(peer["tx_prefix"], 5)

            req = {"action": "create", "vrf": "_public_", "address": "2001:db8:1::2", "remote_as": "65002"}
            r_plan = client.post("/api/bgp/plan", json=req)
            self.assertEqual(r_plan.status_code, 200, r_plan.text)
            self.assertIn("<type>ipv6uni</type>", r_plan.json()["xml"])

            r_apply = client.post("/api/bgp/apply", json=req)
            self.assertEqual(r_apply.status_code, 200, r_apply.text)
            self.assertIsNotNone(r_apply.json()["pending"])

            r_rib6 = client.get("/api/routes/rib?family=6")
            self.assertEqual(r_rib6.status_code, 200, r_rib6.text)
            self.assertEqual(r_rib6.json()["routes"][0]["prefix"], "::")

            self.assertEqual(client.get("/api/routes/rib?family=5").status_code, 400)

    def test_rtpolicy_endpoints_and_bgp_filter_parsing(self):
        fake_m = FakeNetconfSession()
        app.dev.m = fake_m
        pol_xml = """
        <rpc-reply xmlns="urn:ietf:params:xml:ns:netconf:base:1.0">
          <data>
            <routing-policy xmlns="urn:huawei:yang:huawei-routing-policy">
              <ipv4-prefix-filters><ipv4-prefix-filter>
                <name>PFX_IN</name><nodes><node><sequence>10</sequence><match-mode>permit</match-mode><ip-address>10.0.0.0</ip-address><masklength>8</masklength></node></nodes>
              </ipv4-prefix-filter></ipv4-prefix-filters>
              <policy-definitions><policy-definition>
                <name>RP_IN</name><nodes><node><sequence>10</sequence><match-mode>permit</match-mode></node></nodes>
              </policy-definition></policy-definitions>
            </routing-policy>
          </data>
        </rpc-reply>
        """
        bgp_xml = """
        <rpc-reply xmlns="urn:ietf:params:xml:ns:netconf:base:1.0">
          <data>
            <bgp xmlns="urn:huawei:yang:huawei-bgp"><base-process><enable>true</enable><as>65000</as></base-process></bgp>
            <network-instance xmlns="urn:huawei:yang:huawei-network-instance"><instances><instance>
              <name>_public_</name>
              <bgp xmlns="urn:huawei:yang:huawei-bgp"><base-process>
                <afs><af><type>ipv4uni</type></af></afs>
                <peers><peer>
                  <address>172.16.10.2</address><remote-as>65001</remote-as>
                  <afs><af><type>ipv4uni</type><ipv4-unicast>
                    <advertise-community>true</advertise-community>
                    <import-policy>RP_IN</import-policy>
                    <import-ip-prefix>PFX_IN</import-ip-prefix>
                  </ipv4-unicast></af></afs>
                </peer></peers>
              </base-process></bgp>
            </instance></instances></network-instance>
          </data>
        </rpc-reply>
        """

        def fake_get(flt, max_age=0):
            if flt == rtpolicy.FILTER_POLICY:
                return parse_stripped(pol_xml), 1.0
            if flt == app.FILTER_BGP:
                return parse_stripped(bgp_xml), 1.0
            raise AssertionError(f"unexpected filter {flt}")

        client = TestClient(app.app)
        with patch.object(app.dev, "get", side_effect=fake_get):
            r_get = client.get("/api/rtpolicy")
            self.assertEqual(r_get.status_code, 200, r_get.text)
            self.assertEqual(r_get.json()["ipv4_prefixes"][0]["name"], "PFX_IN")

            r_bgp = client.get("/api/bgp")
            af0 = r_bgp.json()["peers"][0]["af_details"][0]
            self.assertTrue(af0["advertise_community"])
            self.assertEqual(af0["import_ip_prefix"], "PFX_IN")

            # Tidak boleh menghapus RP_IN saat dipakai oleh BGP peer
            r_del_blk = client.post("/api/rtpolicy/plan", json={"kind": "route_policy", "action": "delete", "name": "RP_IN"})
            self.assertEqual(r_del_blk.status_code, 400)

            req_cm = {
                "kind": "community",
                "action": "create",
                "name": "CM_NOEXP",
                "filter_type": "basic",
                "nodes": [{"sequence": 10, "match_mode": "permit", "members": ["65000:100", "no-export"]}],
            }
            r_plan = client.post("/api/rtpolicy/plan", json=req_cm)
            self.assertEqual(r_plan.status_code, 200, r_plan.text)
            self.assertIn("<value>no-export</value>", r_plan.json()["xml"])

            r_apply = client.post("/api/rtpolicy/apply", json=req_cm)
            self.assertEqual(r_apply.status_code, 200, r_apply.text)
            self.assertIsNotNone(r_apply.json()["pending"])

    def test_resources_endpoint(self):
        from tests.test_resources import HW_XML

        client = TestClient(app.app)
        with patch.object(app.dev, "get", return_value=(parse_stripped(HW_XML), 1.0)) as m_get:
            r = client.get("/api/resources?fresh=true")
        self.assertEqual(r.status_code, 200, r.text)
        m_get.assert_called_once_with(resources.FILTER_HW, max_age=0)
        body = r.json()
        self.assertEqual(body["summary"]["cpu_max"], 18)
        self.assertEqual(body["boards"][0]["flash_mb"], 512)
        self.assertEqual(body["temperatures"][0]["current"], 44)

    def test_multi_router_crud_isolation_and_switching(self):
        client = TestClient(app.app)
        r0 = client.get("/api/routers")
        self.assertEqual(r0.status_code, 200)
        self.assertEqual(len(r0.json()["routers"]), 1)
        self.assertEqual(r0.json()["default"], "default")

        # Tidak boleh hapus satu-satunya router
        self.assertEqual(client.delete("/api/routers/default").status_code, 400)

        # Reject invalid router host / missing secret
        self.assertEqual(client.post("/api/routers", json={"name": "Bad", "host": "bad host", "user": "u"}).status_code, 400)
        self.assertEqual(client.post("/api/routers", json={"name": "NoKey", "host": "10.1.1.202", "user": "u"}).status_code, 400)

        # Add second router
        r_add = client.post("/api/routers", json={
            "name": "ATN-POP-2",
            "host": "10.1.1.202",
            "port": 830,
            "cli_port": 22,
            "user": "noc",
            "key": "~/.ssh/id_rsa_netconf",
            "legacy_rsa": True,
            "hostkey_verify": True,
        })
        self.assertEqual(r_add.status_code, 200, r_add.text)
        rid2 = r_add.json()["router"]["id"]
        self.assertEqual(rid2, "atn-pop-2")
        self.assertTrue(app.ROUTERS_FILE.exists())

        # Verify completely isolated sessions, caches & pending state per router
        sys_a = '<rpc-reply xmlns="urn:ietf:params:xml:ns:netconf:base:1.0"><data><system xmlns="urn:huawei:yang:huawei-system"><system-info><sys-name>RTR-A</sys-name></system-info></system></data></rpc-reply>'
        sys_b = '<rpc-reply xmlns="urn:ietf:params:xml:ns:netconf:base:1.0"><data><system xmlns="urn:huawei:yang:huawei-system"><system-info><sys-name>RTR-B</sys-name></system-info></system></data></rpc-reply>'
        d2 = app.ROUTERS[rid2]
        app.dev.pending = {"summary": "Pending R1", "xml": "<a/>", "deadline": time.time() + 60}
        with patch.object(app.dev, "get", return_value=(parse_stripped(sys_a), 1.0)), \
             patch.object(d2, "get", return_value=(parse_stripped(sys_b), 1.0)):
            ra = client.get("/api/system")
            rb = client.get("/api/system", headers={"X-Router-Id": rid2})
            self.assertEqual(ra.json()["sys_name"], "RTR-A")
            self.assertEqual(ra.json()["host"], app.dev.host)
            self.assertEqual(rb.json()["sys_name"], "RTR-B")
            self.assertEqual(rb.json()["host"], "10.1.1.202")
            self.assertIsNotNone(client.get("/api/commit/status").json()["pending"])
            self.assertIsNone(client.get("/api/commit/status", headers={"X-Router-Id": rid2}).json()["pending"])
            # Unknown router header returns 404
            self.assertEqual(client.get("/api/system", headers={"X-Router-Id": "unknown"}).status_code, 404)

            # Test endpoint /api/routers/{rid}/test
            rt = client.post(f"/api/routers/{rid2}/test")
            self.assertEqual(rt.status_code, 200, rt.text)
            self.assertEqual(rt.json()["system"]["sys_name"], "RTR-B")

        # Update router 2 & delete it cleanly
        r_upd = client.put(f"/api/routers/{rid2}", json={
            "name": "ATN-POP-2-NEW", "host": "10.1.1.203", "port": 1830, "cli_port": 22, "user": "noc2", "key": "~/.ssh/id_rsa_netconf",
        })
        self.assertEqual(r_upd.status_code, 200, r_upd.text)
        self.assertEqual(r_upd.json()["router"]["host"], "10.1.1.203")
        r_del = client.delete(f"/api/routers/{rid2}")
        self.assertEqual(r_del.status_code, 200, r_del.text)
        self.assertNotIn(rid2, app.ROUTERS)

    def test_serves_react_bundle_and_assets(self):
        client = TestClient(app.app)
        r = client.get("/")
        self.assertEqual(r.status_code, 200)
        self.assertIn("NetEngine Console", r.text)
        self.assertIn('id="root"', r.text)
        import re
        assets = re.findall(r'(?:src|href)="(/assets/[^"]+)"', r.text)
        self.assertGreaterEqual(len(assets), 2)
        for asset_url in assets:
            ra = client.get(asset_url)
            self.assertEqual(ra.status_code, 200, asset_url)
