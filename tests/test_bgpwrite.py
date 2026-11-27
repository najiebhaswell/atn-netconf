import unittest

import tests  # noqa: F401 - menambahkan webui/ ke sys.path
import bgpwrite
import ifwrite


def sample_bgp():
    return {
        "enabled": True,
        "as": "65000",
        "instances": [
            {"vrf": "_public_", "router_id": "10.255.255.1", "afs": ["ipv4uni"]},
            {"vrf": "__LOCAL_OAM_VPN__", "router_id": None, "afs": []},
        ],
        "peers": [
            {
                "vrf": "_public_",
                "family": 4,
                "address": "172.16.10.2",
                "remote_as": "65001",
                "state": "established",
                "afs": ["ipv4uni"],
            }
        ],
    }


def sample_ifaces():
    return [
        {"name": "NULL0", "trunk": None},
        {"name": "LoopBack0", "trunk": None},
        {"name": "GigabitEthernet0/2/0", "trunk": "Eth-Trunk1"},
        {"name": "Eth-Trunk1.100", "trunk": None},
    ]


class TestBgpWrite(unittest.TestCase):
    def test_create_ipv4_and_ipv6_peers_with_auto_af_merge(self):
        vrfs = {"_public_", "CUST_A"}
        # IPv4 peer pada _public_ (AF ipv4uni sudah aktif -> tidak perlu merge <afs>)
        res4 = bgpwrite.plan(
            {
                "action": "create",
                "vrf": "_public_",
                "address": "10.255.255.2",
                "remote_as": "65000",
                "local_if": "LoopBack0",
                "bfd": True,
                "nexthop_local": True,
                "import_policy": "POL_IN",
                "export_policy": "POL_OUT",
            },
            sample_bgp(),
            sample_ifaces(),
            vrfs,
        )
        xml4 = ifwrite.pretty(res4["configs"])
        self.assertIn('<peer nc:operation="create">', xml4)
        self.assertIn("<address>10.255.255.2</address>", xml4)
        self.assertIn("<type>ipv4uni</type>", xml4)
        self.assertIn("<local-if-name>LoopBack0</local-if-name>", xml4)
        self.assertIn("<nexthop-configure>local</nexthop-configure>", xml4)
        self.assertNotIn('<af nc:operation="merge">', xml4)

        # IPv6 peer pada _public_ (AF ipv6uni belum aktif -> otomatis merge <af> ipv6uni)
        res6 = bgpwrite.plan(
            {
                "action": "create",
                "vrf": "_public_",
                "address": "2001:db8:1::2",
                "remote_as": "65002",
                "description": "Peer IPv6",
                "ebgp_max_hop": "2",
            },
            sample_bgp(),
            sample_ifaces(),
            vrfs,
        )
        xml6 = ifwrite.pretty(res6["configs"])
        self.assertTrue(any("ipv6uni" in w for w in res6["warnings"]))
        self.assertIn('<af nc:operation="merge">', xml6)
        self.assertIn("<type>ipv6uni</type>", xml6)
        self.assertIn("<ipv6-unicast/>", xml6)
        self.assertIn("<address>2001:db8:1::2</address>", xml6)
        self.assertIn("<ebgp-max-hop>2</ebgp-max-hop>", xml6)

    def test_delete_peer_warns_when_established(self):
        res = bgpwrite.plan(
            {"action": "delete", "vrf": "_public_", "address": "172.16.10.2"},
            sample_bgp(),
            sample_ifaces(),
            {"_public_"},
        )
        self.assertTrue(any("established" in w for w in res["warnings"]))
        xml = ifwrite.pretty(res["configs"])
        self.assertIn('<peer nc:operation="delete">', xml)
        self.assertIn("<address>172.16.10.2</address>", xml)

    def test_rejects_invalid_bgp_inputs(self):
        bad = [
            {"action": "create", "vrf": "_public_", "address": "fe80::1", "remote_as": "65001"},
            {"action": "create", "vrf": "_public_", "address": "172.16.10.2", "remote_as": "65001"},
            {"action": "create", "vrf": "_public_", "address": "2001:db8::2", "remote_as": "0"},
            {"action": "create", "vrf": "__LOCAL_OAM_VPN__", "address": "2001:db8::2", "remote_as": "65001"},
            {"action": "create", "vrf": "CUST_A", "address": "2001:db8::2", "remote_as": "65001", "af": "ipv6vpn"},
            {"action": "create", "vrf": "_public_", "address": "2001:db8::2", "remote_as": "65001", "local_if": "GigabitEthernet0/2/0"},
            {"action": "delete", "vrf": "_public_", "address": "2001:db8::99"},
        ]
        for req in bad:
            with self.subTest(req=req):
                with self.assertRaises(bgpwrite.BgpError):
                    bgpwrite.plan(req, sample_bgp(), sample_ifaces(), {"_public_", "CUST_A", "__LOCAL_OAM_VPN__"})

    def test_edit_peer_filters_and_communities(self):
        bgp = sample_bgp()
        bgp["peers"][0]["af_details"] = [
            {
                "type": "ipv4uni",
                "import_policy": "RP_OLD",
                "export_policy": None,
                "import_ip_prefix": "PFX4_OLD",
                "export_ip_prefix": None,
                "import_as_path_filter": None,
                "export_as_path_filter": None,
                "advertise_community": True,
                "advertise_ext_community": False,
                "advertise_large_community": False,
                "nexthop_local": True,
            }
        ]
        res = bgpwrite.plan(
            {
                "action": "edit",
                "vrf": "_public_",
                "address": "172.16.10.2",
                "remote_as": "65001",
                "af": "ipv4uni",
                "advertise_community": True,
                "advertise_large_community": True,
                "nexthop_local": False,
                "import_policy": "",
                "export_policy": "RP_OUT",
                "import_ip_prefix": "",
                "export_ip_prefix": "PFX4_OUT",
                "import_as_path_filter": "AS_IN",
            },
            bgp,
            sample_ifaces(),
            {"_public_"},
        )
        xml = ifwrite.pretty(res["configs"])
        self.assertIn('<peer nc:operation="merge">', xml)
        self.assertIn("<advertise-community>true</advertise-community>", xml)
        self.assertIn("<advertise-large-community>true</advertise-large-community>", xml)
        self.assertIn('<nexthop-configure nc:operation="delete"/>', xml)
        self.assertIn('<import-policy nc:operation="delete"/>', xml)
        self.assertIn("<export-policy>RP_OUT</export-policy>", xml)
        self.assertIn('<import-ip-prefix nc:operation="delete"/>', xml)
        self.assertIn("<export-ip-prefix>PFX4_OUT</export-ip-prefix>", xml)
        self.assertIn("<import-as-path-filter>AS_IN</import-as-path-filter>", xml)
