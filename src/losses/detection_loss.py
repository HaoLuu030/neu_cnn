from ultralytics.utils.loss import v8DetectionLoss
from .bbox_loss import WIoUBboxLoss


class WIoUDetectionLoss(v8DetectionLoss):

    def __init__(self, model):
        super().__init__(model)

        self.bbox_loss = WIoUBboxLoss(
            model.model[-1].reg_max
        ).to(self.device)