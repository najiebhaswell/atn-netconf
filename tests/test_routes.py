import unittest

from tests.helpers import parse_stripped
import routes


STATIC_XML = """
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
                <static-routing>
                  <unicast-routes>
                    <unicast-route>
                      <topology-name>base</topology-name>
                      <prefix>0.0.0.0</prefix>
                      <mask-length>0</mask-length>
                      <interface-name>Eth-Trunk1.100</interface-name>
                      <vpn-destination-name>_public_</vpn-destination-name>
                      <next-hop>172.16.10.2</next-hop>
                      <preference>60</preference>
                      <description>Primary GW</description>
                    </unicast-route>
                    <unicast-route>
                      <topology-name>base</topology-name>
                      <prefix>192.0.2.0</prefix>
                      <mask-length>24</mask-length>
                      <interface-name>NULL0</interface-name>
                      <vpn-destination-name>_public_</vpn-destination-name>
                      <next-hop>0.0.0.0</next-hop>
                      <preference>60</preference>
                      <no-advertise>true</no-advertise>
                    </unicast-route>
                  </unicast-routes>
                </static-routing>
              </routing>
            </af>
          </afs>
        </instance>
      </instances>
    </network-instance>
  </data>
</rpc-reply>
"""

RIB_XML = """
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
                            <prefix>0.0.0.0</prefix>
                            <mask-length>0</mask-length>
                            <protocol-type>static</protocol-type>
                            <preference>60</preference>
                            <cost>0</cost>
                            <nexthop>172.16.10.2</nexthop>
                            <interface-name>Eth-Trunk1.100</interface-name>
                            <active>true</active>
                            <state>Active</state>
                          </ipv4-unicast-route>
                          <ipv4-unicast-route>
                            <prefix>10.20.0.0</prefix>
                            <mask-length>24</mask-length>
                            <protocol-type>ospf</protocol-type>
                            <preference>10</preference>
                            <cost>20</cost>
                            <nexthop>172.16.10.2</nexthop>
                            <interface-name>Eth-Trunk1.100</interface-name>
                            <active>true</active>
                            <state>Active</state>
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


def sample_ifaces():
    return [
        {"name": "Ethernet0/0/0", "vrf": "__LOCAL_OAM_VPN__", "trunk": None, "ipv4": ["10.1.1.201/24"]},
        {"name": "Eth-Trunk1.100", "vrf": "_public_", "trunk": None, "ipv4": ["172.16.10.1/30"]},
        {"name": "GigabitEthernet0/2/0", "vrf": "_public_", "trunk": "Eth-Trunk1", "ipv4": []},
    ]


class TestRoutes(unittest.TestCase):
    def test_parse_static_rib_and_enrich(self):
        statics = routes.parse_static(parse_stripped(STATIC_XML))
        self.assertEqual(len(statics), 2)
        self.assertEqual(statics[0]["nexthop"], "172.16.10.2")
        self.assertIsNone(statics[1]["nexthop"])
        self.assertTrue(statics[1]["no_advertise"])

        rib, total = routes.parse_rib(parse_stripped(RIB_XML))
        self.assertEqual(total, 2)
        tracked = [
            {
                "vrf": "_public_",
                "prefix": "0.0.0.0",
                "mask_length": 0,
                "interface": "Eth-Trunk1.100",
                "nexthop": "172.16.10.2",
                "track_admin": "admin",
                "track_test": "GW1",
            }
        ]
        gw = [{"admin": "admin", "name": "GW1", "health": "up"}]
        enriched = routes.enrich(statics, tracked, rib, gw)
        self.assertEqual(enriched[0]["track_nqa"], "admin/GW1")
        self.assertEqual(enriched[0]["track_health"], "up")
        self.assertTrue(enriched[0]["active"])
        self.assertFalse(enriched[1]["in_rib"])

    def test_plan_create_netconf_and_normalization(self):
        statics = routes.enrich(routes.parse_static(parse_stripped(STATIC_XML)), [], [], [])
        rib, _ = routes.parse_rib(parse_stripped(RIB_XML))
        res = routes.plan(
            {
                "action": "create",
                "vrf": "_public_",
                "prefix": "10.20.0.5/24",
                "interface": "Eth-Trunk1.100",
                "nexthop": "172.16.10.2",
                "preference": "60",
                "description": "to customer",
            },
            statics,
            sample_ifaces(),
            {"_public_", "__LOCAL_OAM_VPN__"},
            "10.1.1.201",
            rib=rib,
        )
        self.assertEqual(res["path"], "netconf")
        self.assertTrue(any("dinormalisasi" in w for w in res["warnings"]))
        self.assertTrue(any("ospf" in w and "lebih lemah" in w for w in res["warnings"]))
        self.assertIn("10.20.0.0/24", res["summary"])

    def test_plan_cli_path_when_track_nqa_present_or_modified(self):
        statics = routes.enrich(
            routes.parse_static(parse_stripped(STATIC_XML)),
            [
                {
                    "vrf": "_public_",
                    "prefix": "0.0.0.0",
                    "mask_length": 0,
                    "interface": "Eth-Trunk1.100",
                    "nexthop": "172.16.10.2",
                    "track_admin": "admin",
                    "track_test": "GW1",
                }
            ],
            [],
            [],
        )
        nqa_tests = [
            {"admin": "admin", "name": "GW1", "type": "icmp", "dest": "172.16.10.2", "health": "up"},
            {"admin": "admin", "name": "TCP1", "type": "tcp", "dest": "172.16.10.2", "health": "up"},
        ]
        # Edit key pada route ber-track: harus undo yang lama + tulis ulang lengkap dengan track
        res = routes.plan(
            {
                "action": "edit",
                "id": statics[0]["id"],
                "vrf": "_public_",
                "prefix": "0.0.0.0/0",
                "interface": "Eth-Trunk1.100",
                "nexthop": "172.16.10.3",
                "preference": 80,
                "description": "Backup GW",
            },
            statics,
            sample_ifaces(),
            {"_public_"},
            "10.1.1.201",
            nqa_tests=nqa_tests,
        )
        self.assertEqual(res["path"], "cli")
        self.assertEqual(len(res["lines"]), 2)
        self.assertEqual(res["lines"][0], "undo ip route-static 0.0.0.0 0.0.0.0 Eth-Trunk1.100 172.16.10.2")
        self.assertIn("track nqa admin GW1", res["lines"][1])
        self.assertIn("preference 80", res["lines"][1])

        # Track non-ICMP harus ditolak
        with self.assertRaises(routes.RouteError):
            routes.plan(
                {
                    "action": "create",
                    "vrf": "_public_",
                    "prefix": "10.30.0.0/24",
                    "nexthop": "172.16.10.2",
                    "track": "admin/TCP1",
                },
                statics,
                sample_ifaces(),
                {"_public_"},
                "10.1.1.201",
                nqa_tests=nqa_tests,
            )

    def test_plan_rejects_invalid_combinations_and_protected_vrf(self):
        statics = routes.enrich(routes.parse_static(parse_stripped(STATIC_XML)), [], [], [])
        with self.assertRaises(routes.RouteError):
            routes.plan(
                {"action": "create", "vrf": "__LOCAL_OAM_VPN__", "prefix": "10.0.0.0/8", "interface": "NULL0"},
                statics,
                sample_ifaces(),
                {"_public_", "__LOCAL_OAM_VPN__"},
                "10.1.1.201",
            )
        with self.assertRaises(routes.RouteError):
            routes.plan(
                {"action": "create", "vrf": "_public_", "prefix": "10.0.0.0/8", "interface": "NULL0", "nexthop": "172.16.10.2"},
                statics,
                sample_ifaces(),
                {"_public_"},
                "10.1.1.201",
            )
        with self.assertRaises(routes.RouteError):
            routes.plan(
                {"action": "create", "vrf": "_public_", "prefix": "10.0.0.0/8", "nexthop": "172.16.10.1"},
                statics,
                sample_ifaces(),
                {"_public_"},
                "10.1.1.201",
            )
        with self.assertRaises(routes.RouteError):
            routes.plan(
                {"action": "create", "vrf": "_public_", "prefix": "10.0.0.0/8", "interface": "GigabitEthernet0/2/0"},
                statics,
                sample_ifaces(),
                {"_public_"},
                "10.1.1.201",
            )

    def test_ipv6_static_rib_parse_netconf_and_cli_track(self):
        v6_static_xml = """
        <rpc-reply xmlns="urn:ietf:params:xml:ns:netconf:base:1.0">
          <data>
            <network-instance xmlns="urn:huawei:yang:huawei-network-instance">
              <instances><instance><name>_public_</name>
                <afs xmlns="urn:huawei:yang:huawei-l3vpn"><af><type>ipv6-unicast</type>
                  <routing xmlns="urn:huawei:yang:huawei-routing"><static-routing><unicast-routes>
                    <unicast-route>
                      <topology-name>base</topology-name><prefix>::</prefix><mask-length>0</mask-length>
                      <interface-name>Eth-Trunk1.100</interface-name><vpn-destination-name>_public_</vpn-destination-name>
                      <next-hop>2001:db8:1::2</next-hop><preference>60</preference>
                    </unicast-route>
                  </unicast-routes></static-routing></routing>
                </af></afs>
              </instance></instances>
            </network-instance>
          </data>
        </rpc-reply>
        """
        v6_rib_xml = """
        <rpc-reply xmlns="urn:ietf:params:xml:ns:netconf:base:1.0">
          <data>
            <network-instance xmlns="urn:huawei:yang:huawei-network-instance">
              <instances><instance><name>_public_</name>
                <afs xmlns="urn:huawei:yang:huawei-l3vpn"><af><type>ipv6-unicast</type>
                  <routing xmlns="urn:huawei:yang:huawei-routing"><routing-manage><topologys><topology>
                    <name>base</name><routes><ipv6-unicast-routes><ipv6-unicast-route>
                      <prefix>2001:db8:1::</prefix><mask-length>64</mask-length><protocol-type>direct</protocol-type>
                      <preference>0</preference><cost>0</cost><interface-name>Eth-Trunk1.100</interface-name>
                      <nexthop>::</nexthop><flag>RD</flag><active>true</active><state>active adv</state>
                    </ipv6-unicast-route></ipv6-unicast-routes></routes>
                  </topology></topologys></routing-manage></routing>
                </af></afs>
              </instance></instances>
            </network-instance>
          </data>
        </rpc-reply>
        """
        self.assertIn("ipv6-unicast", routes.rib_filter(family=6)[0])
        statics = routes.parse_static(parse_stripped(v6_static_xml))
        self.assertEqual(len(statics), 1)
        self.assertEqual(statics[0]["family"], 6)
        self.assertEqual(statics[0]["nexthop"], "2001:db8:1::2")
        rib, total = routes.parse_rib(parse_stripped(v6_rib_xml))
        self.assertEqual(total, 1)
        self.assertEqual(rib[0]["family"], 6)
        statics = routes.enrich(statics, [], rib, [])

        ifaces = sample_ifaces()
        ifaces[1]["ipv6"] = ["2001:db8:1::1/64"]

        # Create NULL0 IPv6 lewat NETCONF -> next-hop wajib ::
        null_plan = routes.plan(
            {"action": "create", "vrf": "_public_", "prefix": "2001:db8:2::/48", "interface": "NULL0"},
            statics,
            ifaces,
            {"_public_"},
            "10.1.1.201",
        )
        self.assertEqual(null_plan["path"], "netconf")
        xml = routes.etree.tostring(null_plan["configs"][0]).decode()
        self.assertIn("<type>ipv6-unicast</type>", xml)
        self.assertIn("<next-hop>::</next-hop>", xml)

        # permanent tidak didukung pada IPv6 static route
        with self.assertRaises(routes.RouteError):
            routes.plan(
                {"action": "create", "vrf": "_public_", "prefix": "2001:db8:3::/48", "nexthop": "2001:db8:1::2", "permanent": True},
                statics,
                ifaces,
                {"_public_"},
                "10.1.1.201",
            )

        # Create IPv6 tracked route lewat CLI
        cli_plan = routes.plan(
            {
                "action": "create",
                "vrf": "_public_",
                "prefix": "2001:db8:9::/48",
                "interface": "Eth-Trunk1.100",
                "nexthop": "2001:db8:1::2",
                "preference": "70",
                "track": "admin/GW6",
            },
            statics,
            ifaces,
            {"_public_"},
            "10.1.1.201",
            nqa_tests=[{"admin": "admin", "name": "GW6", "type": "icmp", "dest": "2001:db8:1::2", "health": "down"}],
        )
        self.assertEqual(cli_plan["path"], "cli")
        self.assertEqual(
            cli_plan["lines"][0],
            "ipv6 route-static 2001:db8:9:: 48 Eth-Trunk1.100 2001:db8:1::2 preference 70 track nqa admin GW6",
        )
