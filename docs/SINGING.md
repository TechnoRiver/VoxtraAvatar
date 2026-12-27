# English and Mandarin singing animation

Open **START.html** after extracting the entire package. Click **Play** for the included Honest Ending performance. To create a new animation, choose a recording in **Animate from audio**.

For a **recorded** Mandarin voice, use **Mandarin** under Lip sync and paste the matching transcript. This estimates timing from the recording. It does not automatically transcribe Chinese.

## English or Mandarin music video

1. Open **Animate from audio** and load your finished song under **Audio file**. Start with a short passage that includes a breath or instrumental gap.
2. Choose **English · word timing** or **Mandarin** under **Lip sync**, then open **Transcript, lyrics and vocal stem**. If you have a separate lead vocal, load it under **Isolated vocal stem**. Include all the original silence at the start. Use a single singer if possible.
3. Wait for **Aligned** and check the displayed shift. The two files can be added in either order. If the timing cannot be verified, check that both recordings are from the same take and then set the start time manually. See [alignment](#stem-alignment) below.
4. Load a UTF-8 .txt or .lrc file, paste matching lyrics, or leave the field empty. For plain text use only the selected passage. Remove headings and section names. Spell out English numbers. For Chinese use characters or spaced Pinyin. For LRC use the full-song clock even when trimming.
5. Click **Animate & play**. Check the lips during consonants and the pauses. **Visual lead** adjusts the picture relative to the audio. Use **Record from Audio** to apply changes and record. **Record current performance** captures the last generated performance.

### Example timed lyrics

```text
[00:04.20]晚风吹过山谷
[00:08.50]我听见你的歌
[00:12.00]
[00:16.40]月光落在窗前
```

An empty timestamped line marks an instrumental passage. Each timestamp starts a new line. For more control, time individual words or syllables on separate lines. For a line cut by a selection boundary, Voxtra Avatar estimates which syllables are included. Starting at a line boundary is more reliable.

### Stem alignment

Voxtra Avatar compares the decoded waveforms on your computer. The stem controls movement only. The main song supplies the soundtrack. The app looks for a shared waveform across both complete files, checks the match at independent points and refines the offset in samples. A small, steady clock difference can be corrected when enough matching regions support it. Trimming the preview retains the original song clock.

- A positive **Stem start in song** means the stem begins later in the mix. If you cut 8.25 seconds off the intro of the isolated vocal, its start should be 8.25.
- A negative start means the stem contains extra leading audio or silence. Voxtra Avatar skips that extra time for animation.
- Silence, different takes, heavy effects, repeated passages and edits can prevent a unique match. An uncertain result requires review. Enter a known start time or choose **Use this offset** if you know the displayed time is correct. A manual value turns off clock correction. Choose **Align again** to restore automatic matching.
- Replacing the main song clears the previous pair. Load the associated stem again. Keep **Visual lead** at zero while checking file alignment. This separate artistic control changes the picture timing.

### Phase 8 singing performance

A vocal stem or timestamped lyrics enable singing motion automatically. Speech animation from ordinary audio follows the previous path. No voice is generated.

**8A. Align the lyrics.** In English mode the app searches the local recognizer's letter scores for a sequence consistent with the supplied lyrics. LRC timestamps limit the search to a line. Optional enhanced LRC word tags such as `[00:01.00]<00:01.10>Blue <00:02.04>sky` constrain word starts. Empty timestamped lines mark rests. A second search balances expected phoneme lengths with periodicity, noise, voicing, spectral changes and pauses. It can stretch a vowel over multiple notes. The speech encoder has not been retrained. Low-confidence sections, Mandarin, acoustic mode and very large untimed inputs use estimated durations based on vocal activity. For long songs, divide lyrics into timestamped lines. Unwritten backing vocals and ad-libs may be omitted.

**8B. Separate the controls.** A single vowel target combines pronunciation with changes in register, vocal intensity and bounded corrections from the earlier motion models. The older jaw adjustments are bypassed for Phase 8 curves. Lip contact for M, B and P takes priority. Existing projects without Phase 8 curves retain their earlier playback path.

**8C. Shape the vowel.** Aperture, rounding and spread vary separately for each vowel. The main part of a diphthong is held through most of a sustained note. A late transition follows a nearby change in the spectrum. Consonants can interrupt a vowel without starting the note again.

**8D. Analyze the vocal.** Relative pitch is measured in semitones and normalized to the recording. A centered filter estimates the slower note contour. Periodic pitch deviations are measured separately to limit jaw pulses from vibrato. Intensity uses band-weighted energy and a local phrase reference. High-frequency balance, spectral change, low-band resonance and aperiodic noise are estimates of vocal color and breath. These are acoustic proxies, not direct measurements of anatomy or vocal effort.

For the best result, supply an isolated lead, the exact sung words and timed lines. If you only supply a stem, the original automatic word estimator is still used, followed by the new vowel and intensity controls. Use **Review detected words** to correct the transcription.

### Learned singing motion

The retained Phase 7 models supply two learned stages. During analysis, 26 facial controls add detail to the Phase 6 performance. They modulate the jaw, lips, corners, cheeks and teeth. Preparatory gestures can start before an upcoming sound. The phrase controls adjust the timing and intensity of the existing performance within the measured vocal and rest envelopes. Voxtra Avatar uses estimates for tooth visibility and preparatory breathing. Vocal effects, rapid syllables and backing singers can affect the result.

For **neural lip refinement**, use **Neural HQ** or **Neural Ultra** in **Recording and rendering**. Both run a second neural network that estimates the upper and lower lip boundaries at nine positions. Voxtra Avatar uses those predictions to adjust the portrait's contours and tooth exposure for every rendered pose. The live preview, Draft and High modes skip that extra contour pass. The mouth stays closed at full consonant contacts. The model generates no new audio.

The neural analysis runs locally with **English · word timing** and **Mandarin**. It reads two intermediate layers of the bundled speech model to guide the jaw, width, lip rounding and corner lift. With Mandarin, Voxtra Avatar uses the intermediate features for movement and ignores the English transcript. English recognition can still make errors on sustained notes. Providing lyrics or a clean lead stem helps. The **Acoustic** option skips this extra processing and retains Phase 5 motion. If neural analysis fails, check the displayed mode to see which timing and motion path was used.

With a stem or timed lyrics, Voxtra Avatar applies the singer model automatically to voiced vowel passages. The model looks ahead and behind the current frame. Lip closures for consonants take priority. In singing mode **Gentle** leaves the hair still. Choose **Breeze** to restore wind, or **Off** for a consistent comparison. Blinks, phrase expression and head movement have separate controls.

The model was fitted to eight performance videos and can miss sounds, especially with backing vocals, vocal effects or fast syllables. For a difficult verse, isolate the lead voice and supply timed lyrics. See the [training notes and evaluation](../tools/singer/README.md).

### Saving and replaying

**Save VoxtraML with audio** embeds a mono copy of the main song and the motion. Reopen the project to replay it without reanalysis. Use **Record from audio** with the original stereo files to keep stereo sound. Keep the source files and lyrics if you plan to change alignment.

Voxtra Avatar uses the VoxtraML 1.0 singing role, sung syllables and standard custom curves at 10 ms intervals. The additional normalized curves are **song:opening**, **song:round**, **song:spread**, **song:voice**, **song:effort**, **song:pitch**, **song:phrase** and **song:breath**. New projects with enough voiced material also include **song:singerOpen** and **song:singerWide**, with 0.5 indicating no adjustment. Phase 6 adds **song:neuralOpen**, **song:neuralPress**, **song:neuralWide** and **song:neuralNarrow** where available. Each is normalized to 0–1 and inactive in silence. Near-contact and narrowing are estimated from opening and width ratings. Phoneme timing still controls full closures. Phase 7 stores 26 additional normalized curves beginning with **song:face**. Their neutral value is 0.5. The 18 lip boundary coordinates are reconstructed when exporting. Other players can ignore these channels. Older projects continue to use their existing timing. Reanalyse the original files to generate the new motion.

Phase 8 adds 14 normalized custom curves. They are `vowelJaw`, `vowelRound`, `vowelSpread`, `vowelGate`, `glide`, `relativeLevel`, `vibrato`, `vibratoRate`, `tilt`, `formant`, `pitchSlope`, `attack`, `release` and `air`, all with the `song:` prefix. The `formant` curve is a proxy based on the 250–1050 Hz spectral moment. Some analysis curves are diagnostic and do not directly drive visible motion.

Run `node tools/test_phase8.js` for singing checks. Pass a Phase 7 app directory as an optional argument to compare speech motion across versions.

Run `node tools/test_phase7.js` with @napi-rs/canvas installed, plus `node tools/test_phase6.js` and `node tools/test_song_performance.js` from the project root to check alignment, lyric anchors, articulation and serialization.

## Components

- The character and phrase readings were converted from [python-pinyin](https://github.com/mozillazg/python-pinyin) to a local JavaScript dictionary. The source license is in webapps/neural/licenses/pinyin-MIT.txt.
- The Mandarin token mapping follows [Misaki](https://github.com/hexgrad/misaki/blob/main/misaki/zh.py) and adapts the transcription tables from [pinyin-to-ipa](https://github.com/stefantaubert/pinyin-to-ipa). See webapps/neural/licenses/LICENSE-2.0.txt and pinyin-to-ipa-MIT.txt.
