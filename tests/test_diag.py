import unittest

import tests  # noqa: F401 - menambahkan webui/ ke sys.path
import diag


class TestDiag(unittest.TestCase):
    def setUp(self):
        self.ifaces = {"Eth-Trunk1", "Eth-Trunk1.100", "LoopBack0"}
        self.vrfs = {"_public_", "CUST_A", "__LOCAL_OAM_VPN__"}

    def test_spec_json_has_all_families(self):
        spec = diag.spec_json()
        self.assertEqual(
            set(spec.keys()),
            {"ping4", "tracert4", "ping6", "tracert6", "route4", "route6", "bgp_route4", "bgp_route6"},
        )
        self.assertTrue(any(o["key"] == "count" and o["min"] == 1 for o in spec["ping4"]))
        self.assertTrue(any(o["key"] == "protocol" and "bgp" in (o["choices"] or []) for o in spec["route4"]))

    def test_build_ping4_command_with_options_and_vrf(self):
        cmd = diag.build_command(
            {
                "tool": "ping",
                "dest": "8.8.8.8",
                "vrf": "CUST_A",
                "options": {
                    "count": 4,
                    "size": 1400,
                    "source": "10.0.0.1",
                    "interface": "Eth-Trunk1.100",
                    "pad": "ff0a",
                    "df": True,
                    "quiet": True,
                },
            },
            self.ifaces,
            self.vrfs,
        )
        self.assertEqual(
            cmd,
            "ping -c 4 -s 1400 -a 10.0.0.1 -i Eth-Trunk1.100 -p ff0a -f -q -vpn-instance CUST_A 8.8.8.8",
        )

    def test_build_ping4_range_and_ipv6(self):
        cmd_rng = diag.build_command(
            {
                "tool": "ping",
                "dest": "1.1.1.1",
                "range": {"enabled": True, "min": 1000, "max": 1500, "step": 250},
            },
            self.ifaces,
            self.vrfs,
        )
        self.assertEqual(cmd_rng, "ping -range min 1000 max 1500 step 250 1.1.1.1")

        cmd6 = diag.build_command(
            {
                "tool": "tracert",
                "dest": "2001:db8::1",
                "vrf": "CUST_A",
                "options": {"max_ttl": 10, "mpls": True},
            },
            self.ifaces,
            self.vrfs,
        )
        self.assertEqual(cmd6, "tracert ipv6 -m 10 -v vpn-instance CUST_A 2001:db8::1")

    def test_build_command_rejections(self):
        bad_cases = [
            {"tool": "mtr", "dest": "8.8.8.8"},
            {"tool": "ping", "dest": ""},
            {"tool": "ping", "dest": "8.8.8.8; reboot"},
            {"tool": "ping", "dest": "8.8.8.8", "options": {"unknown": 1}},
            {"tool": "ping", "dest": "8.8.8.8", "options": {"brief": True, "detail": True}},
            {"tool": "ping", "dest": "8.8.8.8", "options": {"quiet": True, "verbose": True}},
            {"tool": "ping", "dest": "8.8.8.8", "options": {"count": "0"}},
            {"tool": "ping", "dest": "8.8.8.8", "options": {"size": "19"}},
            {"tool": "ping", "dest": "8.8.8.8", "options": {"source": "2001:db8::1"}},
            {"tool": "ping", "dest": "8.8.8.8", "options": {"pad": "zzzz"}},
            {"tool": "ping", "dest": "8.8.8.8", "options": {"interface": "Eth-Trunk999"}},
            {"tool": "ping", "dest": "8.8.8.8", "options": {"size": 100}, "range": {"enabled": True, "min": 100}},
            {"tool": "ping", "dest": "8.8.8.8", "vrf": "NO_SUCH_VRF"},
        ]
        for req in bad_cases:
            with self.subTest(req=req):
                with self.assertRaises(diag.DiagError):
                    diag.build_command(req, self.ifaces, self.vrfs)

    def test_build_route_bgp_and_fib_commands(self):
        self.assertEqual(
            diag.build_command({"tool": "route", "dest": ""}, self.ifaces, self.vrfs),
            "display ip routing-table",
        )
        self.assertEqual(
            diag.build_command(
                {"tool": "route", "dest": "111.68.24.5/24", "vrf": "CUST_A", "options": {"longer_match": True, "verbose": True}},
                self.ifaces,
                self.vrfs,
            ),
            "display ip routing-table vpn-instance CUST_A 111.68.24.0 24 longer-match verbose",
        )
        self.assertEqual(
            diag.build_command(
                {"tool": "route", "dest": "", "family": 6, "options": {"protocol": "bgp", "verbose": True}},
                self.ifaces,
                self.vrfs,
            ),
            "display ipv6 routing-table protocol bgp verbose",
        )
        self.assertEqual(
            diag.build_command({"tool": "route", "dest": "", "options": {"statistics": True}}, self.ifaces, self.vrfs),
            "display ip routing-table statistics",
        )
        self.assertEqual(
            diag.build_command({"tool": "bgp_route", "dest": "111.68.24.10"}, self.ifaces, self.vrfs),
            "display bgp routing-table 111.68.24.10",
        )
        self.assertEqual(
            diag.build_command(
                {"tool": "bgp_route", "dest": "111.68.24.0/24", "vrf": "CUST_A", "options": {"longer_prefixes": True}},
                self.ifaces,
                self.vrfs,
            ),
            "display bgp vpnv4 vpn-instance CUST_A routing-table 111.68.24.0 24 longer-prefixes",
        )
        self.assertEqual(
            diag.build_command(
                {"tool": "bgp_route", "dest": "", "family": 6, "options": {"peer": "2001:db8::2", "peer_dir": "advertised-routes"}},
                self.ifaces,
                self.vrfs,
            ),
            "display bgp ipv6 routing-table peer 2001:db8::2 advertised-routes",
        )

    def test_lookup_command_rejections(self):
        bad_cases = [
            {"tool": "route", "dest": "not-an-ip"},
            {"tool": "route", "dest": "10.0.0.1", "options": {"longer_match": True}},
            {"tool": "route", "dest": "10.0.0.0/24", "options": {"protocol": "bgp"}},
            {"tool": "route", "dest": "", "options": {"statistics": True, "verbose": True}},
            {"tool": "route", "dest": "", "options": {"protocol": "ospfv3"}},
            {"tool": "bgp_route", "dest": "10.0.0.1", "options": {"peer": "10.0.0.2"}},
            {"tool": "bgp_route", "dest": "10.0.0.1", "options": {"longer_prefixes": True}},
            {"tool": "bgp_route", "dest": "", "options": {"peer_dir": "received-routes"}},
            {"tool": "bgp_route", "dest": "", "family": 4, "options": {"peer": "2001:db8::1"}},
            {"tool": "fib", "dest": ""},
        ]
        for req in bad_cases:
            with self.subTest(req=req):
                with self.assertRaises(diag.DiagError):
                    diag.build_command(req, self.ifaces, self.vrfs)
