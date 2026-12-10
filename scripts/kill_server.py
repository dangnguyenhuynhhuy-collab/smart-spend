import os, signal, glob
killed = []
for p in glob.glob('/proc/[0-9]*/cmdline'):
    try:
        with open(p, "rb") as f:
            cmd = f.read().replace(b"\x00", b" ").decode(errors="ignore")
    except Exception:
        continue
    if "server/index.js" in cmd and "python" not in cmd and "sh -c" not in cmd:
        pid = int(p.split("/")[2])
        if pid == os.getpid():
            continue
        try:
            os.kill(pid, signal.SIGTERM)
            killed.append((pid, cmd[:60]))
        except Exception as e:
            pass
print("KILLED:", killed)