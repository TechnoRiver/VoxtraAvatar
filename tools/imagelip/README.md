# ImageLip neural models

The distribution already includes the trained weights in `webapps/assets/imagelip-weights.js`. The standalone browser uses `webapps/assets/imagelip-neural.js` for local CPU inference. The neural voice engine is separate. The renderer does not send the portrait or audio to a server.

## Training

From the extracted project root, use a Python environment with NumPy and scikit-learn installed. The following command replaces the bundled weights. Keep a copy if you need the original version.

    python3 tools/imagelip/train.py

The script fixes random seeds. Numeric results can vary with library and BLAS versions. Run `node tools/test_portrait.js` with Node 20+ and @napi-rs/canvas to check the browser-side decoder and pixel output after retraining.

| Model | Training targets | Hidden units | Output |
|---|---|---|---|
| motion | Central values from synthetic speech gestures with timing and amplitude noise | 18, 12 | One control |
| skin | Procedural fields for expression, shading and lower-face movement | 40, 32 | 14 coefficients projected onto a 57 × 43 × 3 grid |
| oral | Aligned generated textures mixed for each articulation, with shading | 64, 48 | 16 coefficients projected onto a 193 × 65 × 3 RGB texture |

The bundled reference.rgb contains 12 normalized mouth interiors from the two existing generated ImageLip articulation sheets. It is an uncompressed uint8 array in C order with dimensions (2, 6, 65, 193, 3). The axes are strength, pose, row, column and RGB. Pose order is grin, short opening, medium opening, wide opening, tongue and sh. These references are specific to the included portrait.

The trainer fits the output bases on the training split only and exports row-major little-endian float32 layers as base64. Each model uses tanh hidden layers with a linear output. The last two models include a linear PCA reconstruction layer. Browser prediction buffers are reused and should be consumed before the next prediction for that model.

The final 10% of each synthetic dataset is held out. Printed RMSE compares model output with the synthetic targets and the mean training target. This measures how well the models approximate the generator. It cannot establish perceptual realism, accuracy on a new face or alignment with real speech. The training data includes no real speaker motion footage.
