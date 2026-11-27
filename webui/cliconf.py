"""Perubahan konfigurasi lewat CLI two-stage VRP8, untuk hal yang tidak ada di YANG (mis. track nqa).

Alur:
  dry_run : system-view -> perintah -> display configuration candidate changes -> clear configuration candidate
  trial   : system-view -> perintah -> commit trial <detik>   (perangkat rollback otomatis kalau tidak dikonfirmasi)
  confirm : system-view -> commit                          (mengonfirmasi trial yang berjalan)
  abort   : system-view -> abort trial
Perintah selalu dirakit dari nilai yang sudah divalidasi; teks bebas tidak pernah dikirim.
"""
import re
import time

# <host> di user view, [~host] / [*host] (ada perubahan belum di-commit) di system view.
PROMPT = re.compile(rb"\r?\n(<[^<>\r\n]+>|\[[~*][^\[\]\r\n]+\])\s*$")
YESNO = re.compile(rb"\[Y/N\]:?\s*$|\(y/n\)\s*\[?[yn]?\]?:?\s*$", re.I)


class CliConfigError(RuntimeError):
    pass


class CliSession:
    def __init__(self, runner, read_only=False):
        self.runner = runner
        self.read_only = read_only
        self.client = self.ch = None

    def __enter__(self):
        self.client = self.runner._connect()
        self.ch = self.client.invoke_shell(width=250, height=2000)
        self.cmd("", 20)
        self.cmd("screen-length 0 temporary")
        return self

    def __exit__(self, *exc):
        try:
            if not self.read_only and self.ch is not None and not self.ch.closed:
                # Jangan pernah meninggalkan candidate yang belum di-commit.
                self.cmd("clear configuration candidate", 10)
                self.cmd("return", 10)
        except Exception:
            pass
        if self.client is not None:
            self.client.close()

    def cmd(self, line, limit=30, answer="n"):
        """Kirim satu perintah. Prompt [Y/N] dijawab `answer`: default "n" (tolak) demi aman;
        hanya abort trial / konfirmasi trial yang memang mengharapkan "y"."""
        self.ch.send(line + "\n")
        buf, end = b"", time.time() + limit
        while time.time() < end:
            if self.ch.recv_ready():
                buf += self.ch.recv(65535)
                if PROMPT.search(buf):
                    break
                if YESNO.search(buf):
                    self.ch.send(answer + "\n")
                    buf += f"\n[web-UI menjawab {answer.upper()} pada konfirmasi interaktif]".encode()
            else:
                time.sleep(0.05)
        else:
            raise CliConfigError(f"Tidak ada prompt setelah {limit} detik untuk perintah: {line}")
        text = buf.decode(errors="replace").replace("\r", "")
        lines = text.split("\n")
        # buang echo perintah dan prompt
        return "\n".join(lines[1:-1]).strip()


def _errors(out):
    return [l.strip() for l in out.splitlines() if l.strip().startswith("Error")]


def _diff(out):
    return "\n".join(l for l in out.splitlines() if l.startswith(("+ ", "- ")))


def _enter(s, lines, answer="n"):
    out = s.cmd("system-view")
    log = []
    for line in lines:
        o = s.cmd(line, answer=answer)
        log.append(f"{line}\n{o}".strip())
        errs = _errors(o)
        if errs:
            raise CliConfigError(f"Perangkat menolak '{line}': {' '.join(errs)}")
    diff = _diff(s.cmd("display configuration candidate changes", 60))
    return diff, "\n".join(log)


def dry_run(runner, lines, answer="n"):
    """Jalankan perintah di candidate, ambil diff, lalu buang. Tidak ada yang di-commit."""
    with CliSession(runner) as s:
        diff, log = _enter(s, lines, answer=answer)
        s.cmd("clear configuration candidate")
    if not diff:
        raise CliConfigError("Perintah diterima tetapi tidak mengubah konfigurasi (tidak ada perubahan)")
    return diff, log


def trial(runner, lines, seconds, answer="n"):
    """commit trial. Trial di VRP terikat pada sesi yang menjalankannya, jadi sesi itu TIDAK ditutup:
    dikembalikan ke pemanggil untuk confirm()/abort(). Kalau sesi putus, perangkat rollback saat waktu habis."""
    s = CliSession(runner).__enter__()
    try:
        diff, log = _enter(s, lines, answer=answer)
        if not diff:
            raise CliConfigError("Tidak ada perubahan untuk di-commit")
        out = s.cmd(f"commit trial {int(seconds)}", 120)
        if _errors(out) or "fail" in out.lower():
            raise CliConfigError(f"commit trial gagal: {out}")
        active, st = _trial_active(s)
        if not active:
            raise CliConfigError(f"commit trial tidak menghasilkan trial aktif: {st} | {out}")
    except Exception:
        s.__exit__(None, None, None)
        raise
    return diff, log + "\n" + out, s


def _trial_active(s):
    out = s.cmd("display configuration trial status", 30)
    m = re.search(r"Trial status\s*:\s*(\w+)", out)
    return (m.group(1).upper() == "ACTIVE") if m else None, out


def _finish(s, line, label):
    """Jalankan commit / abort trial di sesi trial yang sama, verifikasi, lalu tutup sesi."""
    try:
        out = s.cmd(line, 120, answer="y")
        if _errors(out):
            raise CliConfigError(f"{label} gagal: {out}")
        active, st = _trial_active(s)
        if active is not False:
            raise CliConfigError(f"Trial masih aktif setelah {label}; status: {st} | output: {out}")
        return out
    finally:
        s.__exit__(None, None, None)


def confirm(session):
    """Konfirmasi trial: `commit` di sesi trial."""
    return _finish(session, "commit", "konfirmasi trial")


def abort(session):
    """Batalkan trial: `abort trial` di sesi trial (konfigurasi kembali seperti sebelum trial)."""
    return _finish(session, "abort trial", "abort trial")


def trial_status(runner):
    with CliSession(runner) as s:
        return s.cmd("display configuration trial status", 30)
