import unittest

import tests  # noqa: F401 - menambahkan webui/ ke sys.path
from tests.helpers import parse_stripped
import ifwrite
import rtpolicy


POLICY_XML = """
<rpc-reply xmlns="urn:ietf:params:xml:ns:netconf:base:1.0">
  <data>
    <routing-policy xmlns="urn:huawei:yang:huawei-routing-policy">
      <ipv4-prefix-filters>
        <ipv4-prefix-filter>
          <name>PFX4_CUST</name>
          <description>Customer IPv4</description>
          <permit-count>3</permit-count><deny-count>1</deny-count>
          <nodes><node>
            <sequence>10</sequence><match-mode>permit</match-mode>
            <ip-address>10.90.0.0</ip-address><masklength>16</masklength>
            <masklength-lower>16</masklength-lower><masklength-upper>24</masklength-upper>
          </node></nodes>
        </ipv4-prefix-filter>
      </ipv4-prefix-filters>
      <ipv6-prefix-filters>
        <ipv6-prefix-filter>
          <name>PFX6_CUST</name>
          <nodes><node>
            <sequence>10</sequence><match-mode>permit</match-mode>
            <ipv6-address>2001:db8:10::</ipv6-address><masklength>48</masklength>
          </node></nodes>
        </ipv6-prefix-filter>
      </ipv6-prefix-filters>
      <as-path-filters>
        <as-path-filter>
          <name>AS_CUST</name>
          <nodes><node><sequence>10</sequence><match-mode>permit</match-mode><regular>^65001_</regular></node></nodes>
        </as-path-filter>
      </as-path-filters>
      <community-filters>
        <community-filter>
          <name>CM_CUST</name><filter-type>basic</filter-type>
          <basic-nodes><basic-node>
            <sequence>10</sequence><match-mode>permit</match-mode>
            <community-members><community-member><value>65000:100</value></community-member></community-members>
          </basic-node></basic-nodes>
        </community-filter>
      </community-filters>
      <policy-definitions>
        <policy-definition>
          <name>RP_IN</name>
          <nodes><node>
            <sequence>10</sequence><match-mode>permit</match-mode><match-count>5</match-count>
            <conditions>
              <match-ipv4-prefix><prefix-filter-ref>PFX4_CUST</prefix-filter-ref></match-ipv4-prefix>
              <match-as-path-filters><match-as-path-filter><filter-name>AS_CUST</filter-name></match-as-path-filter></match-as-path-filters>
              <match-community-filters><match-community-filter><community-filter-ref>CM_CUST</community-filter-ref></match-community-filter></match-community-filters>
            </conditions>
            <actions>
              <apply-local-preference><operation>replace</operation><value>200</value></apply-local-preference>
              <apply-community><operation>add</operation><communities>65000:999</communities><communities>no-export</communities></apply-community>
              <apply-as-path><operation>additive</operation><value>65000</value></apply-as-path>
            </actions>
          </node></nodes>
        </policy-definition>
      </policy-definitions>
    </routing-policy>
  </data>
</rpc-reply>
"""


class TestRtPolicy(unittest.TestCase):
    def test_parse_policy(self):
        self.assertIsInstance(rtpolicy.FILTER_POLICY, tuple)
        d = rtpolicy.parse_policy(parse_stripped(POLICY_XML))
        self.assertEqual(d["ipv4_prefixes"][0]["name"], "PFX4_CUST")
        self.assertEqual(d["ipv4_prefixes"][0]["nodes"][0]["upper"], 24)
        self.assertEqual(d["ipv6_prefixes"][0]["nodes"][0]["ip"], "2001:db8:10::")
        self.assertEqual(d["as_path_filters"][0]["nodes"][0]["regular"], "^65001_")
        self.assertEqual(d["community_filters"][0]["nodes"][0]["members"], ["65000:100"])
        pol = d["route_policies"][0]["nodes"][0]
        self.assertEqual(pol["conditions"]["ipv4_prefix"], "PFX4_CUST")
        self.assertEqual(pol["actions"]["local_pref"], {"op": "replace", "value": 200})
        self.assertEqual(pol["actions"]["community"]["values"], ["65000:999", "no-export"])

    def test_plan_create_edit_for_all_objects(self):
        cur = rtpolicy.parse_policy(parse_stripped(POLICY_XML))

        # IPv6 prefix-list baru dengan hanya ge (upper otomatis 128)
        r_p6 = rtpolicy.plan(
            {
                "kind": "ipv6_prefix",
                "action": "create",
                "name": "PFX6_NEW",
                "description": "Default & transit",
                "nodes": [{"sequence": 10, "match_mode": "permit", "ip": "2001:db8::/32", "lower": 48}],
            },
            cur,
        )
        xml_p6 = ifwrite.pretty(r_p6["configs"])
        self.assertIn('<ipv6-prefix-filter nc:operation="create">', xml_p6)
        self.assertIn("<ipv6-address>2001:db8::</ipv6-address>", xml_p6)
        self.assertIn("<masklength-upper>128</masklength-upper>", xml_p6)

        # Update IPv4 prefix-list yang sudah ada -> nc:operation="replace"
        r_p4 = rtpolicy.plan(
            {
                "kind": "ipv4_prefix",
                "action": "edit",
                "name": "PFX4_CUST",
                "nodes": [{"sequence": 10, "match_mode": "deny", "ip": "0.0.0.0/0", "upper": 32}],
            },
            cur,
        )
        xml_p4 = ifwrite.pretty(r_p4["configs"])
        self.assertIn('<ipv4-prefix-filter nc:operation="replace">', xml_p4)
        self.assertIn("<masklength-lower>0</masklength-lower>", xml_p4)

        # AS-Path filter & Community filter (advanced)
        r_as = rtpolicy.plan(
            {
                "kind": "as_path",
                "action": "create",
                "name": "15",
                "nodes": [{"sequence": 10, "match_mode": "permit", "regular": "_65100$"}],
            },
            cur,
        )
        self.assertIn("<regular>_65100$</regular>", ifwrite.pretty(r_as["configs"]))

        r_cm = rtpolicy.plan(
            {
                "kind": "community",
                "action": "create",
                "name": "120",
                "filter_type": "advanced",
                "nodes": [{"sequence": 10, "match_mode": "permit", "regular": "^65000:"}],
            },
            cur,
        )
        xml_cm = ifwrite.pretty(r_cm["configs"])
        self.assertIn("<filter-type>advanced</filter-type>", xml_cm)
        self.assertIn("<advanced-nodes>", xml_cm)

        # Route-policy baru mereferensikan filter yg ada
        r_rp = rtpolicy.plan(
            {
                "kind": "route_policy",
                "action": "create",
                "name": "RP_OUT",
                "nodes": [
                    {
                        "sequence": 10,
                        "match_mode": "permit",
                        "conditions": {"ipv6_prefix": "PFX6_CUST", "community_filters": [{"name": "CM_CUST", "match": "whole"}]},
                        "actions": {
                            "cost": {"op": "replace", "value": 50},
                            "origin": {"type": "igp"},
                            "ipv6_nexthop": "peer-address",
                        },
                    }
                ],
            },
            cur,
        )
        xml_rp = ifwrite.pretty(r_rp["configs"])
        self.assertIn("<prefix-filter-ref>PFX6_CUST</prefix-filter-ref>", xml_rp)
        self.assertIn("<whole-match/>", xml_rp)
        self.assertIn("<peer-address/>", xml_rp)

    def test_delete_dependency_checks_and_validation_rejections(self):
        cur = rtpolicy.parse_policy(parse_stripped(POLICY_XML))
        bgp_data = {
            "peers": [
                {
                    "address": "172.16.10.2",
                    "af_details": [{"type": "ipv4uni", "import_policy": "RP_IN"}],
                }
            ]
        }
        # Tidak boleh hapus prefix-list yg masih dipakai RP_IN, atau RP_IN yg dipakai BGP peer
        with self.assertRaises(rtpolicy.RtPolicyError):
            rtpolicy.plan({"kind": "ipv4_prefix", "action": "delete", "name": "PFX4_CUST"}, cur, bgp_data)
        with self.assertRaises(rtpolicy.RtPolicyError):
            rtpolicy.plan({"kind": "route_policy", "action": "delete", "name": "RP_IN"}, cur, bgp_data)

        # Hapus PFX6_CUST yang belum direferensikan di mana pun berhasil
        res_del = rtpolicy.plan({"kind": "ipv6_prefix", "action": "delete", "name": "PFX6_CUST"}, cur, bgp_data)
        self.assertIn('<ipv6-prefix-filter nc:operation="delete">', ifwrite.pretty(res_del["configs"]))

        bad = [
            {"kind": "ipv4_prefix", "action": "create", "name": "BAD1", "nodes": [{"sequence": 10, "match_mode": "permit", "ip": "10.0.0.1/24"}]},
            {"kind": "ipv4_prefix", "action": "create", "name": "BAD2", "nodes": [{"sequence": 10, "match_mode": "permit", "ip": "10.0.0.0/24", "lower": 16}]},
            {"kind": "community", "action": "create", "name": "150", "filter_type": "basic", "nodes": [{"sequence": 10, "match_mode": "permit", "members": ["65000:1"]}]},
            {"kind": "community", "action": "create", "name": "10", "filter_type": "basic", "nodes": [{"sequence": 10, "match_mode": "permit", "members": ["invalid:val"]}]},
            {"kind": "route_policy", "action": "create", "name": "RP_BAD", "nodes": [{"sequence": 10, "match_mode": "permit", "conditions": {"ipv4_prefix": "MISSING"}}]},
        ]
        for req in bad:
            with self.subTest(req=req):
                with self.assertRaises(rtpolicy.RtPolicyError):
                    rtpolicy.plan(req, cur, bgp_data)
