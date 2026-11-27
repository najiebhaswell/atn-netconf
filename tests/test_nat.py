import unittest

import tests  # noqa: F401 - menambahkan webui/ ke sys.path
import nat


INST_OUT = """
nat instance NAT_ET500 id 1
 nat address-group UPLINK group-id 1 unnumbered interface Eth-Trunk1.1162
 nat server protocol tcp global unnumbered interface Eth-Trunk1.1162 8443 inside 10.90.80.2 443
"""

BIND_OUT = """
interface Eth-Trunk1.500
interface Eth-Trunk1.1162
 nat bind acl 3500 instance NAT_ET500 precedence 0
"""

ACL_OUT = """
Total nonempty ACL number is 1

Advanced ACL 3500, 1 rule
ACL's step is 5
 rule 5 permit ip source 10.90.80.0 0.0.0.3 (42 times matched)
"""

SESS_OUT = """
Slot: 2
Current total sessions: 3.
"""

SMAP_OUT = """
Slot: 2
Total number:  1.
"""


def sample_ifaces():
    return [
        {"name": "Ethernet0/0/0", "vrf": "__LOCAL_OAM_VPN__", "trunk": None, "ipv4": ["10.1.1.201/24"]},
        {"name": "Eth-Trunk1.1162", "vrf": "_public_", "trunk": None, "ipv4": ["119.2.54.51/31"]},
        {"name": "Eth-Trunk1.500", "vrf": "_public_", "trunk": None, "ipv4": ["10.90.80.1/30"]},
        {"name": "GigabitEthernet0/2/0", "vrf": "_public_", "trunk": "Eth-Trunk1", "ipv4": []},
    ]


class TestNat(unittest.TestCase):
    def test_parse_and_assemble(self):
        data = nat.assemble(INST_OUT, BIND_OUT, ACL_OUT, SESS_OUT, SMAP_OUT, sample_ifaces())
        self.assertEqual(len(data["instances"]), 1)
        self.assertEqual(len(data["servers"]), 1)
        srv = data["servers"][0]
        self.assertEqual(srv["protocol"], "tcp")
        self.assertEqual(srv["global_if"], "Eth-Trunk1.1162")
        self.assertEqual(srv["global_resolved"], "119.2.54.51")
        self.assertEqual((srv["global_port"], srv["inside_ip"], srv["inside_port"]), ("8443", "10.90.80.2", "443"))
        self.assertEqual(len(data["binds"]), 1)
        self.assertEqual(data["binds"][0]["acl"], 3500)
        self.assertEqual(data["binds"][0]["rules"], ["rule 5 permit ip source 10.90.80.0 0.0.0.3"])
        self.assertEqual(data["session_total"], 3)
        self.assertEqual(data["server_map_total"], 1)

    def test_plan_dst_create_and_delete(self):
        data = nat.assemble(INST_OUT, BIND_OUT, ACL_OUT, SESS_OUT, SMAP_OUT, sample_ifaces())
        res = nat.plan(
            {
                "action": "create_dst",
                "instance": "NAT_ET500",
                "mode": "port",
                "protocol": "udp",
                "global_type": "unnumbered",
                "global_if": "Eth-Trunk1.1162",
                "global_port": "1194",
                "inside_ip": "10.90.80.2",
                "inside_port": "1194",
                "extendable": True,
            },
            data,
            sample_ifaces(),
            {"_public_"},
            {"Ethernet0/0/0"},
        )
        self.assertEqual(res["answer"], "y")
        self.assertEqual(res["lines"], [
            "nat instance NAT_ET500",
            "nat server protocol udp global unnumbered interface Eth-Trunk1.1162 1194 inside 10.90.80.2 1194 extendable",
            "quit",
        ])
        self.assertTrue(any("address-group" in w for w in res["warnings"]))

        del_res = nat.plan(
            {"action": "delete_dst", "id": data["servers"][0]["id"]},
            data,
            sample_ifaces(),
            {"_public_"},
            {"Ethernet0/0/0"},
        )
        self.assertEqual(del_res["lines"][1], "undo " + data["servers"][0]["raw"])

    def test_plan_src_create_delete_and_rejections(self):
        data = nat.assemble(INST_OUT, BIND_OUT, ACL_OUT, SESS_OUT, SMAP_OUT, sample_ifaces())
        res = nat.plan(
            {
                "action": "create_src",
                "instance": "NAT_NEW",
                "out_if": "Eth-Trunk1.1162",
                "source_cidr": "10.90.90.0/24",
                "pool_type": "unnumbered",
            },
            data,
            sample_ifaces(),
            {"_public_"},
            {"Ethernet0/0/0"},
        )
        self.assertIn("nat instance NAT_NEW id 2", res["lines"])
        self.assertIn("acl number 3501", res["lines"])
        self.assertIn("rule 5 permit ip source 10.90.90.0 0.0.0.255", res["lines"])
        self.assertIn("nat bind acl 3501 instance NAT_NEW", res["lines"])

        unbind = nat.plan(
            {"action": "delete_bind", "id": data["binds"][0]["id"]},
            data,
            sample_ifaces(),
            {"_public_"},
            {"Ethernet0/0/0"},
        )
        self.assertIn("undo nat bind acl 3500 instance NAT_ET500", unbind["lines"])

        bad_cases = [
            {"action": "create_dst", "instance": "NO_SUCH", "global_if": "Eth-Trunk1.1162", "global_port": 80, "inside_ip": "10.90.80.2"},
            {"action": "create_dst", "instance": "NAT_ET500", "mode": "port", "protocol": "tcp",
             "global_type": "ip", "global_ip": "119.2.54.51", "global_port": 80, "inside_ip": "10.90.80.2", "inside_port": 80},
            {"action": "create_dst", "instance": "NAT_ET500", "mode": "port", "protocol": "tcp",
             "global_type": "unnumbered", "global_if": "Eth-Trunk1.1162", "global_port": 8443,
             "inside_ip": "10.90.80.2", "inside_port": 443},
            {"action": "create_src", "instance": "NAT_X", "out_if": "Ethernet0/0/0", "source_cidr": "10.0.0.0/24"},
            {"action": "create_src", "instance": "NAT_X", "out_if": "GigabitEthernet0/2/0", "source_cidr": "10.0.0.0/24"},
        ]
        for req in bad_cases:
            with self.subTest(req=req):
                with self.assertRaises(nat.NatError):
                    nat.plan(req, data, sample_ifaces(), {"_public_"}, {"Ethernet0/0/0"})
