import { Router } from "express";
import { AdminNotificationController } from "../controllers/adminNotification.controller";

const router = Router();
const notificationController = new AdminNotificationController();

/**
 * @swagger
 * /admin-notifications:
 *   get:
 *     summary: Get all notifications with pagination
 *     tags: [Admin Notifications]
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *         description: Items per page
 *       - in: query
 *         name: isRead
 *         schema:
 *           type: boolean
 *         description: Filter by read status
 *       - in: query
 *         name: type
 *         schema:
 *           type: string
 *         description: Filter by notification type
 *       - in: query
 *         name: severity
 *         schema:
 *           type: string
 *         description: Filter by severity
 *     responses:
 *       200:
 *         description: List of notifications
 */
router.get("/", notificationController.getNotifications);

/**
 * @swagger
 * /admin-notifications/unread-count:
 *   get:
 *     summary: Get count of unread notifications
 *     tags: [Admin Notifications]
 *     responses:
 *       200:
 *         description: Unread notification count
 */
router.get("/unread-count", notificationController.getUnreadCount);

/**
 * @swagger
 * /admin-notifications/mark-all-read:
 *   post:
 *     summary: Mark all notifications as read
 *     tags: [Admin Notifications]
 *     responses:
 *       200:
 *         description: All notifications marked as read
 */
router.post("/mark-all-read", notificationController.markAllAsRead);

/**
 * @swagger
 * /admin-notifications/{id}/read:
 *   patch:
 *     summary: Mark a notification as read
 *     tags: [Admin Notifications]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Notification ID
 *     responses:
 *       200:
 *         description: Notification marked as read
 *       404:
 *         description: Notification not found
 */
router.patch("/:id/read", notificationController.markAsRead);

/**
 * @swagger
 * /admin-notifications/{id}:
 *   delete:
 *     summary: Delete a notification
 *     tags: [Admin Notifications]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Notification ID
 *     responses:
 *       200:
 *         description: Notification deleted
 *       404:
 *         description: Notification not found
 */
router.delete("/:id", notificationController.deleteNotification);

export default router;

