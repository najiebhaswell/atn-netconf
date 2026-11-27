import unittest

from tests.helpers import parse_stripped
import gwcheck


NQA_XML = """
<rpc-reply xmlns="urn:ietf:params:xml:ns:netconf:base:1.0">
  <data>
    <nqa xmlns="urn:huawei:yang:huawei-nqa">
      <instances>
        <instance>
          <admin-name>admin</admin-name>
          <test-name>GW_UP</test-name>
          <icmp-input>
            <ipv4-dest-address>172.16.10.2</ipv4-dest-address>
            <ipv4-source-address>172.16.10.1</ipv4-source-address>
            <ni-name>_public_</ni-name>
            <frequency>10</frequency>
            <interval>2</interval>
            <timeout>3</timeout>
            <probe-count>3</probe-count>
            <fail-percent>50</fail-percent>
          </icmp-input>
          <execution-policy><start-now/></execution-policy>
        </instance>
        <instance>
          <admin-name>admin</admin-name>
          <test-name>GW_DOWN</test-name>
          <icmp-input>
            <ipv4-dest-address>198.51.100.2</ipv4-dest-address>
            <fail-percent>50</fail-percent>
          </icmp-input>
          <execution-policy><start-now/></execution-policy>
        </instance>
        <instance>
          <admin-name>admin</admin-name>
          <test-name>GW_STOP</test-name>
          <icmp-input><ipv4-dest-address>203.0.113.2</ipv4-dest-address></icmp-input>
          <execution-policy><stop/></execution-policy>
        </instance>
      </instances>
      <record>
        <results>
          <result>
            <admin-name>admin</admin-name><test-name>GW_UP</test-name><running-index>2</running-index>
            <status>finished</status><completions>success</completions>
            <sent-probes>3</sent-probes><response-probes>3</response-probes><packet-loss-ratio>0</packet-loss-ratio>
            <rtt-min>1</rtt-min><rtt-average>2</rtt-average><rtt-max>3</rtt-max>
          </result>
          <result>
            <admin-name>admin</admin-name><test-name>GW_UP</test-name><running-index>1</running-index>
            <status>finished</status><completions>failed</completions>
            <sent-probes>3</sent-probes><response-probes>0</response-probes><packet-loss-ratio>100</packet-loss-ratio>
          </result>
          <result>
            <admin-name>admin</admin-name><test-name>GW_DOWN</test-name><running-index>1</running-index>
            <status>finished</status><completions>failed</completions>
            <sent-probes>3</sent-probes><response-probes>0</response-probes><packet-loss-ratio>100</packet-loss-ratio>
          </result>
        </results>
      </record>
    </nqa>
  </data>
</rpc-reply>
"""

RIB_STATIC_XML = """
<rpc-reply xmlns="urn:ietf:params:xml:ns:netconf:base:1.0">
  <data>
    <network-instance xmlns="urn:huawei:yang:huawei-network-instance">
      <instances>
        <instance>
          <name>_public_</name>
          <afs xmlns="urn:huawei:yang:huawei-l3vpn">
            <af>
              <type>ipv4-unicast</type>
              <routing xmlns="urn:huawei:yang:huawei-routing">
                <routing-manage>
                  <topologys>
                    <topology>
                      <name>base</name>
                      <routes>
                        <ipv4-unicast-routes>
                          <ipv4-unicast-route>
                            <prefix>0.0.0.0</prefix><mask-length>0</mask-length>
                            <nexthop>172.16.10.2</nexthop><interface-name>Eth-Trunk1.100</interface-name>
                            <active>true</active><state>Active</state>
                          </ipv4-unicast-route>
                        </ipv4-unicast-routes>
                      </routes>
                    </topology>
                  </topologys>
                </routing-manage>
              </routing>
            </af>
          </afs>
        </instance>
      </instances>
    </network-instance>
  </data>
</rpc-reply>
"""


class TestGwCheck(unittest.TestCase):
    def test_parse_tracked_cli_lines(self):
        cli_out = "\n".join([
            "ip route-static 0.0.0.0 0.0.0.0 Eth-Trunk1.100 172.16.10.2 preference 80 tag 100 track nqa admin GW_UP description Primary GW",
            "ip route-static vpn-instance CUST_A 10.0.0.0 24 198.51.100.2 track nqa admin GW_DOWN",
            "ip route-static 10.99.0.0 255.255.255.0 NULL0",
            "display current-configuration | include track nqa",
        ])
        parsed = gwcheck.parse_tracked(cli_out)
        self.assertEqual(len(parsed), 2)
        self.assertEqual(parsed[0]["vrf"], "_public_")
        self.assertEqual(parsed[0]["interface"], "Eth-Trunk1.100")
        self.assertEqual(parsed[0]["nexthop"], "172.16.10.2")
        self.assertEqual(parsed[0]["preference"], 80)
        self.assertEqual(parsed[0]["tag"], 100)
        self.assertEqual(parsed[0]["description"], "Primary GW")
        self.assertEqual((parsed[0]["track_admin"], parsed[0]["track_test"]), ("admin", "GW_UP"))

        self.assertEqual(parsed[1]["vrf"], "CUST_A")
        self.assertEqual(parsed[1]["mask_length"], 24)
        self.assertIsNone(parsed[1]["interface"])

    def test_parse_nqa_and_assemble_health_and_orphans(self):
        tests = gwcheck.parse_nqa(parse_stripped(NQA_XML))
        self.assertEqual(len(tests), 3)
        self.assertEqual([r["index"] for r in tests[0]["results"]], [1, 2])
        self.assertEqual(tests[0]["type"], "icmp")
        self.assertEqual(tests[2]["start"], "stop")

        tracked = gwcheck.parse_tracked("\n".join([
            "ip route-static 0.0.0.0 0.0.0.0 Eth-Trunk1.100 172.16.10.2 track nqa admin GW_UP",
            "ip route-static 10.10.0.0 16 198.51.100.2 track nqa admin GW_DOWN",
            "ip route-static 10.20.0.0 16 203.0.113.5 track nqa admin MISSING_TEST",
        ]))
        rib = gwcheck.parse_rib(parse_stripped(RIB_STATIC_XML))
        ifaces = [{"name": "Eth-Trunk1.100", "vrf": "_public_", "ipv4": ["172.16.10.1/30"]}]

        rows, orphans = gwcheck.assemble(tests, tracked, rib, ifaces)
        by_name = {r["name"]: r for r in rows}
        self.assertEqual(by_name["GW_UP"]["health"], "up")
        self.assertEqual(by_name["GW_UP"]["interface"], "Eth-Trunk1.100")
        self.assertTrue(by_name["GW_UP"]["routes"][0]["active"])

        self.assertEqual(by_name["GW_DOWN"]["health"], "down")
        self.assertFalse(by_name["GW_DOWN"]["routes"][0]["in_rib"])

        self.assertEqual(by_name["GW_STOP"]["health"], "stopped")
        self.assertTrue(any("Tidak ada static route" in n for n in by_name["GW_STOP"]["notes"]))

        self.assertEqual(len(orphans), 1)
        self.assertEqual(orphans[0]["track_test"], "MISSING_TEST")

    def test_plan_create_and_delete_nqa_and_exec_rpc(self):
        tests = gwcheck.parse_nqa(parse_stripped(NQA_XML))
        ifaces = [
            {"name": "NULL0", "vrf": "_public_", "trunk": None, "oper": "up", "ipv4": []},
            {"name": "Eth-Trunk1.100", "vrf": "_public_", "trunk": None, "oper": "up", "ipv4": ["172.16.10.1/30"]},
            {"name": "GigabitEthernet0/2/0", "vrf": "_public_", "trunk": "Eth-Trunk1", "oper": "up", "ipv4": []},
        ]
        vrfs = {"_public_", "CUST_A", "__LOCAL_OAM_VPN__"}

        res = gwcheck.plan(
            {
                "action": "create",
                "admin": "admin",
                "name": "GW_NEW",
                "dest": "172.16.10.2",
                "source": "172.16.10.1",
                "interface": "Eth-Trunk1.100",
                "frequency": 20,
                "probe_count": 3,
                "interval": 4,
                "timeout": 3,
                "fail_percent": 50,
                "description": "Primary uplink",
                "start_now": True,
            },
            tests,
            [],
            ifaces,
            vrfs,
        )
        self.assertEqual(res["summary"], "Tambah NQA admin/GW_NEW → 172.16.10.2")
        self.assertTrue(res["start_now"])
        root = parse_stripped(gwcheck.etree.tostring(res["configs"][0]))
        self.assertEqual(root.findtext(".//ipv4-dest-address"), "172.16.10.2")
        self.assertEqual(root.findtext(".//out-if-name"), "Eth-Trunk1.100")
        self.assertEqual(root.findtext(".//frequency"), "20")

        # Validasi aturan formula frequency > (probe - 1) * interval + timeout, duplicate, VRF sistem, nexthop lintas VRF
        bad_cases = [
            {"action": "create", "admin": "admin", "name": "GW_UP", "dest": "172.16.10.2"},
            {"action": "create", "admin": "admin", "name": "BAD FREQ", "dest": "172.16.10.2"},
            {"action": "create", "admin": "admin", "name": "GW_BAD_FREQ", "dest": "172.16.10.2",
             "probe_count": 3, "interval": 4, "timeout": 3, "frequency": 11},
            {"action": "create", "admin": "admin", "name": "GW_SYS_VRF", "dest": "172.16.10.2", "vrf": "__LOCAL_OAM_VPN__"},
            {"action": "create", "admin": "admin", "name": "GW_NH_VRF", "dest": "172.16.10.2", "vrf": "CUST_A", "nexthop": "10.0.0.1"},
            {"action": "create", "admin": "admin", "name": "GW_MEM", "dest": "172.16.10.2", "interface": "GigabitEthernet0/2/0"},
        ]
        for req in bad_cases:
            with self.subTest(req=req):
                with self.assertRaises(gwcheck.NqaError):
                    gwcheck.plan(req, tests, [], ifaces, vrfs)

        tracked = [{"prefix": "0.0.0.0", "mask_length": 0, "track_admin": "admin", "track_test": "GW_UP"}]
        del_res = gwcheck.plan({"action": "delete", "admin": "admin", "name": "GW_UP"}, tests, tracked, ifaces, vrfs)
        self.assertTrue(any("0.0.0.0/0" in w for w in del_res["warnings"]))
        del_xml = gwcheck.etree.tostring(del_res["configs"][0]).decode()
        self.assertIn('nc:operation="delete"', del_xml)

        rpc_start = gwcheck.etree.tostring(gwcheck.exec_rpc("admin", "GW_NEW", "start")).decode()
        self.assertIn("<start-now/>", rpc_start)
        rpc_stop = gwcheck.etree.tostring(gwcheck.exec_rpc("admin", "GW_NEW", "stop")).decode()
        self.assertIn("<stop/>", rpc_stop)

    def test_ipv6_tracked_nqa_parse_assemble_and_plan(self):
        cfg_v6 = (
            "ip route-static 10.0.0.0 8 172.16.10.2\n"
            "ipv6 route-static :: 0 Eth-Trunk1.100 2001:db8:1::2 preference 80 track nqa admin GW6 description IPv6 GW\n"
        )
        tracked = gwcheck.parse_tracked(cfg_v6)
        self.assertEqual(len(tracked), 1)
        self.assertEqual(tracked[0]["family"], 6)
        self.assertEqual(tracked[0]["prefix"], "::")
        self.assertEqual(tracked[0]["mask_length"], 0)
        self.assertEqual(tracked[0]["track_test"], "GW6")

        nqa_v6_xml = """
        <rpc-reply xmlns="urn:ietf:params:xml:ns:netconf:base:1.0">
          <data>
            <nqa xmlns="urn:huawei:yang:huawei-nqa">
              <instances>
                <instance>
                  <admin-name>admin</admin-name>
                  <test-name>GW6</test-name>
                  <icmp-input>
                    <ipv6-dest-address>2001:db8:1::2</ipv6-dest-address>
                    <ipv6-source-address>2001:db8:1::1</ipv6-source-address>
                    <ni-name>_public_</ni-name>
                  </icmp-input>
                  <execution-policy><start-now/></execution-policy>
                </instance>
              </instances>
              <record><results/></record>
            </nqa>
          </data>
        </rpc-reply>
        """
        tests = gwcheck.parse_nqa(parse_stripped(nqa_v6_xml))
        self.assertEqual(len(tests), 1)
        self.assertEqual(tests[0]["family"], 6)
        self.assertEqual(tests[0]["dest"], "2001:db8:1::2")
        self.assertEqual(tests[0]["source"], "2001:db8:1::1")

        ifaces = [
            {"name": "Eth-Trunk1.100", "vrf": "_public_", "trunk": None, "ipv4": ["172.16.10.1/30"], "ipv6": ["2001:db8:1::1/64"]}
        ]
        res = gwcheck.plan(
            {
                "action": "create",
                "admin": "admin",
                "name": "GW6_NEW",
                "dest": "2001:db8:1::9",
                "source": "2001:db8:1::1",
                "interface": "Eth-Trunk1.100",
                "vrf": "_public_",
            },
            tests,
            tracked,
            ifaces,
            {"_public_"},
        )
        xml = gwcheck.etree.tostring(res["configs"][0]).decode()
        self.assertIn("<ipv6-dest-address>2001:db8:1::9</ipv6-dest-address>", xml)
        self.assertIn("<ipv6-source-address>2001:db8:1::1</ipv6-source-address>", xml)
        with self.assertRaises(gwcheck.NqaError):
            gwcheck.plan(
                {"action": "create", "admin": "admin", "name": "GW6_BAD", "dest": "2001:db8:1::9", "nexthop": "2001:db8:1::2"},
                tests,
                tracked,
                ifaces,
                {"_public_"},
            )
