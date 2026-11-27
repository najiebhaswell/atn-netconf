import unittest

from tests.helpers import ROOT, parse_stripped
import ifwrite


def sample_ifaces():
    return [
        {
            "name": "NULL0",
            "type": "NULL",
            "class": "main-interface",
            "parent": None,
            "physical": False,
            "trunk": None,
            "description": "",
            "admin": "up",
            "oper": "up",
            "mtu": 1500,
            "vrf": "_public_",
            "ipv4": [],
            "ipv4_main": None,
            "ipv4_sub": [],
            "encap": None,
            "qinq": None,
            "trunk_cfg": None,
        },
        {
            "name": "Ethernet0/0/0",
            "type": "MEth",
            "class": "main-interface",
            "parent": None,
            "physical": True,
            "trunk": None,
            "description": "OAM",
            "admin": "up",
            "oper": "up",
            "mtu": 1500,
            "vrf": "__LOCAL_OAM_VPN__",
            "ipv4": ["10.1.1.201/24"],
            "ipv4_main": "10.1.1.201/24",
            "ipv4_sub": [],
            "encap": None,
            "qinq": None,
            "trunk_cfg": None,
        },
        {
            "name": "GigabitEthernet0/2/0",
            "type": "GigabitEthernet",
            "class": "main-interface",
            "parent": None,
            "physical": True,
            "trunk": "Eth-Trunk1",
            "description": "member trunk",
            "admin": "up",
            "oper": "up",
            "mtu": 1500,
            "vrf": "_public_",
            "ipv4": [],
            "ipv4_main": None,
            "ipv4_sub": [],
            "encap": None,
            "qinq": None,
            "trunk_cfg": None,
        },
        {
            "name": "GigabitEthernet0/2/1",
            "type": "GigabitEthernet",
            "class": "main-interface",
            "parent": None,
            "physical": True,
            "trunk": None,
            "description": "spare port",
            "admin": "up",
            "oper": "down",
            "mtu": 1500,
            "vrf": "_public_",
            "ipv4": [],
            "ipv4_main": None,
            "ipv4_sub": [],
            "encap": None,
            "qinq": None,
            "trunk_cfg": None,
        },
        {
            "name": "GigabitEthernet0/2/2",
            "type": "GigabitEthernet",
            "class": "main-interface",
            "parent": None,
            "physical": True,
            "trunk": None,
            "description": "has ip",
            "admin": "up",
            "oper": "up",
            "mtu": 1500,
            "vrf": "_public_",
            "ipv4": ["192.0.2.1/30"],
            "ipv4_main": "192.0.2.1/30",
            "ipv4_sub": [],
            "encap": None,
            "qinq": None,
            "trunk_cfg": None,
        },
        {
            "name": "Eth-Trunk1",
            "type": "Eth-Trunk",
            "class": "main-interface",
            "parent": None,
            "physical": False,
            "trunk": None,
            "description": "Uplink",
            "admin": "up",
            "oper": "up",
            "mtu": 1500,
            "vrf": "_public_",
            "ipv4": [],
            "ipv4_main": None,
            "ipv4_sub": [],
            "encap": None,
            "qinq": None,
            "trunk_cfg": {
                "mode": "static",
                "hash": "ip",
                "min_up": 1,
                "max_up": 8,
                "up_members": 1,
                "member_num": 1,
                "max_bandwidth": 1000000000,
                "lacp_timeout": "slow",
                "lacp_preempt": False,
                "lacp_preempt_delay": 30,
                "lacp_max_active": 8,
                "members": [{"name": "GigabitEthernet0/2/0", "status": "up", "weight": 1, "lacp": "selected"}],
            },
        },
        {
            "name": "Eth-Trunk1.100",
            "type": "Eth-Trunk",
            "class": "sub-interface",
            "parent": "Eth-Trunk1",
            "physical": False,
            "trunk": None,
            "description": "Customer A",
            "admin": "up",
            "oper": "up",
            "mtu": 1500,
            "vrf": "_public_",
            "vlan": 100,
            "ipv4": ["172.16.10.1/30"],
            "ipv4_main": "172.16.10.1/30",
            "ipv4_sub": [],
            "encap": "dot1q",
            "qinq": None,
            "trunk_cfg": None,
        },
        {
            "name": "LoopBack0",
            "type": "LoopBack",
            "class": "main-interface",
            "parent": None,
            "physical": False,
            "trunk": None,
            "description": "router id",
            "admin": "up",
            "oper": "up",
            "mtu": 1500,
            "vrf": "_public_",
            "ipv4": ["10.255.255.1/32"],
            "ipv4_main": "10.255.255.1/32",
            "ipv4_sub": [],
            "encap": None,
            "qinq": None,
            "trunk_cfg": None,
        },
    ]


def sample_peers():
    return [
        {"address": "172.16.10.2", "description": "CUST-A", "remote_as": "65001", "state": "established"},
    ]


class TestIfWrite(unittest.TestCase):
    def test_protected_names_includes_mgmt_system_vpn_and_parent(self):
        ifaces = sample_ifaces() + [
            {"name": "GigabitEthernet0/2/9", "parent": None, "vrf": "_public_", "ipv4": []},
            {"name": "GigabitEthernet0/2/9.10", "parent": "GigabitEthernet0/2/9", "vrf": "__dcn_vpn__", "ipv4": []},
        ]
        prot = ifwrite.protected_names(ifaces, "10.1.1.201")
        self.assertEqual(prot, {"Ethernet0/0/0", "GigabitEthernet0/2/9", "GigabitEthernet0/2/9.10"})

    def test_create_loopback_and_xml_escaping(self):
        name, cfgs, warns, summary = ifwrite.plan(
            {"action": "create", "kind": "loopback", "number": 10, "description": "a&b<c>", "ipv4": "10.10.10.10/32"},
            sample_ifaces(),
            sample_peers(),
            "10.1.1.201",
        )
        self.assertEqual(name, "LoopBack10")
        self.assertEqual(warns, [])
        self.assertIn("Tambah LoopBack10", summary)
        xml = ifwrite.pretty(cfgs)
        self.assertIn('nc:operation="create"', xml)
        self.assertIn("a&amp;b&lt;c&gt;", xml)
        self.assertIn("<mask>255.255.255.255</mask>", xml)

    def test_create_subinterface_qinq_and_validation(self):
        name, cfgs, warns, summary = ifwrite.plan(
            {
                "action": "create",
                "kind": "sub-interface",
                "parent": "Eth-Trunk1",
                "number": 500,
                "encap": "qinq",
                "qinq_vids": ["1025 500"],
                "qinq_rt": True,
                "qinq_arp": True,
                "ipv4": "10.90.80.1/30",
            },
            sample_ifaces(),
            sample_peers(),
            "10.1.1.201",
        )
        self.assertEqual(name, "Eth-Trunk1.500")
        self.assertEqual(warns, [])
        xml = ifwrite.pretty(cfgs)
        self.assertIn("<pe-vlan-begin>1025</pe-vlan-begin>", xml)
        self.assertIn("<tag>rt-protocol</tag>", xml)

        with self.assertRaises(ifwrite.PlanError):
            ifwrite.plan(
                {
                    "action": "create",
                    "kind": "sub-interface",
                    "parent": "Eth-Trunk1",
                    "number": 501,
                    "encap": "qinq",
                    "qinq_vids": ["1025 500-510"],
                    "qinq_rt": True,
                },
                sample_ifaces(),
                sample_peers(),
                "10.1.1.201",
            )

    def test_create_subinterface_rejects_trunk_member_and_protected(self):
        with self.assertRaises(ifwrite.PlanError):
            ifwrite.plan(
                {"action": "create", "kind": "sub-interface", "parent": "GigabitEthernet0/2/0", "number": 10},
                sample_ifaces(),
                sample_peers(),
                "10.1.1.201",
            )
        with self.assertRaises(ifwrite.PlanError):
            ifwrite.plan(
                {"action": "create", "kind": "sub-interface", "parent": "Ethernet0/0/0", "number": 10},
                sample_ifaces(),
                sample_peers(),
                "10.1.1.201",
            )

    def test_create_eth_trunk_and_member_guards(self):
        name, cfgs, warns, summary = ifwrite.plan(
            {
                "action": "create",
                "kind": "eth-trunk",
                "number": 20,
                "mode": "static",
                "hash": "l4",
                "min_up": 1,
                "lacp_timeout": "fast",
                "lacp_preempt": True,
                "lacp_preempt_delay": 10,
                "lacp_max_active": 2,
                "members": ["GigabitEthernet0/2/1"],
            },
            sample_ifaces(),
            sample_peers(),
            "10.1.1.201",
        )
        self.assertEqual(name, "Eth-Trunk20")
        xml = ifwrite.pretty(cfgs)
        self.assertIn("<work-mode>static</work-mode>", xml)
        self.assertIn("<receive-timeout-type>fast</receive-timeout-type>", xml)
        self.assertIn("<name>GigabitEthernet0/2/1</name>", xml)

        with self.assertRaises(ifwrite.PlanError):
            ifwrite.plan(
                {"action": "create", "kind": "eth-trunk", "number": 21, "members": ["GigabitEthernet0/2/2"]},
                sample_ifaces(),
                sample_peers(),
                "10.1.1.201",
            )

    def test_edit_encap_switch_emits_two_configs_and_bgp_warning(self):
        name, cfgs, warns, summary = ifwrite.plan(
            {
                "action": "edit",
                "name": "Eth-Trunk1.100",
                "encap": "qinq",
                "qinq_vids": ["200 100"],
                "qinq_rt": True,
                "qinq_arp": True,
            },
            sample_ifaces(),
            sample_peers(),
            "10.1.1.201",
        )
        self.assertEqual(name, "Eth-Trunk1.100")
        self.assertEqual(len(cfgs), 2)
        self.assertTrue(any("172.16.10.2" in w for w in warns))
        xml = ifwrite.pretty(cfgs)
        self.assertIn('<vlan-type-dot1q nc:operation="delete"/>', xml)
        self.assertIn("<qinq-termination>", xml)

    def test_edit_ipv4_diff_and_validations(self):
        ifaces = sample_ifaces()
        ifaces[7]["ipv4_sub"] = ["10.255.254.1/32"]
        ifaces[7]["ipv4"] = ["10.255.255.1/32", "10.255.254.1/32"]
        _, cfgs, _, summary = ifwrite.plan(
            {"action": "edit", "name": "LoopBack0", "ipv4": "10.255.255.1/32", "ipv4_sub": ["10.255.253.1/32"]},
            ifaces,
            sample_peers(),
            "10.1.1.201",
        )
        xml = ifwrite.pretty(cfgs)
        self.assertIn("tambah sub 10.255.253.1/32", summary)
        self.assertIn("hapus sub 10.255.254.1/32", summary)
        self.assertIn('<address nc:operation="delete">', xml)
        self.assertIn("<ip>10.255.254.1</ip>", xml)
        self.assertIn('<address nc:operation="create">', xml)
        self.assertIn("<ip>10.255.253.1</ip>", xml)

        with self.assertRaises(ifwrite.PlanError):
            ifwrite.plan({"action": "edit", "name": "LoopBack0", "ipv4": "172.16.10.0/30"}, sample_ifaces(), [], "10.1.1.201")
        with self.assertRaises(ifwrite.PlanError):
            ifwrite.plan({"action": "edit", "name": "LoopBack0", "ipv4": "", "ipv4_sub": ["10.1.1.1/32"]}, sample_ifaces(), [], "10.1.1.201")

    def test_delete_rules(self):
        with self.assertRaises(ifwrite.PlanError):
            ifwrite.plan({"action": "delete", "name": "NULL0"}, sample_ifaces(), [], "10.1.1.201")
        with self.assertRaises(ifwrite.PlanError):
            ifwrite.plan({"action": "delete", "name": "GigabitEthernet0/2/1"}, sample_ifaces(), [], "10.1.1.201")
        with self.assertRaises(ifwrite.PlanError):
            ifwrite.plan({"action": "delete", "name": "Eth-Trunk1"}, sample_ifaces(), [], "10.1.1.201")

        name, cfgs, warns, _ = ifwrite.plan({"action": "delete", "name": "Eth-Trunk1.100"}, sample_ifaces(), sample_peers(), "10.1.1.201")
        self.assertEqual(name, "Eth-Trunk1.100")
        self.assertTrue(any("172.16.10.2" in w for w in warns))
        self.assertIn('nc:operation="delete"', ifwrite.pretty(cfgs))

    @unittest.skipUnless((ROOT / "scratch" / "ifm.xml").exists() and (ROOT / "scratch" / "bgp.xml").exists(), "scratch XML tidak tersedia")
    def test_scratch_snapshot_compatibility(self):
        import app

        ifm_root = parse_stripped((ROOT / "scratch" / "ifm.xml").read_text())
        bgp_root = parse_stripped((ROOT / "scratch" / "bgp.xml").read_text())
        orig_get = app.dev.get
        try:
            app.dev.get = lambda flt, max_age=0: (ifm_root if flt == app.FILTER_IFM else bgp_root, 0.0)
            ifaces, _ = app.load_interfaces()
            peers = app.load_bgp()["peers"]
        finally:
            app.dev.get = orig_get
        prot = ifwrite.protected_names(ifaces, app.HOST)
        self.assertIn("Ethernet0/0/0", prot)
        self.assertGreater(len(ifaces), 5)
        self.assertGreaterEqual(len(peers), 1)

    def test_create_and_edit_ipv6_diff_and_bgp_impact(self):
        ifaces = sample_ifaces()
        for iface in ifaces:
            iface.setdefault("ipv6", [])
            iface.setdefault("ipv6_auto_ll", False)
            if iface["name"] == "Eth-Trunk1.100":
                iface["ipv6"] = ["2001:db8:1::1/64"]
                iface["ipv6_auto_ll"] = True

        # Create LoopBack1 dengan IPv6 global + auto-link-local
        name, cfgs, _, summary = ifwrite.plan(
            {"action": "create", "kind": "loopback", "number": 1, "ipv6": ["2001:db8:ff::1/128"], "ipv6_auto_ll": True},
            ifaces,
            [],
            "10.1.1.201",
        )
        self.assertEqual(name, "LoopBack1")
        self.assertIn("2001:db8:ff::1/128", summary)
        cxml = ifwrite.pretty(cfgs)
        self.assertIn("<auto-link-local>true</auto-link-local>", cxml)
        self.assertIn("<ip>2001:db8:ff::1</ip>", cxml)
        self.assertIn("<prefix-length>128</prefix-length>", cxml)

        # Edit Eth-Trunk1.100: ganti IPv6 dengan peer BGP IPv6 yang terdampak
        peers = [{"address": "2001:db8:1::2", "remote_as": "65002", "vrf": "_public_", "state": "established"}]
        _, ecfgs, warns, esum = ifwrite.plan(
            {
                "action": "edit",
                "name": "Eth-Trunk1.100",
                "ipv4": "172.16.10.1/30",
                "ipv6": ["2001:db8:2::1/64"],
                "ipv6_auto_ll": True,
            },
            ifaces,
            peers,
            "10.1.1.201",
        )
        exml = ifwrite.pretty(ecfgs)
        self.assertTrue(any("2001:db8:1::2" in w for w in warns))
        self.assertIn("tambah IPv6 2001:db8:2::1/64", esum)
        self.assertIn("hapus IPv6 2001:db8:1::1/64", esum)
        self.assertIn('<address nc:operation="delete">', exml)
        self.assertIn("<ip>2001:db8:1::1</ip>", exml)
        self.assertIn('<address nc:operation="create">', exml)
        self.assertIn("<ip>2001:db8:2::1</ip>", exml)

        # Link-local dan overlap IPv6 (dalam interface yg sama -> error; antar interface -> warning)
        with self.assertRaises(ifwrite.PlanError):
            ifwrite.plan({"action": "edit", "name": "LoopBack0", "ipv6": ["fe80::1/64"]}, ifaces, [], "10.1.1.201")
        with self.assertRaises(ifwrite.PlanError):
            ifwrite.plan({"action": "edit", "name": "LoopBack0", "ipv6": ["2001:db8:3::1/64", "2001:db8:3::2/64"]}, ifaces, [], "10.1.1.201")
        _, _, ov_warns, _ = ifwrite.plan({"action": "edit", "name": "LoopBack0", "ipv6": ["2001:db8:1::5/64"]}, ifaces, [], "10.1.1.201")
        self.assertTrue(any("tumpang tindih" in w for w in ov_warns))

    def test_bulk_edit_and_bulk_delete(self):
        ifaces = sample_ifaces()
        peers = [{"address": "172.16.10.2", "remote_as": "65001", "vrf": "_public_", "state": "established"}]

        # Bulk disable port spare + sub-interface (Eth-Trunk1.100 membawa peer BGP, GE0/2/0 anggota trunk)
        _, cfgs, warns, summary = ifwrite.plan(
            {"action": "bulk_edit", "names": ["GigabitEthernet0/2/1", "Eth-Trunk1.100", "GigabitEthernet0/2/0"], "admin": "down"},
            ifaces,
            peers,
            "10.1.1.201",
        )
        xml = ifwrite.pretty(cfgs)
        self.assertEqual(len(cfgs), 1)
        self.assertIn("Bulk ubah 3 interface", summary)
        self.assertIn("<name>GigabitEthernet0/2/1</name>", xml)
        self.assertIn("<admin-status>down</admin-status>", xml)
        self.assertTrue(any("172.16.10.2" in w for w in warns))
        self.assertTrue(any("anggota Eth-Trunk1" in w for w in warns))

        # Interface dilindungi atau NULL0 ditolak
        with self.assertRaises(ifwrite.PlanError):
            ifwrite.plan({"action": "bulk_edit", "names": ["Ethernet0/0/0", "GigabitEthernet0/2/1"], "admin": "down"}, ifaces, [], "10.1.1.201")
        with self.assertRaises(ifwrite.PlanError):
            ifwrite.plan({"action": "bulk_edit", "names": ["NULL0"], "admin": "down"}, ifaces, [], "10.1.1.201")

        # Bulk delete: menolak port fisik, tetapi mengizinkan hapus parent+sub bila sub ikut dipilih (sub dihapus lebih dulu)
        with self.assertRaises(ifwrite.PlanError):
            ifwrite.plan({"action": "bulk_delete", "names": ["GigabitEthernet0/2/1"]}, ifaces, [], "10.1.1.201")
        _, dcfgs, dwarns, dsum = ifwrite.plan(
            {"action": "bulk_delete", "names": ["Eth-Trunk1", "Eth-Trunk1.100"]},
            ifaces,
            peers,
            "10.1.1.201",
        )
        self.assertEqual(len(dcfgs), 2)
        self.assertIn("Eth-Trunk1.100", ifwrite.pretty(dcfgs[0]))
        self.assertIn("Eth-Trunk1", ifwrite.pretty(dcfgs[1]))
        self.assertIn("Bulk hapus 2 interface", dsum)
        self.assertTrue(any("172.16.10.2" in w for w in dwarns))

