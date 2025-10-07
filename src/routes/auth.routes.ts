import express, { Request, Response } from "express";
import jwt from "jsonwebtoken";
import Merchant, { IMerchant } from "../models/merchantPanel.model";
import { authCallback } from "../controllers/auth.controller";
import { encrypt, decrypt } from "../utils/cryptoUtil";
import mongoose from "mongoose";

const router = express.Router();

interface IUserSubdoc {
  _id?: any; // could be mongoose.Types.ObjectId
  email_id: string;
  password: string;
  name: string;
  phone_number: string;
  created_date: Date;
}

// Utility to generate JWT access and refresh tokens
const generateTokens = (merchantId: string, user: IUserSubdoc) => {
  if (!process.env.JWT_SECRET || !process.env.JWT_REFRESH_SECRET) {
    throw new Error("JWT secret keys are not defined in environment");
  }

  const accessToken = jwt.sign(
    { merchantId, userId: user._id.toString(), email: user.email_id },
    process.env.JWT_SECRET,
    { expiresIn: "15m" }
  );

  const refreshToken = jwt.sign(
    { merchantId, userId: user._id.toString() },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: "7d" }
  );

  return { accessToken, refreshToken };
};

/**
 * @swagger
 * /auth/callback:
 *   get:
 *     summary: OAuth callback for authentication providers like Zoho
 *     tags:
 *       - Auth
 *     parameters:
 *       - in: query
 *         name: code
 *         required: true
 *         schema:
 *           type: string
 *         description: The authorization code returned by the provider
 *       - in: query
 *         name: provider
 *         required: true
 *         schema:
 *           type: string
 *           enum: [zoho, shopify, woocommerce]
 *         description: The provider from which the auth was initiated
 *       - in: query
 *         name: brandId
 *         required: true
 *         schema:
 *           type: string
 *         description: The brand/tenant ID for multi-tenant token storage
 *     responses:
 *       200:
 *         description: Access and refresh tokens successfully stored
 *       400:
 *         description: Missing required query parameters or unsupported provider
 *       500:
 *         description: Server error while exchanging token
 */

router.get("/callback", authCallback);

/**
 * @swagger
 * /auth/signup:
 *   post:
 *     summary: Register a new merchant
 *     tags: [Auth]
 */
router.post("/signup", async (req: Request, res: Response): Promise<void> => {
  try {
    const { full_name, last_name, phone_number, email, password } = req.body;

    if (!full_name || !last_name || !phone_number || !email || !password) {
      res.status(400).json({
        success: false,
        message:
          "All fields (full_name, last_name, phone_number, email, password) are required",
      });
      return;
    }

    // Sanitize email
    const sanitizedEmail = String(email).trim().toLowerCase();

    const existingMerchant = await Merchant.findOne({ "profile.email": sanitizedEmail });
    if (existingMerchant) {
      res.status(409).json({
        success: false,
        message: "Merchant with this email already exists",
      });
      return;
    }

    const encryptedPassword = encrypt(password);

    const newMerchant = new Merchant({
      profile: {
        full_name,
        last_name,
        phone_number,
        email: sanitizedEmail,
        password: encryptedPassword,
        store_name: "", // default empty; can update later
      },
      business_and_banking_info: {
        company_name: "",
        store_name: "",
        country: "",
        state: "",
        city: "",
        pincode: "",
        address_line1: "",
        address_line2: "",
        gstin: "",
        bank_holder_name: "",
        account_number: "",
        ifsc_code: "",
      },
      user_list: [],
      courier: {
        courier_priority: "Auto",
        shipping_methods: [],
      },
      notification: {
        order_created_email: false,
        credit_transactions_email: false,
        order_returned_email: false,
        credits_below_threshold: 0,
        order_tracking: "Email",
      },
      balance_amount: 0,
    });

    await newMerchant.save();

    res.status(201).json({
      success: true,
      message: "Merchant registered successfully",
      data: {
        id: newMerchant._id,
        email: newMerchant.profile.email,
        full_name: newMerchant.profile.full_name,
      },
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: "Merchant registration failed",
      error: (err as Error).message,
    });
  }
});

/**
 * @swagger
 * /auth/login:
 *   post:
 *     summary: Login as merchant
 *     tags: [Auth]
 */
router.post("/login", async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      res.status(400).json({
        success: false,
        message: "Both email and password are required",
      });
      return;
    }

    // Sanitize email
    const sanitizedEmail = String(email).trim().toLowerCase();

    const merchant = (await Merchant.findOne({
      "profile.email": sanitizedEmail,
    })) as IMerchant & { _id: import("mongoose").Types.ObjectId };

    if (!merchant) {
      res.status(404).json({
        success: false,
        message: "Merchant not found",
      });
      return;
    }

    const decryptedPassword = decrypt(merchant.profile.password);

    if (password !== decryptedPassword) {
      res.status(401).json({
        success: false,
        message: "Invalid credentials",
      });
      return;
    }

    // Create tokens based on merchant login
    if (!process.env.JWT_SECRET || !process.env.JWT_REFRESH_SECRET) {
      throw new Error("JWT secrets not set");
    }

    const accessToken = jwt.sign(
      { merchantId: merchant._id.toString(), email: merchant.profile.email },
      process.env.JWT_SECRET,
      { expiresIn: "15m" }
    );

    const refreshToken = jwt.sign(
      { merchantId: merchant._id.toString() },
      process.env.JWT_REFRESH_SECRET,
      { expiresIn: "7d" }
    );

    res
  .cookie("refreshToken", refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  })
  .status(200)
  .json({
    success: true,
    message: "Login successful",
    data: {
      merchantId: merchant._id,
      email: merchant.profile.email,
      full_name: merchant.profile.full_name,
      accessToken,
    },
  });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: "Login failed",
      error: (err as Error).message,
    });
  }
});

/**
 * @swagger
 * /auth/refresh:
 *   post:
 *     summary: Get new tokens using refresh token
 *     tags: [Auth]
 */
router.post("/refresh", async (req: Request, res: Response): Promise<void> => {
  const refreshToken = req.cookies.refreshToken;
  if (!refreshToken) {
    res.status(401).json({ success: false, message: "Refresh token missing in cookie" });
    return;
  }

  try {
    const payload = jwt.verify(
      refreshToken,
      process.env.JWT_REFRESH_SECRET as string
    ) as { merchantId: string };

    // Validate merchantId format
    if (!mongoose.Types.ObjectId.isValid(payload.merchantId)) {
      res.status(401).json({ success: false, message: "Invalid merchantId format" });
      return;
    }

    // Find merchant by ID
    const merchant = await Merchant.findById(payload.merchantId) as (IMerchant & { _id: mongoose.Types.ObjectId }) | null;

    if (!merchant) {
      res.status(401).json({ success: false, message: "Merchant not found" });
      return;
    }

    // Create a dummy user object for token generation (since no user_list)
    const dummyUser = {
      _id: merchant._id,
      email_id: merchant.profile.email,
      password: "", // no password needed here
      name: merchant.profile.full_name,
      phone_number: merchant.profile.phone_number || "",
      created_date: new Date(),
    };

    const tokens = generateTokens(
      merchant._id.toString(),
      dummyUser
    );

    res.json({ success: true, data: tokens });
  } catch (err) {
    res.status(401).json({ success: false, message: "Invalid refresh token" });
  }
});


export default router;