#!/usr/bin/env python3
"""Runs the built APK on an Android emulator and walks through the app like a person would.

It installs the APK, goes through first run (name, branch), opens every tab and the main
pages, reopens the app to film the opening, and fails if the app closes at any point.
After every step it checks the app is still running; on a crash it prints the Android
crash log. Screenshots are saved to smoke-out/ and also printed into the job log as small
JPEGs (base64 between ===SHOT and ===END lines) so they can be read without downloading.

Usage: python3 android_smoke.py path/to/app.apk
Needs: adb on PATH with one device, Pillow and imageio-ffmpeg (pip).
"""
import base64
import io
import os
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

PKG = "org.upcz.app"
OUT = "smoke-out"
failures = []
# Press Wait on every "isn't responding" box, never "Close app". The stream proof sets this:
# closing System UI there restarted the emulator's whole screen and took the app with it.
WAIT_ON_EVERY_BOX = False


def adb(*args, check=False, binary=False, timeout=60):
    r = subprocess.run(["adb", *args], capture_output=True, timeout=timeout)
    if check and r.returncode != 0:
        raise RuntimeError(f"adb {' '.join(args)} failed: {r.stderr.decode(errors='replace')}")
    return r.stdout if binary else r.stdout.decode(errors="replace")


def alive():
    return adb("shell", "pidof", PKG).strip() != ""


def log(msg):
    print(f"[smoke] {msg}", flush=True)


def shot(name, width=360):
    from PIL import Image

    png = adb("exec-out", "screencap", "-p", binary=True)
    if not png:
        return
    os.makedirs(OUT, exist_ok=True)
    with open(f"{OUT}/{name}.png", "wb") as f:
        f.write(png)
    im = Image.open(io.BytesIO(png)).convert("RGB")
    im = im.resize((width, int(im.height * width / im.width)))
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=62)
    print_image(name, buf.getvalue())


def print_image(name, data):
    b = base64.b64encode(data).decode()
    print(f"===SHOT {name}===")
    for i in range(0, len(b), 3000):
        print(b[i : i + 3000])
    print("===END===", flush=True)


def nodes(_retry=3):
    """The on-screen elements: (text, content-desc, (x, y) centre)."""
    for _ in range(4):
        # A dump can fail (a screen that never stops moving, like a camera's). Then the last
        # file would still be there and read as the screen now (stream proof run 4).
        adb("shell", "rm", "-f", "/sdcard/ui.xml")
        adb("shell", "uiautomator", "dump", "--compressed", "/sdcard/ui.xml", timeout=40)
        xml = adb("exec-out", "cat", "/sdcard/ui.xml")
        if xml.strip().startswith("<?xml"):
            break
        time.sleep(1)
    else:
        return []
    out = []
    try:
        root = ET.fromstring(xml)
    except ET.ParseError:
        return []
    for n in root.iter("node"):
        m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", n.get("bounds", ""))
        if not m:
            continue
        x1, y1, x2, y2 = map(int, m.groups())
        out.append((n.get("text", ""), n.get("content-desc", ""), ((x1 + x2) // 2, (y1 + y2) // 2)))
    # The emulator's own apps (Pixel Launcher, System UI) sometimes stall on the slow software
    # graphics and Android puts an "isn't responding" box over everything. That is not our app.
    # Another app's box: close that app, or it comes straight back (runs 60 and 62 failed so).
    # Our own app's box: press Wait, so a slow moment isn't mistaken for a hang.
    stalled = next((t for t, _, _ in out if re.search(r"isn.t responding", t)), None)
    if stalled and _retry:
        ours = stalled.startswith("UPCZ") or WAIT_ON_EVERY_BOX
        button = next((c for t, _, c in out if t == ("Wait" if ours else "Close app")), None)
        if button:
            print(f"[smoke] {'waited on' if ours else 'closed'} a system box: {stalled}", flush=True)
            adb("shell", "input", "tap", str(button[0]), str(button[1]))
            time.sleep(1)
            return nodes(_retry - 1)
    return out


def find(pattern, timeout=20):
    rx = re.compile(pattern)
    end = time.time() + timeout
    while time.time() < end:
        for text, desc, centre in nodes():
            if rx.search(text) or rx.search(desc):
                return centre
        if not alive():
            return None
        time.sleep(1)
    return None


def tap(pattern, timeout=20):
    at = find(pattern, timeout)
    if not at:
        raise RuntimeError(f"could not find {pattern!r} on screen")
    adb("shell", "input", "tap", str(at[0]), str(at[1]))
    return at


def tab(name):
    """Taps a tab in the bar, by its name for screen readers."""
    end = time.time() + 20
    while time.time() < end:
        for _, desc, centre in nodes():
            if desc == name:
                adb("shell", "input", "tap", str(centre[0]), str(centre[1]))
                return centre
        time.sleep(1)
    raise RuntimeError(f"could not find the {name!r} tab")


def crash_log():
    print("----- crash buffer (start and end) -----")
    lines = adb("logcat", "-d", "-b", "crash").splitlines()
    print("\n".join(lines[:120]))
    if len(lines) > 160:
        print(f"... {len(lines) - 160} lines left out ...")
    print("\n".join(lines[max(120, len(lines) - 40):]))
    print("----- app and runtime errors -----")
    lines = adb("logcat", "-d", "-v", "brief").splitlines()
    keep = [
        l
        for l in lines
        if re.search(r"AndroidRuntime|ReactNativeJS|ReactNative|FATAL|libc|DEBUG|expo|Hermes|SoLoader|upcz", l)
        and not re.search(r"^[VD]/ReactNativeJS", l)
    ]
    print("\n".join(keep[-400:]), flush=True)


def step(name, action, wait=2.5, picture=True):
    log(f"step: {name}")
    try:
        action()
    except Exception as e:  # noqa: BLE001
        failures.append(f"{name}: {e}")
        log(f"FAILED {name}: {e}")
    time.sleep(wait)
    if not alive():
        failures.append(f"{name}: the app closed")
        log(f"CRASH after {name}")
        shot(f"crash-{name}")
        crash_log()
        raise SystemExit(1)
    if picture:
        shot(name)


def back():
    adb("shell", "input", "keyevent", "KEYCODE_BACK")


def launch():
    adb("shell", "monkey", "-p", PKG, "-c", "android.intent.category.LAUNCHER", "1")


def film_launch(name, seconds=12):
    """Films a cold start and prints a contact sheet of frames, 4 a second."""
    from PIL import Image, ImageDraw

    import imageio_ffmpeg

    adb("shell", "am", "force-stop", PKG)
    time.sleep(1)
    rec = subprocess.Popen(["adb", "shell", "screenrecord", "--time-limit", str(seconds), "--size", "540x1200", "/sdcard/launch.mp4"])
    time.sleep(0.6)
    launch()
    rec.wait(timeout=seconds + 20)
    time.sleep(1)
    os.makedirs(OUT, exist_ok=True)
    adb("pull", "/sdcard/launch.mp4", f"{OUT}/{name}.mp4")
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    frames = f"{OUT}/{name}-frames"
    os.makedirs(frames, exist_ok=True)
    subprocess.run([ff, "-loglevel", "error", "-y", "-i", f"{OUT}/{name}.mp4", "-vf", "fps=4,scale=150:-1", f"{frames}/%03d.png"], check=False)
    files = sorted(os.listdir(frames))[:48]
    if not files:
        log("no frames recorded")
        return
    first = Image.open(f"{frames}/{files[0]}")
    w, h = first.size
    cols = 12
    rows = (len(files) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * w, rows * (h + 14)), "white")
    d = ImageDraw.Draw(sheet)
    for i, f in enumerate(files):
        x, y = (i % cols) * w, (i // cols) * (h + 14)
        sheet.paste(Image.open(f"{frames}/{f}").convert("RGB"), (x, y + 14))
        d.text((x + 3, y + 1), f"{i * 0.25:.2f}s", fill="black")
    sheet.save(f"{OUT}/{name}-sheet.png")
    buf = io.BytesIO()
    sheet.save(buf, "JPEG", quality=60)
    print_image(f"{name}-sheet", buf.getvalue())


def main(apk):
    adb("wait-for-device", timeout=300)
    adb("shell", "settings", "put", "global", "window_animation_scale", "1")
    adb("shell", "settings", "put", "global", "transition_animation_scale", "1")
    adb("shell", "settings", "put", "global", "animator_duration_scale", "1")
    # The test opens the app itself and never needs the home screen, whose launcher is the
    # app that most often stalls on the emulator and covers the screen with its box.
    print(adb("shell", "pm", "disable-user", "--user", "0", "com.google.android.apps.nexuslauncher").strip(), flush=True)
    adb("uninstall", PKG)
    log("installing")
    adb("install", "-r", "-g", apk, check=True, timeout=240)
    adb("logcat", "-c")

    film_launch("first-open")
    step("language", lambda: find(r"^Choose your language$", 60))
    step("language-english", lambda: tap(r"^English$"))
    step("welcome", lambda: tap(r"^Continue$"))
    step("name", lambda: tap(r"^Begin$"))
    def type_name():
        tap(r"^Your first name$")
        time.sleep(0.5)
        adb("shell", "input", "text", "Themba")
        time.sleep(0.5)
        adb("shell", "input", "keyevent", "KEYCODE_ESCAPE")
    step("name-typed", type_name)
    step("branch", lambda: tap(r"^Continue$"), wait=3)
    step("branch-chosen", lambda: tap(r"Presbyterian Church", 40))
    step("today", lambda: tap(r"^Start with"), wait=4)

    for name in ["Bible", "Sermons and hymns", "Give", "Today", "Bible", "Sermons and hymns", "Give", "Today"]:
        step(f"tab-{name.split()[0].lower()}", lambda name=name: tab(name))

    step("events", lambda: tap(r"^Events"), wait=3)
    step("events-calendar", lambda: tap(r"^Calendar$"))
    step("events-back", back)
    step("tab-bible-2", lambda: tab("Bible"))
    step("tab-sermons-2", lambda: tab("Sermons and hymns"))
    step("messages", lambda: tap(r"^Messages$"))
    step("hymns", lambda: tap(r"^Hymns$"))
    step("hymnbook", lambda: tap(r"^English", 20), wait=3)
    if find(r"No hymns here yet", 3):
        log("skipped: this hymnbook has no hymns on the server yet")
        step("hymnbook-back", back)
    else:
        step("hymn", lambda: tap(r"verses?$", 20), wait=3)
        step("hymn-back", back)
        step("hymnbook-back", back)
    step("tab-give-2", lambda: tab("Give"), wait=3)
    step("scroll-give", lambda: adb("shell", "input", "swipe", "540", "1800", "540", "600", "400"))
    step("tab-today-2", lambda: tab("Today"))
    step("you", lambda: tap(r"^You: profile"), wait=3)
    step("you-give", lambda: tap(r"^Give"), wait=3)
    step("tab-today-3", lambda: tab("Today"))
    step("scroll-today", lambda: adb("shell", "input", "swipe", "540", "1800", "540", "600", "400"))

    film_launch("reopen")
    step("after-reopen", lambda: find(r"^Today$", 30))
    step("after-reopen-tab", lambda: tab("Sermons and hymns"))

    log("done")
    if failures:
        print("\n".join(failures))
        crash_log()
        raise SystemExit(1)


if __name__ == "__main__":
    main(sys.argv[1])
