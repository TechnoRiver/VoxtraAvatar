# From recorded speech to video

For an English or Mandarin song with optional vocals and timed lyrics, see [Singing](SINGING.md).

## For an MP3 with music

1. Open START.html after extracting the whole package. In **Animate from audio**, choose the recording. Set start and duration in seconds.
2. Select **English · word timing** and click **Animate & play**. The analysis runs locally. Longer selections can take several minutes. Keep the tab open.
3. Inspect consonants with **Lip close-up**. Use **Review detected words** to copy the rough recognition result into the transcript box. Edit only the words in the selected passage. Spell numbers out. Preview again to apply corrections. Word times for the last selection are cached. Return to the normal view before recording.
4. Adjust **Visual lead** if needed. A positive value moves the lips earlier relative to sound. Try increments of 10–20 ms. Start at zero.
5. Choose **Record from Audio** or **Record current performance** after preview. To share the editable animation, choose **Save VoxtraML with audio**. Open the saved project by dropping it on the Player page.

English mode converts the analysis signal to 16 kHz mono. Wav2Vec2 processes overlapping windows and returns timed letters. Voxtra Avatar aligns a supplied transcript to these letters, looks up pronunciations and estimates phone boundaries from letter timing, duration priors and measured energy. Pauses between recognized words let the mouth settle even when music continues. The rig blends five points in time, anticipates rounded lips and keeps a separate closure rule for p, b and m. Energy and pitch are measured every 10 ms.

Recognition and phone timings are estimates. Lyrics, noise, unfamiliar names, overlapping speakers and changing accents can produce errors. The avatar follows one combined track. There is no speaker separation or assignment to multiple characters. When no English words are detected, the face rests. For a large transcript mismatch or an overly long alignment, the transcript uses estimated acoustic timing. **Fast acoustic** skips recognition and uses energy, pitch and spectral features. This can also animate other languages, with less accurate consonants. The dictionary and transcript controls are English.

## Speaker and background

Choose Original or Mirrored under **Image avatar**. The portrait works with any voice. The Studio background is a fixed warm grey (#DDDCD9). Only the presenter moves. For a uniform #00FF00 backdrop, select **Chroma green**. Fine strands and jewellery may show small edge artifacts. Video compression can also shift the colour slightly.

## Expression and movement

Expand **Expression and movement** under the portrait. Adjust the controls during preview. Pick the settings before recording. Each take uses one set of controls. Voxtra Avatar does not write the selected settings into VoxtraML files.

| Control | Effect |
|---|---|
| Emotion | Automatic, Neutral, Happy, Sad, Excited, Thoughtful, Romantic, Confident or Serious |
| Expressiveness | Scales added brow, gaze, cheek and lip expressions from 0 to 100%. Default 70% |
| Natural movement | Off, Subtle, Normal or Expressive. Controls small head turns, nods, tilt, shoulder rise and breathing |
| Hair movement | Off, Gentle or Breeze. Independent of head movement |

Automatic uses volume, pitch emphasis, timed gestures and a small set of English and Mandarin words when word timing is available. It can smile during a pause. It cannot reliably infer the meaning of a passage. For restrained delivery choose Serious or Neutral. For a more expressive performance try Happy at 90% with Normal movement. Use Neutral and switch both movement controls Off to minimize idle movement. Speech, gaze changes from the eye atlas and blinks are independent.

The player uses a lower resolution for movement in portrait preview. Recording with Neural HQ or Ultra adds neural detail to the mouth and cheeks. For exact timing, review a frame-by-frame export. The small head turns use estimated depth from the original viewpoint. Large profile rotations, hands and hair-brushing gestures are outside this rig. Loose hair and the fringe move in response to simulated wind.

This build includes one fitted portrait and its mirror. A different portrait would require a new silhouette, matched eye and lip landmarks, fitted speech and blink references, and recalibrated depth and motion masks. Replacing the image alone will misalign the features.

## Save the soundtrack

After any successful recording, click **Save MP3** next to the video link. The encoder works locally on the same PCM samples supplied to the video recorder, before lossy video soundtrack compression. It skips any extra lead-in or trailing silence added by Live capture. The video remains available. The MP3 uses 48 kHz with 128 kbps mono or 192 kbps stereo. Live uses the mono performance. Direct frame exports can preserve stereo from an imported file. MP3 encoding may add a short amount of padding. The last successful take stays available until a new recording succeeds or you close or reload the page.

## Render and record


Open **Recording and rendering**. Start with **Neural HQ**, **60 fps** and **1080p**. Record a short passage and review the WebM. The player uses a lighter continuous preview while you work. Text, uploaded audio and saved performances share the same export controls.

| Avatar rendering | What changes |
|---|---|
| Neural HQ | Local neural models smooth articulation and reconstruct the mouth interior, cheek and chin detail. On Phase 7 singing tracks, neural lip refinement also predicts both inner lip outlines. This is the default for frame export. |
| Neural Ultra | Averages three Neural HQ samples around each timestamp for a short motion blur. This takes longer and can soften fast lip contacts. |
| High | The earlier continuous lip renderer with supersampled contours and fitted oral textures. |
| Draft | Blends prepared poses. Live recording always uses this setting. |

The avatar setting controls how each frame is drawn. The encoder and frame size are independent. No additional model download is required. If only Live is available, open START.html in desktop Chrome or Edge with WebCodecs enabled.

To estimate the render time on your computer, export five seconds at the intended settings. Multiply the displayed seconds per video second by the length of the full piece. For example, a rate of 10 seconds per video second gives about five minutes for a 30-second clip. For shorter waits, try HQ at 30 fps. Very long clips can exhaust browser memory.

Frame export redraws the portrait at each media timestamp. Blinks, jaw movement and articulation follow the same clock.

| Setting | Use |
|---|---|
| 24 fps | Fewer render steps |
| 30 fps | Shorter exports for ordinary narration |
| 60 fps | Default for high-quality export |
| 120 fps | More samples for slow playback in an editor. Requires encoder support |
| 360p / 720p / 1080p | Short side of the output, landscape or portrait |
| Live | Browser MediaRecorder fallback. Uses real time and can skip frames |

Frame mode requires WebCodecs, VP8 or VP9, and Opus. It produces **WebM**. Choose Live if your browser cannot encode this combination. The app keeps the finished video in memory. Try a shorter passage or smaller frame size if a long job runs out of memory. Keep the tab active. A background tab may run slowly. The download link stays on the page if the automatic download is blocked.

Direct frame export from a stereo file retains the first two channels, processed at 48 kHz. The five built-in songs use their original stereo mixes for playback and frame export. The saved WAV and embedded VoxtraML track use 24 kHz mono. Reopened projects therefore export mono. The existing VoxtraML 1.0 custom WAV codec is unchanged. Long base64 payloads contain XML comment separators to keep individual text blocks within parser limits. Read the element’s full text content.

## Developer checks

The browser does not require these tools. To test the models and renderer use Node 22 or newer with @napi-rs/canvas. The MP3 check also requires FFmpeg and ffprobe.

```sh
node tools/test_phase7.js
node tools/test_phase6.js
node tools/test_portrait.js
node tools/test_expressions.js
node tools/test_singing.js
node tools/test_song_performance.js
node tools/test_studio_options.js
```

## Bundled components

- MP3 export uses [LAME](https://lame.sourceforge.net/) via [lamejs 1.2.1 by Alex Zhukov](https://github.com/zhuker/lamejs). The unmodified JavaScript source is in webapps/vendor/lame.all.js. The upstream notice and license texts are in the same folder under lame-*.txt.

- [Xenova Wav2Vec2 base 960h](https://huggingface.co/Xenova/wav2vec2-base-960h), a quantized ONNX conversion of [Facebook Wav2Vec2](https://huggingface.co/facebook/wav2vec2-base-960h). The graph is packaged as six local base64 scripts. See webapps/neural/licenses/LICENSE-2.0.txt.
- [webm-muxer 5.1.4](https://github.com/Vanilagy/webm-muxer) by Vanilagy. MIT license in webapps/vendor/webm-muxer-LICENSE.txt.
- [ONNX Runtime Web 1.22.0](https://github.com/microsoft/onnxruntime/tree/v1.22.0), MIT. The bundled module uses the in-memory WASM binary and a literal filename in place of resolving a relative path against a blob URL.
- [CMU Pronouncing Dictionary](https://github.com/cmusphinx/cmudict), from Python cmudict 1.1.3. Converted to IPA with first pronunciations and local overrides.
- See webapps/neural/licenses for licenses and notices.
