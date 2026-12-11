"""Image-level NEU texture classifier."""
import torch
from torch import nn

NAMES = {
    "crazing": "cr", "inclusion": "in", "patches": "pa",
    "pitted_surface": "ps", "rolled-in_scale": "rs", "scratches": "sc",
}


class TextureCNN(nn.Module):
    def __init__(self):
        super().__init__()
        self.blocks = nn.ModuleList()
        channels = 3
        for width in (16, 32, 48):
            self.blocks.append(nn.Sequential(
                nn.Conv2d(channels, width, 3, stride=2, padding=1, bias=False),
                nn.BatchNorm2d(width), nn.ReLU(),
                nn.Conv2d(width, width, 3, padding=1, bias=False),
                nn.BatchNorm2d(width), nn.ReLU(),
            ))
            channels = width
        self.head = nn.Sequential(nn.Dropout(.15), nn.Linear(192, len(NAMES)))

    def forward(self, x):
        features = []
        for block in self.blocks:
            x = block(x)
            features.extend((x.mean((2, 3)), x.std((2, 3), unbiased=False)))
        return self.head(torch.cat(features, dim=1))


def create_model():
    return TextureCNN()
