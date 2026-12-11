"""Train YOLO11n with an extra stride-4 detection output on NEU-DET."""

from pathlib import Path

from ultralytics import YOLO


ROOT = Path(__file__).resolve().parents[1]


def build_model():
    model = YOLO(ROOT / "configs/yolo11n-p2.yaml")
    return model.load(ROOT / "notebooks/yolo11n.pt")


def main():
    model = build_model()
    model.train(
        data=str(ROOT / "dataset/yolo/data.yaml"),
        project=str(ROOT / "runs"),
        name="yolo11n_no_mosaic_no_jitter_p2_50ep",
        epochs=50,
        imgsz=320,
        batch=128,
        nbs=64,
        seed=42,
        device=0,
        mosaic=0.0,
        hsv_h=0.015,
        hsv_s=0.7,
        hsv_v=0.0,
    )


if __name__ == "__main__":
    main()
