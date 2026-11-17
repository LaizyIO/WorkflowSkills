# Performance: measured figures

Measured on 17 November 2026 on the NOVA mockup video (24 scenes, 22 filmed, 8 min 37) with an Intel i7-8700K (6 cores, 12 threads) and an AMD Radeon RX 9060 XT. Other machines will differ; the ratios are what to remember.

## Filming

| Setup | 4 scenes (79 s of film) | 22 scenes (513 s of film) |
|---|---:|---:|
| One at a time, x264 through `npx`, encoding blocks the next scene | 144 s | about 15 min (extrapolated) |
| One at a time, direct ffmpeg, hardware encoder, encoding in the background | 86 s | — |
| 3 at a time | 40 s | 184 s to 253 s |
| 4 at a time | — | 149 s to 268 s |

- A scene cannot be filmed faster than its voice: gestures follow the narration in real time. The gains come from encoding and from filming several scenes at once.
- Beyond what the machine can draw, images are dropped and movements become jerky. The recorder measures this and films the affected scenes again alone; at 4 in parallel, up to 5 scenes needed it, which cancelled the gain. **3 is the default.**
- A scene whose voice and gestures did not change is not filmed again: after editing one scene, filming takes about 30 seconds.

## Rendering

Two renderers produce the same MP4 from the same montage:

| Renderer | 600 images of a filmed scene | Whole video (15,495 images, with sound) |
|---|---:|---:|
| Classic (`--classique`): a headless browser photographs every image | 68 s at best | 20 to 30 min (estimated, never timed end to end) |
| In the browser (default): Chrome decodes the clips and encodes the video itself | 16 to 21 s | **5 min 46** |

- The browser renderer is the default. Headless or with a visible window makes no difference (17 s against 16 s for 600 images).
- Its picture matches the classic one on filmed scenes (SSIM 0.987 on the same image, the difference being compression). It draws SVG images incompletely: brand images must be PNG.
- It needs a Remotion licence key (see SKILL.md).

For the classic renderer, on 600 images: `--concurrency=4` 68 s, `6` 77 to 80 s, `10` 101 s; with `--gl=angle --hardware-acceleration=if-possible` 85 s at 6 and 97 s at 10. More tabs is slower and the graphics card brings nothing there, so it runs with 4 tabs and no GPU option.

A per-scene render cache was written and abandoned before being validated: the browser renderer made it unnecessary.

To review the montage without rendering at all, use `npx remotion studio`.

## Not done, on purpose

Lowering the capture definition (2× the page size) would speed up both filming and rendering, at the price of softer zooms. It was ruled out; do not change `SCALE` in the recorder without asking.
