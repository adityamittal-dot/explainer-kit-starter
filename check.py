"""Checks a script before it renders: missing parts, unknown directives, and the pacing rules (something must move
every few seconds, and no counter may show a number the narrator doesn't say)."""
import json
import os
import re

import music
import mix

REPO_DIR = os.path.dirname(os.path.abspath(__file__))
DELIVERY_MODES = {
    "normal": (1.0, 0.18),
    "punch": (1.04, 0.10),
    "reveal": (0.95, 0.45),
    "aside": (1.06, 0.10),
    "slow": (0.92, 0.35),
}
DELIVERY = set(DELIVERY_MODES.keys())
REQUIRED = ["format", "title", "lines", "scenes"]
KINDS = {"browser", "network", "sequence", "code", "table", "terminal", "steps", "title", "chart", "wave"}
WAVES = {"sine", "flipped", "fast", "noise", "square", "flat", "sum"}

CHANGE_VERBS = {
    "type", "press", "focus", "highlight", "zoom", "pan", "title", "card",
    "count", "strike", "mark", "packet", "arrow", "lock", "badge", "code",
    "fanout", "paint", "row", "step", "label", "clear", "chip", "x", "check",
    "replace", "sweep", "roadmap", "tick", "list", "park", "unpark", "inset",
    "ghost", "commit", "source", "parts", "part", "strip", "cell",
}
IDLE_VERBS = {"flow", "ambient", "tilt"}

UNITS = {
    "zero": 0, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
    "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
    "eleven": 11, "twelve": 12, "thirteen": 13, "fourteen": 14,
    "fifteen": 15, "sixteen": 16, "seventeen": 17, "eighteen": 18,
    "nineteen": 19,
}
TENS = {
    "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50,
    "sixty": 60, "seventy": 70, "eighty": 80, "ninety": 90,
}
SCALES = {
    "hundred": 100, "thousand": 1000, "million": 1_000_000,
    "billion": 1_000_000_000, "trillion": 1_000_000_000_000,
}


def normalize_word(w):
    return re.sub(r"^[^a-z0-9]+|[^a-z0-9]+$", "", w.strip().strip("\"'").lower())


def extract_numbers_from_text(text):
    """Extract numeric values from both digits and English number words in text."""
    nums = set()
    # Digit literals (e.g. 200, 1,000, 1.3, 4.5)
    for m in re.finditer(r"(?<![A-Za-z0-9.])(\d+(?:,\d{3})*(?:\.\d+)?)(?![A-Za-z0-9.])", text):
        try:
            nums.add(float(m.group(1).replace(",", "")))
        except ValueError:
            pass

    # Word numbers (including hyphenated like "three-way", "twenty-one")
    tokens = [re.sub(r"^[^a-z]+|[^a-z]+$", "", tok.lower()) for tok in re.split(r"[\s\-]+", text)]
    current = 0
    total = 0
    in_num = False

    def flush():
        nonlocal current, total, in_num
        if in_num:
            nums.add(float(total + current))
        current = 0
        total = 0
        in_num = False

    for tok in tokens:
        if not tok:
            flush()
            continue
        if tok == "and" and in_num:
            continue
        if tok in UNITS:
            current += UNITS[tok]
            in_num = True
        elif tok in TENS:
            current += TENS[tok]
            in_num = True
        elif tok == "hundred":
            current = (current if current else 1) * 100
            in_num = True
        elif tok in SCALES and tok != "hundred":
            scale = SCALES[tok]
            total += (current if current else 1) * scale
            current = 0
            in_num = True
        else:
            flush()
    flush()
    return nums


def parse_count_target(arg):
    """Return target float value from `count: <from> -> <to> ...` or None."""
    cleaned = re.sub(r'\s+(?:at|fmt)=(?:"[^"]*"|\'[^\']*\'|\S+)', "", arg, flags=re.IGNORECASE).strip()
    m = re.match(
        r"^([+-]?\d+(?:[.,]\d+|(?:\s\d{3})+)*(?:\.\d+)?)\s*(?:->|-->|→)\s*([+-]?\d+(?:[.,]\d+|(?:\s\d{3})+)*(?:\.\d+)?)",
        cleaned,
    )
    if not m:
        return None
    try:
        return float(re.sub(r"[\s,]+", "", m.group(2)))
    except ValueError:
        return None


def extract_card_words(arg):
    cleaned = re.sub(r'\s+(?:sub|color|style)=(?:"[^"]*"|\'[^\']*\'|[\s\S]*?)(?=\s+(?:sub|color|style)=|$)', "", arg, flags=re.IGNORECASE)
    cleaned = cleaned.strip().strip("\"'")
    return [w for w in cleaned.split() if w]


def estimate_timings(lines, fmt, cfg, timeline_path=None):
    """Return list of (start, end, words_list) per line using timeline.json if matching, else WPM estimate."""
    if timeline_path and os.path.exists(timeline_path):
        try:
            with open(timeline_path, encoding="utf-8") as f:
                tl = json.load(f)
            tl_lines = tl.get("lines") or []
            if len(tl_lines) == len(lines) and all(
                (tl_lines[i].get("text") or "").strip() == (lines[i].get("text") or "").strip()
                for i in range(len(lines))
            ):
                return [
                    (float(ln["start"]), float(ln["end"]), ln.get("words") or [])
                    for ln in tl_lines
                ], "timeline"
        except (OSError, ValueError, KeyError):
            pass

    wpm = 180.0 if fmt == "short" else 170.0
    pause_scale = float(cfg.get("pause_scale", {}).get(fmt, 1.0))
    out = []
    t = 0.0
    for ln in lines:
        txt = (ln.get("text") or "").strip()
        raw_words = txt.split()
        n_words = max(1, len(raw_words))
        speech_s = n_words / (wpm / 60.0)
        _, base_pause = DELIVERY_MODES.get(ln.get("delivery", "normal"), DELIVERY_MODES["normal"])
        pause_s = base_pause * pause_scale + float(ln.get("hold", 0))
        seg_s = speech_s + pause_s
        # Synthesize even word timings within speech_s
        word_dur = speech_s / n_words
        synth_words = [
            [t + idx * word_dur, t + (idx + 1) * word_dur, w]
            for idx, w in enumerate(raw_words)
        ]
        out.append((t, t + seg_s, synth_words))
        t += seg_s
    return out, "wpm_estimate"


def lint_pacing(s, cfg, errs, warns, timeline_path=None):
    fmt = s["format"]
    lines = s["lines"]
    timings, source_kind = estimate_timings(lines, fmt, cfg, timeline_path)
    total_dur = timings[-1][1] if timings else 0.0

    change_times = []
    directive_change_times = []
    card_times = []
    zoom_times = []
    prev_scene = None

    for i, ln in enumerate(lines):
        start_s, end_s, words = timings[i]
        text = ln.get("text", "")
        scene_id = ln.get("scene")
        if i > 0 and scene_id != prev_scene:
            change_times.append(start_s)
        prev_scene = scene_id

        do_list = ln.get("do") or []
        n = len(do_list)
        for k, raw in enumerate(do_list):
            raw_str = str(raw).strip()
            if not raw_str:
                continue
            d_time = start_s + (k * (end_s - start_s)) / max(n, 1)
            body = raw_str

            wm = re.search(r'\s*@word=("[^"]+"|\'[^\']+\'|\S+)\s*$', raw_str, re.IGNORECASE)
            if wm:
                body = raw_str[:wm.start()].strip()
                want = normalize_word(wm.group(1))
                matched_start = None
                for ws, _we, wtext in words:
                    nw = normalize_word(wtext)
                    nw_poss = normalize_word(re.sub(r"['’]s\b", "", wtext, flags=re.IGNORECASE))
                    if nw == want or nw_poss == want:
                        matched_start = float(ws)
                        break
                if matched_start is not None:
                    d_time = max(0.0, matched_start - 0.1)
                else:
                    warns.append(f"line {i}: @word={wm.group(1)} did not match any word in text")
            else:
                om = re.search(r"\s*@(\d+(?:\.\d+)?)\s*$", raw_str)
                if om:
                    body = raw_str[:om.start()].strip()
                    d_time = start_s + float(om.group(1))

            low = body.lower()
            if low == "clear" or low.startswith("clear:"):
                cmd, arg = "clear", ""
            elif ":" in body:
                cmd, arg = body.split(":", 1)
                cmd = cmd.strip().lower()
                arg = arg.strip()
            else:
                warns.append(f"line {i}: unknown directive syntax {raw_str!r}")
                continue

            if cmd in IDLE_VERBS:
                continue
            if cmd not in CHANGE_VERBS:
                warns.append(f"line {i}: unknown directive verb {cmd!r}")
                continue

            change_times.append(d_time)
            directive_change_times.append(d_time)

            if cmd == "card":
                card_times.append(d_time)
                c_words = extract_card_words(arg)
                if len(c_words) > 4:
                    warns.append(f"line {i}: card text has {len(c_words)} words (max 4): {arg!r}")

            if cmd == "zoom" and not re.match(r"^out$", arg, re.IGNORECASE):
                zoom_times.append(d_time)

            if cmd == "count":
                target_val = parse_count_target(arg)
                if target_val is None:
                    errs.append(f"line {i}: malformed count directive {raw_str!r}")
                else:
                    spoken_nums = extract_numbers_from_text(text)
                    if not any(abs(target_val - v) < 1e-6 for v in spoken_nums):
                        errs.append(
                            f"line {i}: count target {target_val:g} does not match any number in line text {text!r}"
                        )

    # First change <= 1.0 s from t=0
    first_change = min(directive_change_times) if directive_change_times else None
    if first_change is None or first_change > 1.0 + 1e-6:
        val_str = f"{first_change:.2f}s" if first_change is not None else "none"
        errs.append(f"first visual change at {val_str} (must be <= 1.0s from t=0)")

    # Gap checks
    sorted_changes = sorted(change_times)
    points = [0.0]
    for pt in sorted_changes:
        if pt - points[-1] > 1e-4 and pt < total_dur:
            points.append(pt)
    if total_dur - points[-1] > 1e-4:
        points.append(total_dur)

    gaps = [(points[j], points[j + 1] - points[j]) for j in range(len(points) - 1)]
    max_gap = max((g for _, g in gaps), default=0.0)
    avg_gap = total_dur / max(1, len(sorted_changes))
    hard_max = 3.5 if fmt == "short" else 6.0
    target_avg = 2.0 if fmt == "short" else 4.0

    for g_start, g_len in gaps:
        if g_len > hard_max + 1e-6:
            msg = f"visual gap of {g_len:.2f}s at t={g_start:.2f}s exceeds hard max {hard_max:.1f}s"
            if fmt == "short" or g_start < 60.0:
                errs.append(msg)
            else:
                warns.append(msg)

    if avg_gap > target_avg + 1e-6:
        warns.append(f"average visual-change gap {avg_gap:.2f}s exceeds target <= {target_avg:.1f}s")

    # Card rate limits
    card_min_gap = 4.0 if fmt == "short" else 20.0
    card_sorted = sorted(card_times)
    for j in range(len(card_sorted) - 1):
        if card_sorted[j + 1] - card_sorted[j] < card_min_gap - 1e-6:
            errs.append(
                f"cards at {card_sorted[j]:.2f}s and {card_sorted[j + 1]:.2f}s violate min {card_min_gap:.0f}s spacing"
            )

    # Zoom rate limits
    zoom_min_gap = 3.0 if fmt == "short" else 6.0
    zoom_sorted = sorted(zoom_times)
    for j in range(len(zoom_sorted) - 1):
        if zoom_sorted[j + 1] - zoom_sorted[j] < zoom_min_gap - 1e-6:
            errs.append(
                f"zooms at {zoom_sorted[j]:.2f}s and {zoom_sorted[j + 1]:.2f}s violate min {zoom_min_gap:.0f}s spacing"
            )

    report = {
        "source": source_kind,
        "duration": total_dur,
        "changes": len(sorted_changes),
        "first_change": first_change,
        "avg_gap": avg_gap,
        "max_gap": max_gap,
        "cards": len(card_sorted),
        "zooms": len(zoom_sorted),
    }
    return report


def check(path, cfg, edition=None):
    """Returns (errors, warnings, pacing report)."""
    errs, warns = [], []
    try:
        with open(path, encoding="utf-8") as f:
            s = json.load(f)
    except (OSError, ValueError) as e:
        return [f"cannot read the JSON: {e}"], [], None
    for k in REQUIRED:
        if not s.get(k):
            errs.append(f"missing {k!r}")
    if errs:
        return errs, warns, None
    fmt, lines, scenes = s["format"], s["lines"], s["scenes"]
    if fmt not in ("short", "long"):
        return ["format must be \"short\" or \"long\""], warns, None
    edition = edition or {}
    if fmt == "long" and edition.get("shorts_only"):
        errs.append("long videos are part of the full Explainer Kit; the starter makes Shorts")
    kinds = set(edition.get("scenes") or KINDS)
    for sid, sc in scenes.items():
        if sc.get("kind") not in KINDS:
            errs.append(f"scene {sid!r}: kind must be one of {sorted(KINDS)}")
        elif sc["kind"] not in kinds:
            errs.append(f"scene {sid!r}: {sc['kind']!r} scenes are part of the full Explainer Kit (starter: {sorted(kinds)})")
    if len(s["title"]) > 70:
        warns.append(f"title is {len(s['title'])} characters; past about 70 it gets cut on phones")
    if s.get("music_mood", "focus") not in music.MOODS + ["none"]:
        errs.append(f"music_mood must be one of {music.MOODS + ['none']}")
    if not s.get("sources"):
        warns.append("no sources listed: add the pages you checked your facts against")

    for i, ln in enumerate(lines):
        kind = scenes.get(ln.get("scene"), {}).get("kind")
        for d in ln.get("do") or []:
            if kind not in ("chart", "wave") or not str(d).startswith("row:"):
                continue
            cells = [c.strip() for c in re.sub(r"\s*@\S+$", "", str(d)[4:]).split("|")]
            if kind == "chart" and (len(cells) < 2 or not re.search(r"\d", cells[1])):
                errs.append(f"line {i}: a chart row is 'label | number', got {d!r}")
            if kind == "wave" and (len(cells) < 2 or cells[1].lower() not in WAVES):
                errs.append(f"line {i}: a wave row is 'label | shape' (use {sorted(WAVES)}), got {d!r}")
    lim = cfg["limits"][fmt]
    words = sum(len(ln.get("text", "").split()) for ln in lines)
    if words > lim["max_words"]:
        errs.append(f"{words} words (the limit for a {fmt} is {lim['max_words']})")
    if words < lim["min_words"]:
        warns.append(f"only {words} words; a {fmt} usually needs {lim['min_words']}+")
    banned = [p.lower() for p in cfg.get("banned_phrases", [])]
    for i, ln in enumerate(lines):
        t = ln.get("text", "").strip()
        if re.search(r"\[[A-Z][A-Z0-9 ]+\]", t + " ".join(str(d) for d in ln.get("do") or [])):
            warns.append(f"line {i}: still has a [PLACEHOLDER] from the template")
        if not t:
            errs.append(f"line {i}: empty text")
            continue
        n = len(t.split())
        if n > 32:
            errs.append(f"line {i}: {n} words; split it (one breath, one animation step)")
        if ln.get("delivery", "normal") not in DELIVERY:
            errs.append(f"line {i}: delivery must be one of {sorted(DELIVERY)}")
        if not 0 <= float(ln.get("hold", 0)) <= 4:
            errs.append(f"line {i}: hold must be 0-4 seconds")
        if ln.get("scene") not in scenes:
            errs.append(f"line {i}: scene {ln.get('scene')!r} is not defined in scenes")
        for item in ([ln["sfx"]] if isinstance(ln.get("sfx"), str) else ln.get("sfx") or []):
            if item.split("@")[0] not in mix.SFX:
                errs.append(f"line {i}: sfx {item!r} unknown (use {sorted(mix.SFX)})")
        for p in banned:
            if p in t.lower():
                warns.append(f"line {i}: worn-out phrase {p!r}")
    if len(lines[0].get("text", "").split()) > 20:
        warns.append("the first line is the hook: keep it to 20 words or fewer")
    if fmt == "long":
        ch = s.get("chapters") or []
        if len(ch) < 3:
            warns.append("YouTube shows chapters only when a video has 3 or more")
        elif ch[0].get("line") != 0:
            errs.append("the first chapter must start at line 0")
    return errs, warns, lint_pacing(s, cfg, errs, warns)
