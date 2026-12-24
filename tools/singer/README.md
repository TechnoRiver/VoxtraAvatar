# Singing motion models

## Phase 7

### Motion and contours

The motion model uses two frozen Wav2Vec 2.0 hidden layers already bundled with Voxtra Avatar. It combines their bounded features in a 63 to 37 ratio. Three temporal windows centred at −80, +20 and +120 ms feed regularized regression with 26 outputs. Per-recording centering removes the static mouth shape of each singer. The worker retains the projected features at 50 Hz. Slope-limited cubic interpolation generates the 100 Hz curves used for playback. Existing speech contacts and vocal envelopes limit how far the model can move the portrait.

The table gives the suffixes after `song:face`. Values use the range 0–1 with 0.5 as the neutral point. Sides refer to the image before any mirroring.

| Curves | Supervision |
| --- | --- |
| Jaw, Slide, Pivot | Chin drop, lateral displacement and jaw angle proxies |
| Gap, Span, Lift, Drop | Inner gap, corner span and vertical movement of each lip |
| UpperRoll, LowerRoll, UpperOut, LowerOut | Visible lip thickness and depth estimates |
| ReachL, ReachR, RiseL, RiseR | Separate corner displacement and elevation |
| CheekL, CheekR | Vertical movement near each cheek |
| TeethTop, TeethBase | Bright low-chroma regions inside each half of the mouth |
| Round, Contact | Height-to-width ratio and near-closure estimate |
| Prepare, Release, Sustain | Upcoming gap changes and stability over time |
| Intake, Settle | Pre-opening and phrase relaxation proxies from nearby frames |

The controls are separate outputs and some share measurements. The jaw and cheeks are inferred from a surface mesh. Upper and lower tooth visibility are appearance estimates, and the inhale cue is a movement proxy. They are not clinical or physiological measurements. Small lateral jaw, cheek and dental effects are deliberately bounded.

The contour decoder uses two tanh layers with 40 and 24 units. For each pose it predicts 18 coordinates across nine matched lip sections. It learns from measured controls and from out-of-fold audio predictions. The renderer blends the predicted opening profile with the fitted analytic curve, tapers it toward the corners and pins the oral texture to both lip edges. Neural HQ evaluates it once per frame. Ultra runs it at three times. Phase 6 tracks and other projects without the full curve set retain the prior renderer.

### Evaluation

MediaPipe Face Mesh tracked 16,188 frames across the first eight videos in the table below. Geometric, discontinuity and audio checks retained 16,039 training frames. The contour fit used the 6,618 frames with a sufficiently visible aperture. The ninth video, trainingLTX.mp4, was reserved for evaluation. The three full-song projects were excluded from training.

| Development measure | Result |
| --- | ---: |
| Pooled correlation of measured and predicted normalized gap, leave one video out | 0.455 |
| Pooled correlation for jaw drop | 0.508 |
| Pooled correlation for near closure | 0.580 |
| Pooled correlations for upper and lower dental proxies | 0.108 and 0.187 |
| Gap correlation on the separate ninth video | 0.271 |

Held-out opening performance varies by clip. Correlation reached 0.720 on clip 6, fell to 0.096 on clip 3 and was negative on clip 5 (−0.200). The regularization setting was selected during development. These are diagnostic measurements of the new channels, not a claim that every animation improved.

On the English clip 6, the contour check held that video out of both fits. With predicted audio inputs, mean absolute edge error was 0.0771 central gaps versus 0.0870 for the average training contour. With measured controls it was 0.0470. This comparison evaluates one component against a fixed shape. It does not compare the full renderer with Phase 6. The production models were subsequently fitted using all eight videos.

### Reproducing the training run

Use a clean Python 3.12 environment with MediaPipe 0.10.21, NumPy 1.26.4, OpenCV 4.11, SciPy and scikit-learn. You also need FFmpeg and Node 22 or newer. These dependencies are for training only. Keep the original videos and local caches outside the distribution.

Set the nine input paths in the order listed in the Phase 5 table, followed by trainingLTX.mp4. Run from the project root in a POSIX shell.

```sh
set -- clip1.mp4 clip2.mp4 clip3.mp4 clip4.mp4 clip5.mp4 clip6.mp4 clip7.mp4 clip8.mp4 trainingLTX.mp4
mkdir -p ../face-cache
i=0
for video in "$@"
do
  i=$((i+1))
  python3 tools/singer/track_phase7.py "$video" "../face-cache/$i.npz"
done
node tools/singer/extract_phase6.cjs ../motion-cache "$@"
OPENBLAS_NUM_THREADS=1 python3 tools/singer/train_phase7.py ../face-cache ../motion-cache
node tools/test_phase7.js
```

The last test needs @napi-rs/canvas. Append `--install` to the Python training command to update the bundled weights. The tracking script processes the supplied footage locally. Raw frames, landmark sequences, feature caches and source music are excluded from the Voxtra Avatar ZIP.

## Phase 6

Voxtra Avatar uses the existing quantized Wav2Vec 2.0 speech network with two additional outputs, encoder blocks 6 and 10 (zero-based indices 5 and 9). The speech weights stay frozen. The original recognition output is preserved. The new motion head is trained locally from ratings of the supplied videos. It does not require a separate video diffusion model.

After a tanh transform, three temporal filters sample the hidden states around −60, +20 and +100 ms with a five-frame triangular window at 50 Hz. Each filter has 1,536 input channels. Ridge regression learns 18,432 weights for four outputs. The worker applies each projection before averaging and centering to keep memory use low. Inactive blocks are excluded from centering. Voxtra Avatar interpolates the result at 10 ms intervals and applies it within the existing vowel and contact envelopes. The older motion layers remain available for existing projects and acoustic analysis.

### Development checks

We used the eight clips and synchronization corrections listed below. We fitted aperture and near-contact to 2,209 samples. The first four clips supplied 1,419 paired opening and width ratings. A width of −1 in the CSV marks a missing rating. Near-contact and narrowing are proxies derived from small aperture and width scores. They do not label individual phonemes, tongue positions or teeth. The three English song projects did not contribute training labels.

| Measure | Phase 5 | Phase 6 |
| --- | ---: | ---: |
| Pooled opening MAE, one clip left out at a time | 0.174 | 0.165 |
| Width MAE, four clips | — | 0.143 |

Six of eight opening scores improved. Clips 1 and 5 worsened. The opening correlation was 0.516 and width correlation 0.238. Consequently the renderer limits the width correction. We selected regularization using these folds, so these are development estimates. A separate ninth clip, trainingLTX.mp4, had 56 ratings and was kept out of fitting. Opening MAE there was 0.184 against 0.175 for a constant 0.4. These numbers evaluate the predictors and cannot establish perceived realism, final rendered accuracy or language-specific quality.

### Reproduce Phase 6

Use Node 22 or newer, FFmpeg, Python, NumPy and SciPy. From the project root, pass the eight videos in table order followed by trainingLTX.mp4. Supply actual paths in place of the placeholders.

```sh
node tools/singer/extract_phase6.cjs ../motion-cache clip1.mp4 clip2.mp4 clip3.mp4 clip4.mp4 clip5.mp4 clip6.mp4 clip7.mp4 clip8.mp4 trainingLTX.mp4
OPENBLAS_NUM_THREADS=1 python3 tools/singer/train_phase6.py ../motion-cache
node tools/test_phase6.js
```

Add `--install` to the Python command to replace the shipped head. The cache is local and contains audio-derived features. Keep it outside the app. The cache and recordings are excluded from the distribution.

## Phase 5 temporal model

The released network predicts relative mouth opening from 77 features. The seven analysis times span 120 ms on either side of the current frame. Each sample averages seven 10 ms frames of vocal energy, pitch relative to the recording, voicing, four spectral ranges, zero crossings, spectral centroid and flatness. A 12-unit tanh layer feeds one linear output. Voxtra Avatar filters and centres this prediction around the voiced median and blends it with the note model. Animation uses the aligned vocal stem whenever available. Vowel and voicing envelopes limit the effect. Lip closures retain priority.

Training used manual visual ratings of opening from zero (closed) to nine (widest observed). These are approximate ordinal scores. Clips were sampled at 200 ms intervals, or 100 ms for clip 4, with selected regions omitted for obstructions, transitions and long pauses. The supplied videos include mixed soundtracks. The three English evaluation songs were kept separate. No distinction is assumed between live footage and animated performances.

| Input order | Clip | Observations | Audio offset | Opening MAE | Constant MAE |
| --- | --- | ---: | ---: | ---: | ---: |
| 1 | 《没有一句是真心》 | 272 | 0 ms | 0.155 | 0.187 |
| 2 | 《没有就是没有了》 | 486 | 0 ms | 0.139 | 0.193 |
| 3 | 大器晚成(闽） | 236 | +60 ms | 0.218 | 0.212 |
| 4 | 《离别前的不甘心》 v2 | 425 | +100 ms | 0.162 | 0.183 |
| 5 | LTX-2_00001_p82-audio_oqrns_1774171753_pp4.mp4 | 30 | 0 ms | 0.267 | 0.288 |
| 6 | englishsing.mp4 | 263 | +80 ms | 0.223 | 0.244 |
| 7 | training.mp4 | 275 | 0 ms | 0.182 | 0.176 |
| 8 | training4.mp4 | 222 | 0 ms | 0.169 | 0.182 |

The 2,209 observations were divided by video. Each fold trains on seven videos and predicts one, with no fitting on its frames. Positive offsets match a frame to slightly later audio for training only. Offsets were estimated during development using these videos. The model learns each training clip's change around its mean opening, with a shared bias of 0.4. Mean absolute error (MAE) compares predicted openings with observed scores divided by nine. Each constant baseline is the mean of the other videos’ scores. Clips 3 and 7 were less predictable than their constant baselines.

On this same eight-video pool, the original four-clip method scored 0.178 MAE and the expanded method scored 0.174. The first method excluded the evaluated clip whenever it belonged to the initial set. These development checks measure the opening predictor alone. They do not measure viewer preference or accuracy of the final animation. The model is small and the estimates have limited precision. A ninth clip, trainingLTX.mp4, gave negatively correlated opening estimates even with nearby temporal shifts. Its 56 samples were excluded from fitting. The final weights use all eight accepted sources. The temporal network drives jaw opening. The note model and phonetic shapes control width.

To reproduce the training run, install Python with NumPy, SciPy and scikit-learn, Node and FFmpeg. Run from the project root with the eight original videos in table order. The source recordings are excluded from the app package. The label file includes timestamps and scores only.

    python3 tools/singer/train_observed.py clip1.mp4 clip2.mp4 clip3.mp4 clip4.mp4 clip5.mp4 clip6.mp4 clip7.mp4 clip8.mp4

Use --unaligned for the comparison without timing adjustments. Use --install to replace webapps/assets/singer-clip.js after training. Keep the original for rollback. Small variations are possible with different numerical libraries.

For a different dataset, an experimental alternative trainer accepts a local MediaPipe face_landmarker.task and synchronized takes of a single frontal singer with a clear vocal. This optional path requires the Python mediapipe package. It measures inner lip opening and mouth width relative to eye spacing. It uses the last take for validation, or a contiguous section for one video. It writes weights only when both channels beat a constant baseline. Landmark detection is unverified in this build. See [Google’s Python guide](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker/python).

    python3 tools/singer/train_video.py --model face_landmarker.task take1.mp4 take2.mp4

## Sustained note model

A separate five-unit tanh network estimates changes in lip aperture and spread from relative log pitch and level. The 46 approximate note observations in notes.csv were read from grouped points in Figures 4, 5, 6 and 11 in Garnier et al., JASA 127 (2010), [study and methods](https://newt.phys.unsw.edu.au/jw/reprints/highsoprano.pdf). These are approximate readings of soprano measurements. They do not represent the complete pitch, vowel or style range of the English songs. Voxtra Avatar uses relative ranges and caps the effect. The note response contributes 40% of the opening adjustment and the learned width adjustment, in addition to the phonetic mouth shapes.

    python3 tools/singer/train.py

This command regenerates webapps/assets/singer-model.js. Both networks use the same timestamps as the original animation. Existing files without the learned curves retain their original motion.
