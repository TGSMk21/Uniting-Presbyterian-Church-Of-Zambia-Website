#!/usr/bin/env python3
"""The stream proof (docs/design/STAFF-APP.md, T30): can the app send the phone's camera and
sound to a streaming server, and stay live when the signal drops?

On the CI machine, ffmpeg plays the streaming server (it listens for RTMP, the protocol YouTube
takes). The emulator reaches the CI machine at 10.0.2.2. The app is the stream-proof build,
whose hidden live-proof screen streams to rtmp://10.0.2.2:1935/live/proof.

1. Stream for about 25 seconds.
2. Stop the server, as if the signal dropped. The app must say it is trying again.
3. Start the server again. The app must come back by itself and stream for 15 more seconds.
4. End. Both recordings must hold H.264 video and AAC sound of the expected length.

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
from android_smoke import OUT, PKG, adb, alive, crash_log, find, log, nodes, shot, tap  # noqa: E402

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


def wait_for(pattern, timeout):
    end = time.time() + timeout
    while time.time() < end:
        text = screen_text()
        if re.search(pattern, text):
            return text
        if not alive():
            return None
        time.sleep(2)
    return None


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
    adb("logcat", "-c")

    first, first_path = receiver("first")
    adb("shell", "am", "start", "-W", "-a", "android.intent.action.VIEW", "-d", "upcz://live-proof", PKG)
    ready = wait_for(r"Stream proof", 90)
    shot("proof-ready")
    expect("the proof screen opens", bool(ready), screen_text())
    if not ready:
        crash_log()
        raise SystemExit(1)
    # The camera's preview starts, and the app's opening finishes: until then it covers the screen
    # and takes taps, though the screen's text below it can already be read (run 3).
    time.sleep(10)
    # Press Start again only while the screen, read afresh, still says nothing has begun: a press
    # that did take turns the button into End, and pressing that would stop the stream.
    for attempt in range(3):
        tap(r"^Start$")
        if wait_for(r"Connecting to YouTube|Live for|The signal dropped", 15):
            break
        text = screen_text()
        log(f"after Start (try {attempt + 1}): {text or 'the screen could not be read'}")
        if "Not live yet" not in text:
            break
    live = wait_for(r"Live for", 60)
    expect("the app goes live", bool(live), screen_text())
    if not live and not alive():
        crash_log()
    if not live:
        shot("proof-not-live")
        print(adb("logcat", "-d", "-s", "ExpoLiveStream:*", "RtmpCamera2:*", "Rtmp*:*")[-6000:], flush=True)
        stop(first)
        raise SystemExit(1)
    time.sleep(25)
    shot("proof-live")
    text = screen_text()
    log(text)
    expect("the app stays live for 25 seconds", "Live for" in text, text)

    log("dropping the signal: the server stops")
    stop(first)
    trying = wait_for(r"The signal dropped. Trying again", 30)
    shot("proof-dropped")
    expect("the app says it is trying again", bool(trying), screen_text())

    time.sleep(8)  # a few tries fail while the server is away
    second, second_path = receiver("second")
    back = wait_for(r"Live for", 60)
    expect("the app comes back by itself", bool(back), screen_text())
    if not alive():
        shot("proof-app-gone")
        crash_log()
        stop(second)
        raise SystemExit(1)
    time.sleep(15)
    shot("proof-back")

    tap(r"^End$")
    ended = wait_for(r"The stream has ended", 20)
    expect("End stops the stream", bool(ended), screen_text())
    time.sleep(3)
    stop(second)
    expect("the app is still running", alive())

    for name, path, at_least in (("first", first_path, 20), ("second", second_path, 10)):
        info = probe(path)
        log(f"{name} recording: {info}")
        expect(f"the {name} recording has H.264 video", bool(info) and info["video"] == "h264", info)
        expect(f"the {name} recording has AAC sound", bool(info) and info["audio"] == "aac", info)
        expect(f"the {name} recording is at least {at_least} seconds", bool(info) and info["seconds"] >= at_least, info)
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
