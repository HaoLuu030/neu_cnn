# YOLO11n P2 experiment

## What changed

The experiment adds a finer prediction grid for narrow steel defects such as scratches and inclusions. In configs/yolo11n-p2.yaml, layer 23 upsamples the existing P3 features by a factor of two. Layer 24 concatenates them with the stride-4 backbone features from layer 2. Layer 25 mixes those features with a C3k2 block. The six-class Detect module reads layers 25, 16, 19, and 22 in order.

| Output | Stride | Grid for a 320 × 320 image |
|---|---:|---:|
| P2 (added) | 4 | 80 × 80 |
| P3 | 8 | 40 × 40 |
| P4 | 16 | 20 × 20 |
| P5 | 32 | 10 × 10 |

The extra grid increases prediction locations from 2,100 to 8,500 per image. The original backbone and neck retain their layer indices so Ultralytics can load their matching pretrained weights. The new P2 fusion and four-scale detection module learn during training. This difference in detector initialization also matters when interpreting a 50-epoch comparison.

## Training

In notebooks/Train_detector.ipynb, select the Python (neu_cnn) kernel and run the final code cell under **Experiment 7 — P2 detection head**. It sets up the model and starts training directly on GPU 0.

Alternatively, from the project root, with the neu_cnn environment active and GPU 0 available, run:

```bash
python -m src.train_p2
```

The launcher loads notebooks/yolo11n.pt and uses the original dataset/yolo/data.yaml splits and standard Ultralytics detection loss. It matches the saved baseline at 50 epochs, 320 px, batch 128, nominal batch 64, and seed 42. The baseline run name abbreviates its augmentation settings. Mosaic and HSV **brightness** jitter are disabled, while hue and saturation retain their saved values of 0.015 and 0.7.

The first run writes metrics to runs/yolo11n_no_mosaic_no_jitter_p2_50ep/results.csv and checkpoints under its weights directory.

## Verification and interpretation

A CPU smoke check loaded 378 of 563 state-dictionary entries from the pretrained checkpoint, confirmed strides 4, 8, 16, and 32, and produced a six-class prediction tensor of shape (1, 10, 8500). A synthetic labeled example produced finite detection losses and nonzero finite gradients in the new P2 fusion block.

The smoke check verifies that the branch participates in inference and training. Validation performance requires fitting the model. For a like-for-like comparison, read all four validation metrics from the epoch with the highest mAP50–95 in each results.csv.

| Reference run | Epoch | Precision | Recall | mAP50 | mAP50–95 |
|---|---:|---:|---:|---:|---:|
| No mosaic or brightness jitter | 50 | 75.00% | 73.47% | 78.41% | 46.57% |
| Same settings with WIoUv3 | 50 | 77.16% | 68.85% | 77.83% | 46.68% |
| Same settings with P2 | Pending | — | — | — | — |

For the narrow-defect hypothesis, compare scratch and inclusion recall at matched precision. Measure latency on the same GPU with the same input and inference batch size.
