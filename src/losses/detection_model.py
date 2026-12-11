from ultralytics.nn.tasks import DetectionModel
from .detection_loss import WIoUDetectionLoss


class WIoUDetectionModel(DetectionModel):

    def init_criterion(self):
        return WIoUDetectionLoss(self)

    def loss(self, batch, preds=None):

        # Initialize the criterion if necessary
        if getattr(self, "criterion", None) is None:
            self.criterion = self.init_criterion()

        # Synchronize training and evaluation modes
        self.criterion.bbox_loss.train(self.training)

        # Execute the original loss pipeline
        return super().loss(batch, preds)