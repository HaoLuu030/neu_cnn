# Steel Inspect AI

Steel Inspect AI simulates a steel surface inspection station on a factory production line. Each plate on the 3D conveyor carries a test image from the NEU steel defect dataset. When the plate reaches the scanner, the dashboard sends its sample ID to a FastAPI backend. A trained YOLO11n detector analyzes the image and returns a bounding box, class, and confidence score for each detected defect.

The detector recognizes six defect types: crazing, inclusion, patches, pitted surface, rolled-in scale, and scratches. A single plate can have multiple detections. The simulation uses recorded images so the same plate can be inspected again without a camera or physical conveyor.

## Run locally

Use Python 3.10 or newer. From the project root, install the backend dependencies:

```bash
python -m pip install -r backend/requirements.txt
```

For real inference, place the trained checkpoint at the path below, or set the checkpoint path in [inspection_config.json](inspection_config.json) to your local copy. Git excludes model weights, so a fresh clone requires this step.

```text
runs/yolo11n_no_mosaic_no_hsv_50ep/weights/best.pt
```

Start the dashboard and inspection API together:

```bash
python run.py
```

Open the [local dashboard](http://127.0.0.1:8000/) and keep the terminal running during the demo. Press Ctrl+C to stop the server. The API can also be explored through its [interactive documentation](http://127.0.0.1:8000/docs).

## Inspect a batch

1. **Load plates.** The dashboard draws five images from the 180-image test pool in `dataset/yolo/images/test/`. Each image has a stable plate ID that stays the same across batches.
2. **Run the conveyor.** Click or drag plates into the queue and press **Start**. Alternatively, click **Live simulation** to inspect all remaining plates automatically. If the batch is finished, Live simulation loads one random batch and stops after inspecting it.
3. **Review a scan.** The latest inspection shows the top detected class, confidence, and inference latency. Click the image to enlarge it and see each labeled box. An empty result means the model found no defect above its confidence threshold.
4. **Compare inspections.** Click a history entry to reopen that plate’s annotated image. **Random samples** loads five more plates and preserves the session history. **Reset** clears history and makes the current batch ready to inspect again.

## How detection works

The backend loads the selected checkpoint once. At the scanner, the dashboard calls `POST /api/predict` with the plate’s sample ID. The backend runs inference at an input size of 320 pixels and a confidence threshold of 0.25. It returns the original image dimensions and box coordinates in original-image pixels so the dashboard can align the annotations at either display size.

The [training notebook](notebooks/Train_detector.ipynb) contains the detector experiments. The deployed configuration uses the 50-epoch YOLO11n checkpoint trained with mosaic and HSV augmentation disabled. The [inference adapter](backend/inference.py) runs the detector, and the [API](backend/main.py) connects it to the conveyor dashboard.
