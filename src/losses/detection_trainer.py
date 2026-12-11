from ultralytics.models.yolo.detect import DetectionTrainer
from .detection_model import WIoUDetectionModel


class WIoUDetectionTrainer(DetectionTrainer):

    def get_model(self, cfg=None, weights=None, verbose=True):

        model = WIoUDetectionModel(
            cfg,
            nc=self.data["nc"],
            ch=self.data["channels"],
            verbose=verbose
        )

        if weights:
            model.load(weights)

        return model