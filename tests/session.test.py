"""Clawd in a real Claude Code session, installed with the one line, on a Mac or Linux.

    python3 tests/session.test.py

Everything else tests the mod in Claude Code's own test runner or the installers without opening a session. This opens one
in a pretend terminal and a throwaway home, picks the valley, and looks at what reaches the screen. No login is used and
nothing is sent: the address it is given for Claude answers to nobody. About half a minute. Needs claude on the PATH.
On Windows it is skipped, as Python has no pretend terminal there.
"""
import json, os, re, select, shutil, signal, subprocess, sys, tempfile, time

try:
    import fcntl, pty, struct, termios
except ImportError:
    sys.exit(print("SKIP  a real session: no pretend terminal on this system"))

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEY = "placeholder-no-key"
failed = 0


def ok(name, good, more=""):
    global failed
    failed += not good
    print(("PASS  " if good else "FAIL  ") + name + (": " + more if more else ""))


def colours(raw):
    """Every full colour in what was sent to the terminal, and how often each was asked for."""
    count = {}
    for m in re.finditer(rb"[34]8[;:]2[;:]{1,2}(\d+)[;:](\d+)[;:](\d+)", raw):
        c = tuple(int(x) for x in m.groups())
        count[c] = count.get(c, 0) + 1
    return count


def blue(count):
    return sum(n for (r, g, b), n in count.items() if b > 150 and b > r * 1.4)


home = tempfile.mkdtemp(prefix="clawd-session-")
config, work = os.path.join(home, ".claude"), os.path.join(home, "work")
os.makedirs(config)
os.makedirs(work)
work = os.path.realpath(work)
with open(os.path.join(config, ".claude.json"), "w") as fh:
    json.dump({"hasCompletedOnboarding": True, "customApiKeyResponses": {"approved": [KEY[-20:]], "rejected": []},
               "projects": {work: {"hasTrustDialogAccepted": True}}}, fh)
with open(os.path.join(config, "settings.json"), "w") as fh:
    json.dump({"theme": "custom:clawd:clawd-blue", "tui": "fullscreen"}, fh)  # clicks need fullscreen mode
env = {k: v for k, v in os.environ.items() if not k.startswith(("CLAUDE", "ANTHROPIC", "CLAWD")) and k not in ("TMUX", "TERM_PROGRAM", "CI")}
env.update(HOME=home, CLAUDE_CONFIG_DIR=config, ANTHROPIC_API_KEY=KEY, ANTHROPIC_BASE_URL="http://127.0.0.1:9",
           TERM="xterm-256color", COLORTERM="truecolor")

pid = 0
try:
    got = subprocess.run(["claude", "plugin", "install", "clawd", "--marketplace", REPO], env=env, cwd=work, capture_output=True, text=True)
    ok("one line installs him", got.returncode == 0, "" if got.returncode == 0 else (got.stdout + got.stderr).strip()[-300:])

    pid, screen = pty.fork()
    if pid == 0:
        os.chdir(work)
        os.execvpe("claude", ["claude", "--strict-mcp-config"], env)
    fcntl.ioctl(screen, termios.TIOCSWINSZ, struct.pack("HHHH", 40, 100, 0, 0))

    def watch(seconds):
        raw, end = b"", time.time() + seconds
        while time.time() < end:
            if select.select([screen], [], [], min(0.2, seconds))[0]:
                try:
                    raw += os.read(screen, 65536)
                except OSError:
                    break
        return raw

    simple = watch(14)
    # he wanders, so click all along where he may stand, closer together than he is wide: one he feels sends up a heart
    for row in range(28, 36, 2):
        for column in range(4, 78, 4):
            os.write(screen, b"\x1b[<0;%d;%dM" % (column, row))
            os.write(screen, b"\x1b[<0;%d;%dm" % (column, row))
            simple += watch(0.05)
    simple += watch(1)
    still = watch(2)
    os.write(screen, b"/clawd valley")
    time.sleep(1)
    os.write(screen, b"\r")
    watch(2)
    valley = watch(8)
    s, v = colours(simple), colours(valley)
    ok("he is above the prompt in a real session", b"[-]" in simple)
    ok("blue, as the theme says", blue(s) > 0, "%d blue cells" % blue(s))
    ok("a click on him sends up a heart", "\u2665".encode() in simple, "" if re.search(rb"\x1b\[\?100[023]", simple) else "Claude Code never asked for the mouse")
    ok("and he keeps moving", len(still) > 200, "%d bytes in two seconds" % len(still))
    ok("/clawd valley brings the valley", len(v) > 60, "%d colours on screen" % len(v))
    if failed:
        print(re.sub(rb"\x1b\][^\x07]*\x07|\x1b\[[0-9;:?<>=]*[A-Za-z]|\x1b.", b" ", simple + valley).decode("utf-8", "replace")[-3000:])
finally:
    if pid:
        try:
            os.kill(pid, signal.SIGKILL)
            os.waitpid(pid, 0)
        except OSError:
            pass
    shutil.rmtree(home, ignore_errors=True)
sys.exit(1 if failed else 0)
