"""Helper bersama untuk unit test (menambah webui/ ke sys.path dan utilitas XML)."""
import sys
from pathlib import Path

from lxml import etree

ROOT = Path(__file__).resolve().parent.parent
WEBUI = ROOT / "webui"
if str(WEBUI) not in sys.path:
    sys.path.insert(0, str(WEBUI))


def parse_stripped(xml_text):
    """Parse string XML dan buang namespace, sama seperti app.strip_ns()."""
    root = etree.fromstring(xml_text.encode() if isinstance(xml_text, str) else xml_text)
    for el in root.iter():
        if isinstance(el.tag, str) and "}" in el.tag:
            el.tag = el.tag.split("}", 1)[1]
    return root
