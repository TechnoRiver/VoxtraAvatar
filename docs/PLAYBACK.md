# Voxtra Avatar playback checks

| Song | Length | Stem shift | Matched windows | Lyric lines | Word highlights on |
|---|---:|---:|---:|---:|---:|
| Honest Ending | 3:33.20 | −22.02 ms | 66 | 50 | 41 lines |
| Click Bait (Remix) | 4:26.80 | −22.02 ms | 73 | 50 | 40 lines |
| My Heart, My Own | 2:42.32 | −23.98 ms | 41 | 24 | 21 lines |
| Not On Our Time | 3:41.76 | −22.02 ms | 60 | 29 | 21 lines |
| Where To, What’s Next | 4:34.28 | −22.02 ms | 68 | 33 | 24 lines |

The last two songs use the new v6pro mixes and the matching Remix vocal stems. Negative offsets advance the isolated vocal during analysis. The original mix stays on its original clock.

## Phase 8 lyric timing

| Performance | Sections aligned with English scores | Sections estimated from vocal activity |
|---|---:|---:|
| Honest Ending | 49 | 1 |
| Click Bait (Remix) | 49 | 1 |
| My Heart, My Own | 24 | 0 |
| Not On Our Time | 28 | 1 |
| Where To, What’s Next | 33 | 0 |

The source lyrics, cached recognition scores from the same aligned vocals and existing lyric cue times guided a new phoneme pass. The 147 lines with word cues used those times as constraints. The new motion engine calculated the mouth shapes and transitions for all five songs. These counts describe the alignment method. They are not accuracy scores.

## Comparing Phase 7 and Phase 8

The separate comparison video uses six ten-second passages rendered at 60 fps in Neural HQ. Phase 7 is on the left and Phase 8 on the right. Both use the same original mix and framing. Head and hair motion are off so the mouth is easy to compare.

| Video start | Song | Source start |
|---|---|---|
| 0:00 | Honest Ending | 0:13.6 |
| 0:10 | Honest Ending | 0:51.9 |
| 0:20 | Click Bait (Remix) | 1:15.8 |
| 0:30 | My Heart, My Own | 1:10.0 |
| 0:40 | Not On Our Time | 0:39.7 |
| 0:50 | Where To, What’s Next | 1:05.5 |

- **Held vowels.** Across 21 vowels lasting at least 420 ms, the median variability of jaw acceleration fell from 0.00266 to 0.00051 normalized jaw units per frame squared. For each vowel we excluded the first 95 ms and last 165 ms, then measured the standard deviation of the second differences in the jaw control.
- **Lip closures.** The lip seal control exceeded 0.95 in 22 of 28 M, B and P intervals for Phase 7 and 28 of 28 for Phase 8. Each interval starts 8 ms before the phoneme and runs through its end.
- **Interpretation.** Both checks use the new Phase 8 phoneme timings as reference. They measure control stability and closure coverage. Independent human timing labels and viewer ratings would be needed to judge accuracy and perceived realism.
- **Speech regression.** All facial control values matched Phase 7 exactly across 596 sampled English and Mandarin speech frames in preview and Neural HQ. Speech analysis and segmentation also matched on the test fixtures.

## How the measurements were made

- **Audio integrity.** Compare each original MP3 with the browser playback source by SHA-256. All five match. Each project also contains a separate 24 kHz mono track. All its 16-bit samples match the corresponding downmixed and rounded source samples.
- **Alignment.** Measure the peak absolute normalized cross-correlation between the corrected stem and the main mix at 48 kHz in nonoverlapping three-second windows. Search within 25 ms of the corrected position. Skip quiet windows with stem RMS below about 0.01 and weak matches at or below 0.15 correlation. In the 308 retained windows the median, 95th percentile and maximum absolute residual were all zero samples. This measures audio timing where a match is identifiable. It cannot rate an individual mouth shape or establish the precision of each lyric.
- **Projects.** All five pass the VoxtraML 1.0 schema. All 54 singing curves in each file stay within 0–1 at 10 ms intervals and cover the full song. All five performances were regenerated from the original mixes, matched vocal stems and supplied lyrics.
- **Lyrics.** The supplied text was aligned to vocal stems. The 186 lines include 147 with word highlighting and 39 with whole-line highlighting. Timing remains approximate, particularly for stretched vowels and layered vocals. Lyrics are stored in a UTF-8 JSON payload encoded as base64 in a VoxAvatarLyrics XML comment. Other editors may strip comments when saving.
- **Browser check.** In offline Chromium, all five projects loaded from START.html, started, paused, sought to three lyric locations, hid and restored lyrics, and reached the end after a seek. The player made zero external requests.
- **Scope.** These are digital integrity and browser playback checks. They do not measure subjective vocal quality or score the naturalness of the animation.

Run `node tools/test_playlist.js` from the extracted directory to verify the packaged songs and cues. The original upload hashes below are for the stereo player sources.

```
Honest Ending  13e54cac4c322817eb406e08d6dc0a76999302e698aea9925d7c33a760d9e8f1
Click Bait (Remix)  056eb4db1776965aa6c1e4d845c6a57dace58b1579b0e8703cfc98ca63c2766c
My Heart, My Own  7692f54ae46689e3e7c7f2453a75dd894b70e131f4ac0d6a28af9d91fb371ad8
Not On Our Time  0ee55b8b154783a4078a7ffa79c3fe9055631e7c91680c5b3409e284c59e2784
Where To, What’s Next  687572cf41c8e0aa5c7560005ad5f69060521397511f7d82424a634cd272d1f9
```
