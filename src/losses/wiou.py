import torch
import torch.nn as nn
from ultralytics.utils.metrics import bbox_iou


class WIoULoss(nn.Module):
    def __init__(self, alpha=1.9, delta=3.0, momentum=0.01):
        super().__init__()

        self.alpha = alpha
        self.delta = delta
        self.momentum = momentum

        self.register_buffer("iou_mean", torch.tensor(1.0))
    
    def forward(self, pred_boxes, target_boxes):
        # 1. Ordinary IoU loss
        iou = bbox_iou(pred_boxes, target_boxes, xywh=False)
        iou_loss = 1.0 - iou

        # Update the running average during training
        if self.training and iou_loss.numel() > 0:
            with torch.no_grad():
                self.iou_mean.mul_(1 - self.momentum)
                self.iou_mean.add_(
                    self.momentum * iou_loss.mean()
                )

        # 2. Calculate center coordinates
        pred_center = (pred_boxes[:, :2] + pred_boxes[:, 2:]) / 2
        target_center = (target_boxes[:, :2] + target_boxes[:, 2:]) / 2

        # 3. Squared distance between centers
        center_dist = ((pred_center - target_center) ** 2).sum(
            dim=-1, keepdim=True
        )

        # 4. Smallest enclosing rectangle
        top_left = torch.minimum(
            pred_boxes[:, :2], target_boxes[:, :2]
        )
        bottom_right = torch.maximum(
            pred_boxes[:, 2:], target_boxes[:, 2:]
        )

        enclosing_wh = bottom_right - top_left

        enclosing_diag = (enclosing_wh ** 2).sum(
            dim=-1, keepdim=True
        )

        # 5. Distance penalty
        R = torch.exp(
            center_dist / (enclosing_diag.detach() + 1e-7)
        )

        # 6. Calculate the outlier degree
        beta = iou_loss.detach() / (self.iou_mean + 1e-7)

        # 7. Calculate the dynamic focusing factor
        r = beta / (
            self.delta * self.alpha ** (beta - self.delta)
        )

        # 8. WIoU v3 loss
        return r * R * iou_loss