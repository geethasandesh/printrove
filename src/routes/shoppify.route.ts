import { Router } from "express";
import { ShopifyAuthController } from "../controllers/shopify.controller";

const router = Router();

/**
 * @swagger
 * tags:
 *   name: Shopify
 *   description: API endpoints for Shopify integration and authentication
 */

/**
 * @swagger
 * /auth/shopify/install:
 *   get:
 *     summary: Install Shopify app
 *     tags: [Shopify]
 *     description: Initiates the OAuth flow for installing the app on a Shopify store
 *     parameters:
 *       - in: query
 *         name: shop
 *         schema:
 *           type: string
 *         required: true
 *         description: Shopify store domain (e.g., mystore.myshopify.com)
 *     responses:
 *       302:
 *         description: Redirects to Shopify OAuth authorization page
 *       400:
 *         description: Bad request - missing shop parameter
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: "Missing shop parameter"
 */
router.get("/install", ShopifyAuthController.installApp);

/**
 * @swagger
 * /auth/shopify/auth/callback:
 *   get:
 *     summary: Shopify OAuth callback
 *     tags: [Shopify]
 *     description: Callback endpoint for Shopify OAuth flow to exchange authorization code for access token
 *     parameters:
 *       - in: query
 *         name: shop
 *         schema:
 *           type: string
 *         required: true
 *         description: Shopify store domain
 *       - in: query
 *         name: code
 *         schema:
 *           type: string
 *         required: true
 *         description: Authorization code from Shopify
 *       - in: query
 *         name: hmac
 *         schema:
 *           type: string
 *         required: true
 *         description: HMAC signature from Shopify for verification
 *       - in: query
 *         name: state
 *         schema:
 *           type: string
 *         required: false
 *         description: State parameter for CSRF protection
 *     responses:
 *       200:
 *         description: App successfully installed
 *         content:
 *           text/plain:
 *             schema:
 *               type: string
 *               example: "App successfully installed! You can close this window."
 *       400:
 *         description: Bad request - missing required query parameters or HMAC validation failed
 *         content:
 *           text/plain:
 *             schema:
 *               type: string
 *               example: "Missing required query parameters"
 *       500:
 *         description: Server error
 *         content:
 *           text/plain:
 *             schema:
 *               type: string
 *               example: "Something went wrong"
 */
router.get("/callback", ShopifyAuthController.authCallback);

export default router;
