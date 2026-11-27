import sys
from pathlib import Path

WEBUI = Path(__file__).resolve().parent.parent / "webui"
if str(WEBUI) not in sys.path:
    sys.path.insert(0, str(WEBUI))
