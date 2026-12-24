# Voxtra Avatar playback checks

| Song | Length | Stem shift | Matched windows | Lyric lines | Word highlights on |
|---|---:|---:|---:|---:|---:|
| Honest Ending | 3:33.20 | −22.02 ms | 66 | 50 | 41 lines |
| Click Bait (Remix) | 4:26.80 | −22.02 ms | 73 | 50 | 40 lines |
| My Heart, My Own | 2:42.32 | −23.98 ms | 41 | 24 | 21 lines |
| Not On Our Time | 3:41.76 | −22.02 ms | 60 | 29 | 21 lines |
| Where To, What’s Next | 4:34.28 | −22.02 ms | 68 | 33 | 24 lines |

The last two songs use the new v6pro mixes and the matching Remix vocal stems. Negative offsets advance the isolated vocal during analysis. The original mix stays on its original clock.

## How the measurements were made

- **Audio integrity.** Compare each original MP3 with the browser playback source by SHA-256. All five match. Each project also contains a separate 24 kHz mono track. All its 16-bit samples match the corresponding downmixed and rounded source samples.
- **Alignment.** Measure the peak absolute normalized cross-correlation between the corrected stem and the main mix at 48 kHz in nonoverlapping three-second windows. Search within 25 ms of the corrected position. Skip quiet windows with stem RMS below about 0.01 and weak matches at or below 0.15 correlation. In the 308 retained windows the median, 95th percentile and maximum absolute residual were all zero samples. This measures audio timing where a match is identifiable. It cannot rate an individual mouth shape or establish the precision of each lyric.
- **Projects.** All five pass the VoxtraML 1.0 schema. All 40 singing curves in each file stay within 0–1 at 10 ms intervals and cover the full song. The original Honest Ending motion was retained.
- **Lyrics.** The supplied text was aligned to vocal stems. The 186 lines include 147 with word highlighting and 39 with whole-line highlighting. Timing remains approximate, particularly for stretched vowels and layered vocals. Lyrics are stored in a UTF-8 JSON payload encoded as base64 in a VoxAvatarLyrics XML comment. Other editors may strip comments when saving.
- **Browser check.** In offline Chromium, all five projects loaded from START.html, started, paused, sought to three lyric locations, hid and restored lyrics, and reached the end after a seek. The player made zero external requests. An exported Honest Ending project reopened with its lyrics and full duration.
- **Scope.** These are digital integrity and browser playback checks. They do not measure subjective vocal quality or score the naturalness of the animation.

Run `node tools/test_playlist.js` from the extracted directory to verify the packaged songs and cues. The original upload hashes below are for the stereo player sources.

```
Honest Ending  13e54cac4c322817eb406e08d6dc0a76999302e698aea9925d7c33a760d9e8f1
Click Bait (Remix)  056eb4db1776965aa6c1e4d845c6a57dace58b1579b0e8703cfc98ca63c2766c
My Heart, My Own  7692f54ae46689e3e7c7f2453a75dd894b70e131f4ac0d6a28af9d91fb371ad8
Not On Our Time  0ee55b8b154783a4078a7ffa79c3fe9055631e7c91680c5b3409e284c59e2784
Where To, What’s Next  687572cf41c8e0aa5c7560005ad5f69060521397511f7d82424a634cd272d1f9
```
