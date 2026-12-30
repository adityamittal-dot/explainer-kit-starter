# Explainer Kit Starter

Write one JSON file, get a narrated, animated Short about code. It runs on your own computer: no account, no API key,
no monthly fee.

[![Preview of a Short about SQL NULL](https://adityamittal-dot.github.io/explainer-kit-starter/sql-null-trap.gif)](https://adityamittal-dot.github.io/explainer-kit-starter/)

**[Watch the example videos with sound](https://adityamittal-dot.github.io/explainer-kit-starter/)**. GitHub Actions
renders the Starter ones from the files in [`examples/`](examples).

## How it works

A video is a list of lines. Each line says what the narrator says, which picture is on screen, and what moves:

```json
{ "text": "So the filter drops the row.",
  "scene": "users",
  "do": ["highlight: row2 @word=drops"] }
```

`@word=drops` makes the highlight land as the voice says "drops". The kit records the voice (Kokoro, on your machine),
draws the animation (Remotion), adds captions, sound effects and music, and writes an MP4.

## Try it

With Docker, on Mac or Linux:

```
git clone https://github.com/adityamittal-dot/explainer-kit-starter && cd explainer-kit-starter
docker build -t explainer-kit .
docker run --rm -v "$PWD:/kit" -v /kit/render/node_modules -v kit-voice:/root/.cache explainer-kit make examples/sql-null-trap.json --draft
```

The video lands in `output/sql-null-trap/`. For Windows, or to install without Docker, open `docs/guide.html`.
You need about 6 GB of disk space and 8 GB of memory. No graphics card. The [tests](https://github.com/adityamittal-dot/explainer-kit-starter/actions/workflows/test.yml)
set it up and render a draft on Linux, Mac, Windows and in Docker.

## What's free and what isn't

| | Starter (this repo) | [Full kit](https://adityamittal3.gumroad.com/l/explainer-kit) |
|---|---|---|
| Shorts | yes | yes |
| Long videos with chapters | | yes |
| Scenes | title, steps, table, chart, code | also network, sequence, terminal, browser, wave |
| Themes | 1 | 6 |
| Mark on the video | "MADE WITH EXPLAINER KIT" | your channel name |
| Claude Code commands to draft and fact-check a script | | yes |
| YouTube upload script | | yes (not tested with a real account yet) |

## Good to know

- The voice is synthetic, and in English.
- Rendering takes minutes, not seconds.
- Remotion has its own licence: companies with 4 or more people need to buy one.
- The Starter is free to use, but it isn't open source. See [`LICENSE.txt`](LICENSE.txt).

## Something broke, or you want a video made for you?

[Open an issue](https://github.com/adityamittal-dot/explainer-kit-starter/issues/new/choose). There is a form for
problems and one for asking about a custom video.

I also run [Stack Animated](https://www.youtube.com/@StackAnimated), a small channel. This kit grew out of the tool
that makes its videos.
