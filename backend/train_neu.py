"""Run python -m backend.train_neu from the project root after downloading dataset/neu.zip."""
import hashlib
import io
import json
import random
from pathlib import Path
from zipfile import ZipFile

import numpy as np
import torch
from PIL import Image
from .neu_model import NAMES, create_model

ROOT = Path(__file__).resolve().parents[1]
SIZE = 96
SEED = 229


def load_data():
    groups = {"train": [], "validation": []}
    seen = set()
    with ZipFile(ROOT / "dataset/neu.zip") as archive:
        for split, rows in groups.items():
            for label, (folder, code) in enumerate(NAMES.items()):
                prefix = f"NEU-DET/{split}/images/{folder}/"
                names = sorted(n for n in archive.namelist() if n.startswith(prefix) and n.lower().endswith(".jpg"))
                if not names:
                    raise ValueError(f"No images in {prefix}")
                for name in names:
                    raw = archive.read(name)
                    with Image.open(io.BytesIO(raw)) as image:
                        gray = image.convert("L")
                        digest = hashlib.sha256(gray.tobytes()).digest()
                        if digest in seen:
                            continue
                        seen.add(digest)
                        pixels = np.array(gray.resize((SIZE, SIZE), Image.Resampling.BILINEAR))
                    rows.append((pixels, label))
                    if split == "validation":
                        dest = ROOT / "dataset/neu-held-out" / code / Path(name).name
                        dest.parent.mkdir(parents=True, exist_ok=True)
                        dest.write_bytes(raw)
    return [(torch.from_numpy(np.stack([p for p, _ in rows])).unsqueeze(1),
             torch.tensor([label for _, label in rows])) for rows in groups.values()]


def inputs(images):
    return ((images.float()/255 - .45)/.24).expand(-1, 3, -1, -1).contiguous(memory_format=torch.channels_last)


@torch.inference_mode()
def scores(model, x):
    model.eval()
    return torch.cat([model(inputs(batch)) for batch in x.split(48)])


def main():
    torch.manual_seed(SEED)
    torch.set_num_threads(4)
    (x, y), (held_x, held_y) = load_data()
    rng = random.Random(SEED)
    fit, tune = [], []
    for label in range(len(NAMES)):
        indices = torch.where(y == label)[0].tolist()
        rng.shuffle(indices)
        tune.extend(indices[:24])
        fit.extend(indices[24:])
    model = create_model().to(memory_format=torch.channels_last)
    opt = torch.optim.AdamW(model.parameters(), lr=.002, weight_decay=.001)
    epochs = 20
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, epochs, eta_min=.00012)
    path = ROOT / "models/neu_texture.pth"
    path.parent.mkdir(exist_ok=True)
    best_loss = float("inf")
    print(f"fit={len(fit)} tune={len(tune)} held_out={len(held_y)}", flush=True)
    for epoch in range(epochs):
        model.train()
        for batch in torch.tensor(fit)[torch.randperm(len(fit))].split(48):
            data = inputs(x[batch])
            if rng.random() < .5:
                data = data.flip((-1,))
            if rng.random() < .5:
                data = data.transpose(-1, -2)
            data = data * rng.uniform(.88, 1.12) + rng.uniform(-.18, .18)
            opt.zero_grad()
            loss = torch.nn.functional.cross_entropy(model(data), y[batch])
            loss.backward()
            opt.step()
        sched.step()
        logits = scores(model, x[tune])
        loss = torch.nn.functional.cross_entropy(logits, y[tune]).item()
        if loss < best_loss:
            best_loss = loss
            torch.save(model.state_dict(), path.with_suffix(".tmp"))
            path.with_suffix(".tmp").replace(path)
        print(f"epoch {epoch+1:02} tune_acc={(logits.argmax(1)==y[tune]).float().mean():.3f} tune_loss={loss:.3f}", flush=True)
    model.load_state_dict(torch.load(path, weights_only=True))
    pred = scores(model, held_x).argmax(1)
    counts = torch.bincount(held_y*len(NAMES)+pred, minlength=len(NAMES)**2).reshape(len(NAMES), -1)
    report = dict(classes=list(NAMES.values()), fit=len(fit), tune=len(tune), held_out=len(pred),
                  correct=int((pred==held_y).sum()), confusion=counts.tolist(), seed=SEED)
    path.with_suffix(".json").write_text(json.dumps(report, indent=2))
    print(report, flush=True)


if __name__ == "__main__":
    main()
