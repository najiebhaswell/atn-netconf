#!/usr/bin/env python3
"""Tarik capability dan seluruh skema YANG dari perangkat Huawei VRP8 lewat NETCONF.

Pakai SSH key (tanpa password). Hasil:
  out/<host>/capabilities.txt   daftar capability hello
  out/<host>/modules.tsv        identifier, version, format, namespace
  out/<host>/yang/*.yang        isi skema hasil <get-schema>
"""
import argparse
import os
import sys

from lxml import etree
from ncclient import manager
from ncclient.operations.rpc import RPCError

MON_NS = "urn:ietf:params:xml:ns:yang:ietf-netconf-monitoring"
SCHEMAS_FILTER = f'<netconf-state xmlns="{MON_NS}"><schemas/></netconf-state>'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--host", default="192.0.2.1")
    ap.add_argument("--port", type=int, default=830)
    ap.add_argument("--user", default="netconf")
    ap.add_argument("--key", default=os.path.expanduser("~/.ssh/id_rsa_netconf"))
    ap.add_argument("--out", default="out")
    ap.add_argument("--legacy-rsa", action="store_true",
                    help="paksa signature ssh-rsa (SHA1) untuk VRP lama yang tidak kenal rsa-sha2-256/512")
    ap.add_argument("--list-only", action="store_true", help="hanya daftar modul, tanpa get-schema")
    args = ap.parse_args()

    outdir = os.path.join(args.out, args.host)
    yangdir = os.path.join(outdir, "yang")
    os.makedirs(yangdir, exist_ok=True)

    if args.legacy_rsa:
        # ncclient tidak meneruskan disabled_algorithms ke paramiko, jadi disuntikkan
        # langsung ke Transport. Butuh paramiko < 4 (paramiko 4+ sudah membuang ssh-rsa).
        import paramiko

        orig_init = paramiko.Transport.__init__

        def init(self, *a, **kw):
            kw.setdefault("disabled_algorithms", {"pubkeys": ["rsa-sha2-512", "rsa-sha2-256"]})
            orig_init(self, *a, **kw)

        paramiko.Transport.__init__ = init

    with manager.connect(
        host=args.host,
        port=args.port,
        username=args.user,
        key_filename=args.key,
        allow_agent=False,
        look_for_keys=False,
        hostkey_verify=True,
        device_params={"name": "huaweiyang"},
        timeout=120,
    ) as m:
        print(f"session-id {m.session_id}")
        caps = sorted(m.server_capabilities)
        with open(os.path.join(outdir, "capabilities.txt"), "w") as f:
            f.write("\n".join(caps) + "\n")
        print(f"{len(caps)} capability")

        reply = m.get(filter=("subtree", SCHEMAS_FILTER))
        root = etree.fromstring(reply.xml.encode())
        schemas = []
        for s in root.iter(f"{{{MON_NS}}}schema"):
            g = lambda t: (s.findtext(f"{{{MON_NS}}}{t}") or "").strip()
            schemas.append((g("identifier"), g("version"), g("format"), g("namespace")))
        schemas.sort()
        with open(os.path.join(outdir, "modules.tsv"), "w") as f:
            f.write("identifier\tversion\tformat\tnamespace\n")
            for row in schemas:
                f.write("\t".join(row) + "\n")
        print(f"{len(schemas)} entri skema")

        if args.list_only:
            return

        ok = fail = 0
        seen = set()
        for ident, ver, fmt, _ in schemas:
            if not fmt.endswith("yang") or (ident, ver) in seen:
                continue
            seen.add((ident, ver))
            fname = f"{ident}@{ver}.yang" if ver else f"{ident}.yang"
            path = os.path.join(yangdir, fname)
            if os.path.exists(path):
                ok += 1
                continue
            try:
                r = m.get_schema(ident, version=ver or None, format="yang")
                with open(path, "w") as f:
                    f.write(r.data)
                ok += 1
            except RPCError as e:
                fail += 1
                print(f"gagal {ident}@{ver}: {e}", file=sys.stderr)
        print(f"skema tersimpan: {ok}, gagal: {fail} -> {yangdir}")


if __name__ == "__main__":
    main()
