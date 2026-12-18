#!/usr/bin/env python3
"""The stream proof (docs/design/STAFF-APP.md, T30 and T31): can the app send the phone's camera
and sound to a streaming server, and stay live when the signal drops? The proof screen is the same
camera screen staff go live with (src/ui/LiveStage.tsx), so it turns the phone sideways and End
asks for a second tap.

On the CI machine, ffmpeg plays the streaming server (it listens for RTMP, the protocol YouTube
takes). The emulator reaches the CI machine at 10.0.2.2. The app is the stream-proof build,
whose hidden live-proof screen streams to rtmp://10.0.2.2:1935/live/proof.

1. Stream for about 25 seconds.
2. Stop the server, as if the signal dropped. The app must say it is trying again.
3. Start the server again. The app must come back by itself and stream for 15 more seconds.
4. End, with two taps. Both recordings must hold H.264 video and AAC sound of the expected
   length, filmed sideways (wider than tall).

Usage: python3 stream_proof.py path/to/app.apk
Needs: adb with one device, ffmpeg and ffprobe on PATH, Pillow (pip).
"""
import json
import os
import re
import subprocess
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import android_smoke  # noqa: E402
from android_smoke import OUT, PKG, adb, alive, crash_log, find, log, nodes, shot  # noqa: E402

android_smoke.WAIT_ON_EVERY_BOX = True

URL = "rtmp://0.0.0.0:1935/live/proof"
failures = []


def receiver(name):
    """ffmpeg waiting for the app's stream, saving it untouched to OUT/<name>.flv."""
    path = os.path.join(OUT, f"{name}.flv")
    log(f"server listening for {name}")
    process = subprocess.Popen(
        ["ffmpeg", "-hide_banner", "-loglevel", "warning", "-y", "-listen", "1", "-timeout", "120",
         "-i", URL, "-c", "copy", "-f", "flv", path],
        stdout=subprocess.DEVNULL, stderr=open(os.path.join(OUT, f"{name}-ffmpeg.log"), "w"),
    )
    return process, path


def stop(process):
    process.terminate()
    try:
        process.wait(timeout=15)
    except subprocess.TimeoutExpired:
        process.kill()


def probe(path):
    """(seconds, video codec, width x height, audio codec) of a recording."""
    if not os.path.exists(path) or os.path.getsize(path) == 0:
        return None
    r = subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", path],
                       capture_output=True, text=True)
    try:
        info = json.loads(r.stdout)
    except ValueError:
        return None
    video = next((s for s in info.get("streams", []) if s.get("codec_type") == "video"), {})
    audio = next((s for s in info.get("streams", []) if s.get("codec_type") == "audio"), {})
    seconds = float(info.get("format", {}).get("duration") or 0)
    return {
        "seconds": round(seconds, 1),
        "video": video.get("codec_name"),
        "size": f"{video.get('width')}x{video.get('height')}",
        "audio": audio.get("codec_name"),
        "bytes": os.path.getsize(path),
    }


def frames(path, name):
    """A picture from the middle of a recording, to see what the server received."""
    out = os.path.join(OUT, f"{name}-frame.png")
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-ss", "5", "-i", path, "-frames:v", "1", out])
    return out if os.path.exists(out) else None


def screen_text():
    return " | ".join(t for t, _, _ in nodes() if t)


def proof_state():
    """(phase, the whole line) the proof screen last wrote to the device's log, for example
    ("live", "live | Live for 0:31 | library streaming"). (None, "") before it writes one."""
    lines = [l for l in adb("logcat", "-d", "-s", "ReactNativeJS:*").splitlines() if "[proof] " in l]
    if not lines:
        return None, ""
    line = lines[-1].split("[proof] ", 1)[1].strip()
    return line.split(" | ")[0], line


def wait_state(phases, timeout):
    """The proof screen's line once it reaches one of phases, or None."""
    end = time.time() + timeout
    while time.time() < end:
        phase, line = proof_state()
        if phase in phases:
            return line
        if not alive():
            return None
        time.sleep(1)
    return None


def start_button():
    """Where Start is if the screen can't be read: the screen is sideways, and the button sits in
    the bottom right corner (src/ui/LiveStage.tsx: 20 from the edges, 150 wide, 52 tall)."""
    m = re.search(r"(\d+)x(\d+)", adb("shell", "wm", "size"))
    a, b = (int(m.group(1)), int(m.group(2))) if m else (1080, 2400)
    width, height = max(a, b), min(a, b)
    d = re.search(r"(\d+)", adb("shell", "wm", "density") or "")
    scale = (int(d.group(1)) if d else 420) / 160
    return width - int((20 + 75) * scale), height - int((20 + 26) * scale)


def press(at):
    adb("shell", "input", "tap", str(at[0]), str(at[1]))


def expect(name, ok, detail=""):
    log(f"{'PASS' if ok else 'FAIL'} {name}{'' if ok else f'  [{detail}]'}")
    if not ok:
        failures.append(name)


def main(apk):
    os.makedirs(OUT, exist_ok=True)
    adb("wait-for-device", timeout=300)
    adb("shell", "pm", "disable-user", "--user", "0", "com.google.android.apps.nexuslauncher")
    adb("uninstall", PKG)
    log("installing")
    # -g allows the camera and microphone, as a person would on the first Go live.
    adb("install", "-r", "-g", apk, check=True, timeout=240)
    # The proof screen's state is read from the log, which a long run must not push out.
    adb("logcat", "-G", "16M")
    adb("logcat", "-c")

    first, first_path = receiver("first")
    adb("shell", "am", "start", "-W", "-a", "android.intent.action.VIEW", "-d", "upcz://live-proof", PKG)
    ready = wait_state({"ready"}, 90)
    shot("proof-ready")
    expect("the proof screen opens", bool(ready), ready or screen_text())
    if not ready:
        crash_log()
        raise SystemExit(1)
    # Start and End are one button, in one place. Find it while the screen can still be read.
    button = find(r"^Start$", 60) or start_button()
    # The camera's preview starts, and the app's opening finishes: until then it covers the screen
    # and takes taps (run 3).
    time.sleep(10)
    # Press again only while the app still says nothing has begun: a press that did take turns the
    # button into End, and pressing that would stop the stream.
    for attempt in range(3):
        press(button)
        began = wait_state({"connecting", "live", "reconnecting"}, 20)
        if began:
            break
        log(f"after Start (try {attempt + 1}): {proof_state()[1] or 'nothing in the log'}")
        if proof_state()[0] != "ready":
            break
    live = wait_state({"live"}, 60)
    expect("the app goes live", bool(live), proof_state()[1])
    if not live and not alive():
        crash_log()
    if not live:
        shot("proof-not-live")
        print(adb("logcat", "-d", "-s", "ExpoLiveStream:*", "RtmpCamera2:*", "Rtmp*:*")[-6000:], flush=True)
        stop(first)
        raise SystemExit(1)
    time.sleep(25)
    shot("proof-live")
    phase, line = proof_state()
    log(line)
    expect("the app stays live for 25 seconds", phase == "live" and "library streaming" in line, line)

    log("dropping the signal: the server stops")
    stop(first)
    trying = wait_state({"reconnecting"}, 30)
    shot("proof-dropped")
    expect("the app says it is trying again", bool(trying) and "The signal dropped. Trying again" in trying, trying)

    time.sleep(8)  # a few tries fail while the server is away
    second, second_path = receiver("second")
    back = wait_state({"live"}, 60)
    expect("the app comes back by itself", bool(back), proof_state()[1])
    if not alive():
        shot("proof-app-gone")
        crash_log()
        stop(second)
        raise SystemExit(1)
    time.sleep(15)
    shot("proof-back")
    phase, line = proof_state()
    log(line)
    expect("the app stays live after coming back", phase == "live" and "library streaming" in line, line)

    # End asks once more ("Tap again to end"), so a stray tap can't end a service.
    press(button)
    time.sleep(1.5)
    phase, line = proof_state()
    expect("one tap on End doesn't end it", phase == "live", line)
    press(button)
    ended = wait_state({"ended"}, 20)
    expect("End stops the stream", bool(ended) and "The stream has ended" in ended, proof_state()[1])
    shot("proof-ended")
    time.sleep(3)
    stop(second)
    expect("the app is still running", alive())

    for name, path, at_least in (("first", first_path, 20), ("second", second_path, 10)):
        info = probe(path)
        log(f"{name} recording: {info}")
        expect(f"the {name} recording has H.264 video", bool(info) and info["video"] == "h264", info)
        expect(f"the {name} recording has AAC sound", bool(info) and info["audio"] == "aac", info)
        expect(f"the {name} recording is at least {at_least} seconds", bool(info) and info["seconds"] >= at_least, info)
        w, _, h = (info or {}).get("size", "0x0").partition("x")
        sideways = w.isdigit() and h.isdigit() and int(w) > int(h)
        expect(f"the {name} recording is filmed sideways", sideways, info)
        picture = frames(path, name) if info else None
        if picture:
            from PIL import Image
            import io
            from android_smoke import print_image
            im = Image.open(picture).convert("RGB")
            im.thumbnail((360, 640))
            buf = io.BytesIO()
            im.save(buf, "JPEG", quality=62)
            print_image(f"{name}-received-frame", buf.getvalue())

    print(adb("logcat", "-d", "-s", "ExpoLiveStream:*")[-4000:], flush=True)
    if failures:
        log(f"{len(failures)} failed: {failures}")
        raise SystemExit(1)
    log("the stream proof passed")


if __name__ == "__main__":
    main(sys.argv[1])
