import { Request, Response } from "express";
import { AdminNotificationService } from "../services/adminNotification.service";
import { asyncHandler } from "../middleware/async.handler";

export class AdminNotificationController {
  private notificationService: AdminNotificationService;

  constructor() {
    this.notificationService = new AdminNotificationService();
  }

  /**
   * Get all notifications with pagination
   */
  getNotifications = asyncHandler(async (req: Request, res: Response) => {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const isRead = req.query.isRead === "true" ? true : req.query.isRead === "false" ? false : undefined;
    const type = req.query.type as string;
    const severity = req.query.severity as string;

    const result = await this.notificationService.getNotifications(page, limit, {
      isRead,
      type,
      severity,
    });

    res.status(200).json({
      success: true,
      ...result,
      page,
      limit,
      pages: Math.ceil(result.total / limit),
    });
  });

  /**
   * Get unread notification count
   */
  getUnreadCount = asyncHandler(async (req: Request, res: Response) => {
    const count = await this.notificationService.getUnreadCount();

    res.status(200).json({
      success: true,
      count,
    });
  });

  /**
   * Mark notification as read
   */
  markAsRead = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;

    const notification = await this.notificationService.markAsRead(id);

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: "Notification not found",
      });
    }

    res.status(200).json({
      success: true,
      data: notification,
    });
  });

  /**
   * Mark all notifications as read
   */
  markAllAsRead = asyncHandler(async (req: Request, res: Response) => {
    const count = await this.notificationService.markAllAsRead();

    res.status(200).json({
      success: true,
      message: `Marked ${count} notifications as read`,
      count,
    });
  });

  /**
   * Delete a notification
   */
  deleteNotification = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;

    const deleted = await this.notificationService.deleteNotification(id);

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Notification not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Notification deleted",
    });
  });
}

