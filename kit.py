#!/usr/bin/env python3
"""Explainer Kit: one text file in, one finished video out.

  python kit.py doctor                     is everything installed?
  python kit.py new my-video [--long]      start a script from a template
  python kit.py check scripts/my-video.json
  python kit.py make scripts/my-video.json [--draft] [--theme ember]
  python kit.py frame scripts/my-video.json 12.5      one still image at 12.5 seconds
  python kit.py login                      connect your YouTube channel (once)
  python kit.py upload scripts/my-video.json
  python kit.py autopilot                  render and upload everything due in queue/
  python kit.py music | themes | voices
"""
import argparse
import datetime
import glob
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import zlib

ROOT = os.path.dirname(os.path.abspath(__file__))
FPS = 30
SIZE = {"short": (1080, 1920), "long": (1920, 1080)}


def path(*parts):
    return os.path.join(ROOT, *parts)


def load(p):
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def save(p, data):
    with open(p, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)


def edition():
    return load(path("edition.json"))


def script_id(p):
    return os.path.splitext(os.path.basename(p))[0]


def clock(seconds):
    s = int(round(seconds))
    h, m, sec = s // 3600, s % 3600 // 60, s % 60
    return f"{h}:{m:02d}:{sec:02d}" if h else f"{m}:{sec:02d}"


# ---------- setup ----------
def doctor(_):
    ok = True

    def line(good, what, fix=""):
        nonlocal ok
        ok &= good
        print(("  ok       " if good else "  MISSING  ") + what + ("" if good else f"\n           {fix}"))

    v = sys.version_info
    line((3, 10) <= v[:2] <= (3, 12), f"Python {v.major}.{v.minor} (needs 3.10 to 3.12)",
         "The voice library doesn't support this Python version. Install 3.12, or use Docker (docs/guide.html).")
    line(bool(shutil.which("ffmpeg") and shutil.which("ffprobe")), "ffmpeg", "https://ffmpeg.org/download.html")
    line(bool(shutil.which("espeak-ng")), "espeak-ng", "https://github.com/espeak-ng/espeak-ng/releases")
    node = shutil.which("node")
    major = int(subprocess.check_output([node, "-v"], text=True).strip()[1:].split(".")[0]) if node else 0
    line(major >= 18, f"Node.js {major or ''} (needs 18+)", "https://nodejs.org")
    line(os.path.isdir(path("render", "node_modules")), "animation engine", "cd render, then: npm ci")
    for mod, name in [("kokoro", "voice"), ("numpy", "numpy"), ("soundfile", "soundfile")]:
        try:
            __import__(mod)
            line(True, name)
        except Exception as e:
            line(False, name, f"pip install -r requirements.txt   ({type(e).__name__})")
    print("\nReady. Try: python kit.py make examples/compound-interest.json --draft" if ok else "\nFix the lines marked MISSING, then run this again.")
    return 0 if ok else 1


def new(a):
    fmt = "long" if a.long else "short"
    if a.long and edition().get("shorts_only"):
        raise SystemExit("Long videos are part of the full Explainer Kit.")
    slug = re.sub(r"[^a-z0-9]+", "-", a.name.lower()).strip("-")
    os.makedirs(path("scripts"), exist_ok=True)
    out = path("scripts", slug + ".json")
    if os.path.exists(out):
        raise SystemExit(f"{out} already exists.")
    s = {
        "format": fmt, "title": a.name, "description": "", "tags": [], "hashtags": [], "music_mood": "focus",
        "hook_text": "Say the surprise in one line", "sources": [],
        "scenes": {"main": {"kind": "steps", "title": "How it works"}, "end": {"kind": "title", "text": "The takeaway", "sub": "in five words"}},
        "lines": [
            {"text": "Open with the surprising fact, not with a greeting.", "scene": "main", "delivery": "punch",
             "do": ["title: The *surprise* @word=Open", "step: The surprising fact @word=surprising"]},
            {"text": "Then show the first step while you say it.", "scene": "main", "do": ["step: First step @word=first", "badge: one idea @word=say"]},
            {"text": "End on the one thing worth remembering.", "scene": "end", "delivery": "reveal", "do": ["badge: remember this @word=remembering."]},
        ],
    }
    if fmt == "long":
        s["thumbnail"] = {"text": "Three Big Words"}
        s["chapters"] = [{"line": 0, "title": "The problem"}, {"line": 1, "title": "How it works"}, {"line": 2, "title": "The takeaway"}]
    if a.template:
        found = sorted(glob.glob(path("templates", a.template + "*.json")))
        if len(found) != 1:
            raise SystemExit("No such template. Script templates come with the Studio edition: " + (", ".join(script_id(f) for f in sorted(glob.glob(path("templates", "*.json")))) or "none here") + ".")
        s = load(found[0])
        s.pop("template", None)
        s["title"] = a.name
    save(out, s)
    print(f"Created {os.path.relpath(out)}. Edit it, then: python kit.py check {os.path.relpath(out)}")


def run_check(p, quiet=False):
    import check
    errs, warns, rep = check.check(p, load(path("channel.json")), edition())
    if not quiet or errs:
        if rep:
            print(f"{script_id(p)}: about {clock(rep['duration'])}, {rep['changes']} visual changes, longest still moment {rep['max_gap']:.1f}s")
        for w in warns:
            print(f"  note   {w}")
        for e in errs:
            print(f"  ERROR  {e}")
        if not errs:
            print("  ready to render")
    return not errs


# ---------- render ----------
def activate(theme, cfg):
    """Write the theme and channel name where the animation engine reads them."""
    f = path("themes", theme + ".json")
    if not os.path.exists(f):
        have = ", ".join(sorted(script_id(x) for x in glob.glob(path("themes", "*.json"))))
        raise SystemExit(f"No theme {theme!r}. You have: {have}")
    mark = edition().get("wordmark") or cfg["name"]
    save(path("render", "src", "active.json"), {**load(f), "wordmark": mark})


def narrate(script, work, cfg):
    """One audio file per line, cached by its text, so editing one line only re-records that line."""
    import mix
    import tts
    fmt = script["format"]
    voice, speed = script.get("voice") or cfg["voice"], cfg["speed"][fmt]
    audio = os.path.join(work, "audio")
    os.makedirs(audio, exist_ok=True)
    padded, lines, t = [], [], 0.0
    for i, ln in enumerate(script["lines"]):
        mult, pause = tts.DELIVERY[ln.get("delivery", "normal")]
        key = hashlib.sha1(json.dumps([ln["text"], tts.lexicon_key(ln["text"]), voice, speed * mult]).encode()).hexdigest()[:16]
        wav = os.path.join(audio, key + ".wav")
        if not os.path.exists(wav + ".json"):
            save(wav + ".json", tts.speak_line(ln["text"], wav, speed * mult, voice))
        seg = tts.duration(wav) + pause * cfg["pause_scale"][fmt] + float(ln.get("hold", 0))
        pw = os.path.join(audio, f"{key}-{seg:.3f}.wav")
        if not os.path.exists(pw):
            mix.pad_audio(wav, seg, pw)
        padded.append(pw)
        lines.append({"i": i, "start": round(t, 3), "end": round(t + seg, 3), "text": ln["text"],
                      "words": [[round(s + t, 3), round(e + t, 3), w] for s, e, w in load(wav + ".json")],
                      "scene": ln.get("scene"), "do": ln.get("do", []), "sfx": ln.get("sfx")})
        t += seg
    out = os.path.join(work, "narration.wav")
    mix.concat_audio(padded, out)
    guessed = sorted({w for ln in script["lines"] for w in tts.unknown_names(ln["text"])})
    if guessed:
        print("  the voice guessed these; if one sounds wrong, add it to pronounce.json: " + ", ".join(guessed))
    return out, lines, t


def write_timeline(script, sid, lines, total, work):
    w, h = SIZE[script["format"]]
    tl = {"id": sid, "format": script["format"], "fps": FPS, "width": w, "height": h, "duration": round(total, 3),
          "frames": int(round(total * FPS)), "title": script["title"], "thumbnail": script.get("thumbnail"),
          "hook_text": script.get("hook_text"), "end_text": script.get("end_text"), "scenes": script["scenes"],
          "chapters": [{"start": lines[c["line"]]["start"], "title": c["title"]}
                       for c in script.get("chapters", []) if c["line"] < len(lines)],
          "lines": lines}
    p = os.path.join(work, "timeline.json")
    save(p, tl)
    return p, tl


def remotion(*args):
    npx = shutil.which("npx")
    if not npx or not os.path.isdir(path("render", "node_modules")):
        raise SystemExit("The animation engine isn't installed. Run: python kit.py doctor")
    r = subprocess.run([npx, "remotion", *args, "--timeout=120000", "--log=warn"], cwd=path("render"))
    if r.returncode:
        raise SystemExit("The animation step failed. The message above says where.")


def prepare(a, need_ok=True):
    p = os.path.abspath(a.script)
    if not os.path.exists(p):
        raise SystemExit(f"No such file: {a.script}")
    if not run_check(p, quiet=True) and need_ok:
        raise SystemExit("Fix the errors above first.")
    script, cfg, sid = load(p), load(path("channel.json")), script_id(p)
    work = path("output", sid)
    os.makedirs(work, exist_ok=True)
    activate(getattr(a, "theme", None) or script.get("theme") or cfg["theme"], cfg)
    return p, script, cfg, sid, work


def description(script, cfg, chapters, tracks):
    import music
    parts = [script.get("description", "").strip()]
    if script["format"] == "long" and len(chapters) >= 3:
        parts.append("Chapters:\n" + "\n".join(f"{clock(c['start'])} {c['title']}" for c in chapters))
    if script.get("sources"):
        parts.append("Sources:\n" + "\n".join(f"- {u}" for u in script["sources"]))
    parts += [music.credit(tracks), cfg.get("description_footer", ""), " ".join(script.get("hashtags", []))]
    return "\n\n".join(x for x in parts if x)


def make(a):
    import mix
    import music
    import tts
    _, script, cfg, sid, work = prepare(a)
    fmt, draft = script["format"], a.draft
    print(f"[{sid}] 1/3 voice")
    narration, lines, total = narrate(script, work, cfg)
    if fmt == "short" and total > 180:
        raise SystemExit(f"This Short runs {clock(total)}; YouTube's limit is 3:00. Cut some lines or make it long.")
    tl_path, tl = write_timeline(script, sid, lines, total, work)

    print(f"[{sid}] 2/3 animation ({clock(total)}{', draft quality' if draft else ''})")
    picture = os.path.join(work, "picture.mp4")
    quality = ["--scale=0.5", "--crf=26"] if draft else ["--crf=18"]
    remotion("render", "src/index.ts", "Main", picture, f"--props={tl_path}", "--codec=h264", "--muted",
             f"--concurrency={a.jobs or max(1, (os.cpu_count() or 4) - 1)}", *quality)
    if fmt == "long":
        remotion("still", "src/index.ts", "Thumbnail", os.path.join(work, "thumbnail.jpg"), f"--props={tl_path}",
                 "--image-format=jpeg", "--jpeg-quality=92")

    print(f"[{sid}] 3/3 sound")
    bed, tracks = None, []
    mood = script.get("music_mood", "focus")
    if cfg.get("music") and mood != "none":
        try:
            music.fetch(mood)
            seed = zlib.crc32(sid.encode()) % 1_000_000
            bed, tracks = music.bed(mood, work, total, narration, fmt, seed=seed)
        except Exception as e:
            print(f"  no music this time ({e})")
    effects = []
    for ln in lines:
        for item in ([ln["sfx"]] if isinstance(ln["sfx"], str) else ln["sfx"] or []):
            kind, _, at = item.partition("@")
            effects.append((ln["start"] + float(at or 0), mix.sfx(kind, os.path.join(work, "sfx", kind + ".wav")), 0.5))
    final = os.path.join(work, "draft.mp4" if draft else "final.mp4")
    mix.mux(picture, narration, final, total, fmt, music=bed, sfx_events=effects)
    tts.write_srt([w for ln in lines for w in ln["words"]], os.path.join(work, "captions.srt"))
    save(os.path.join(work, "meta.json"), {"title": script["title"], "description": description(script, cfg, tl["chapters"], tracks),
                                           "tags": script.get("tags", []), "duration": total})
    print(f"\nDone: {os.path.relpath(final)}")
    return final


def frame(a):
    """One still, without re-recording if the voice is already there. The quick way to check a layout."""
    _, script, cfg, sid, work = prepare(a)
    _, lines, total = narrate(script, work, cfg)
    tl_path, _ = write_timeline(script, sid, lines, total, work)
    n = min(int(a.second * FPS), int(total * FPS) - 1)
    out = os.path.join(work, f"frame-{a.second:g}s.png")
    remotion("still", "src/index.ts", "Main", out, f"--props={tl_path}", f"--frame={n}")
    print(f"Done: {os.path.relpath(out)}")


# ---------- publish ----------
def need_upload():
    if not os.path.exists(path("upload.py")):
        raise SystemExit("Uploading is part of the full Explainer Kit. Your finished video is in output/.")
    os.chdir(ROOT)
    import upload
    return upload


def login(_):
    up = need_upload()
    if not os.path.exists(up.SECRET):
        raise SystemExit(f"Put your Google OAuth file here first, named {up.SECRET} (docs/guide.html, \"Connect YouTube\").")
    up.get_credentials(interactive=True)
    print("Connected. Keep yt_token.json private: it can post to your channel.")


def upload_one(p, min_date=None):
    up = need_upload()
    script, cfg, sid = load(p), load(path("channel.json")), script_id(p)
    if script.get("published"):
        print(f"{sid} is already uploaded: {script['published']['url']}")
        return
    work, pub = path("output", sid), cfg["publish"]
    final = os.path.join(work, "final.mp4")
    if not os.path.exists(final):
        raise SystemExit(f"Render it first: python kit.py make {os.path.relpath(p)}")
    meta, mode, fmt = load(os.path.join(work, "meta.json")), pub["mode"], script["format"]
    if mode not in ("private", "unlisted", "public", "schedule"):
        raise SystemExit("channel.json publish.mode must be private, unlisted, public or schedule")
    at = None
    if mode == "schedule":
        taken = [load(x).get("published", {}).get("publish_at") for d in ("done", "scripts", "queue") for x in glob.glob(path(d, "*.json"))]
        at = up.next_slot(fmt, cfg, [x for x in taken if x], min_date=min_date)
    thumb, srt = os.path.join(work, "thumbnail.jpg"), os.path.join(work, "captions.srt")
    vid = up.upload(final, meta, publish_at=at, privacy="private" if at else mode, category=pub.get("category", "27"),
                    synthetic=pub.get("altered_or_synthetic", False), thumb=thumb if fmt == "long" else None,
                    srt=srt if fmt == "long" else None, playlist=script.get("playlist"),
                    comment=script.get("comment") if mode == "public" else None)
    script["published"] = {"video_id": vid, "url": f"https://youtu.be/{vid}", "publish_at": at,
                           "comment": script.get("comment"), "comment_posted": mode == "public"}
    save(p, script)
    print(f"Uploaded ({'goes public ' + at if at else mode}): https://youtu.be/{vid}")


def upload_cmd(a):
    upload_one(os.path.abspath(a.script))


def autopilot(a):
    """One pass over queue/. A file named 2027-02-01-title.json waits for that date; others go now. Run it from cron
    or Windows Task Scheduler. A script that fails moves to failed/ so it can't block the rest."""
    up = need_upload()
    for d in ("queue", "done", "failed"):
        os.makedirs(path(d), exist_ok=True)
    today, bad = datetime.date.today().isoformat(), 0
    for p in sorted(glob.glob(path("queue", "*.json"))):
        m = re.match(r"\d{4}-\d\d-\d\d", script_id(p))
        if m and m[0] > today:
            continue
        try:
            make(argparse.Namespace(script=p, theme=None, draft=False, jobs=a.jobs))
            upload_one(p, m[0] if m else None)
            os.replace(p, path("done", os.path.basename(p)))
        except (Exception, SystemExit) as e:
            bad += 1
            os.replace(p, path("failed", os.path.basename(p)))
            print(f"FAILED {script_id(p)}: {e}")
    posted = up.post_pending_comments(path("done"))
    print(f"Autopilot finished. {posted} first comment(s) posted, {bad} failed.")
    return 1 if bad else 0


def music_cmd(_):
    import music
    music.fetch()


def themes(_):
    for f in sorted(glob.glob(path("themes", "*.json"))):
        print(" ", script_id(f))


def voices(_):
    import tts
    for k, v in tts.VOICES.items():
        print(f"  {k:12} {v}")


def main():
    ap = argparse.ArgumentParser(prog="kit.py", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    def cmd(name, fn, *args):
        p = sub.add_parser(name)
        for flags, kw in args:
            p.add_argument(*flags, **kw)
        p.set_defaults(fn=fn)

    script = (["script"], {})
    theme = (["--theme"], {"help": "use this theme instead of the one in channel.json"})
    jobs = (["--jobs"], {"type": int, "help": "browser tabs used for rendering (lower it if memory runs out)"})
    cmd("doctor", doctor)
    cmd("new", new, (["name"], {}), (["--long"], {"action": "store_true"}), (["--template"], {"help": "Studio edition: start from a file in templates/, e.g. 01"}))
    cmd("check", lambda a: 0 if all([run_check(p) for p in a.scripts]) else 1, (["scripts"], {"nargs": "+"}))
    cmd("make", make, script, theme, jobs, (["--draft"], {"action": "store_true", "help": "half size, much faster"}))
    cmd("frame", frame, script, (["second"], {"type": float}), theme)
    cmd("login", login)
    cmd("upload", upload_cmd, script)
    cmd("autopilot", autopilot, jobs)
    cmd("music", music_cmd)
    cmd("themes", themes)
    cmd("voices", voices)
    a = ap.parse_args()
    r = a.fn(a)
    sys.exit(r if isinstance(r, int) else 0)


if __name__ == "__main__":
    main()
