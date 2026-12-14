// src/services/auth.service.ts

import crypto from "crypto";
import { prisma } from "../lib/prisma";
import jwt from "jsonwebtoken";
import { redisClient, ensureRedisConnected } from "../lib/redis";
import { sendOtpEmail } from "../lib/mailer";

const OTP_TTL_SECONDS = 300; // 5 minutes
const MAX_VERIFY_ATTEMPTS = 5;
const MAX_RESEND_COUNT = 3;
const RESEND_COOLDOWN_SECONDS = 60;

const keys = {
  otp: (email: string) =>
    `wazashop:otp:email:${email.toLowerCase()}`,

  registration: (email: string) =>
    `wazashop:registration:${email.toLowerCase()}`,

  attempts: (email: string) =>
    `wazashop:otp:attempts:${email.toLowerCase()}`,

  resend: (email: string) =>
    `wazashop:otp:resend:${email.toLowerCase()}`,

  cooldown: (email: string) =>
    `wazashop:otp:cooldown:${email.toLowerCase()}`,
};

interface RegistrationData {
  email: string;
  phone: string;
  firstName?: string;
  lastName?: string;
}

export class AuthService {

  // ==========================================================
  // OTP HELPERS
  // ==========================================================

  private static generateOtp(): string {
    return crypto.randomInt(100000, 1000000).toString();
  }

  private static hashOtp(otp: string): string {
    return crypto
      .createHash("sha256")
      .update(otp)
      .digest("hex");
  }

  // ==========================================================
  // REGISTER
  // ==========================================================

  /**
   * Registers a merchant and sends an OTP to their email.
   *
   * The merchant is NOT created in MySQL yet.
   * Registration information is temporarily stored in Redis
   * until the OTP is successfully verified.
   */
  static async register(
    email: string,
    phone: string,
    extra?: {
      firstName?: string;
      lastName?: string;
    }
  ) {
    await ensureRedisConnected();

    email = email.trim().toLowerCase();
    phone = phone.trim();

    if (!email || !phone) {
      throw new Error("Email et numéro WhatsApp requis.");
    }

    // --------------------------------------------------------
    // Check whether email is already registered
    // --------------------------------------------------------

    const existingByEmail = await prisma.user.findUnique({
      where: { email },
    });

    if (existingByEmail) {
      throw new Error(
        "Un compte existe déjà avec cette adresse email."
      );
    }

    // --------------------------------------------------------
    // Check whether phone is already registered
    // --------------------------------------------------------

    const existingByPhone = await prisma.user.findUnique({
      where: { phone },
    });

    if (existingByPhone) {
      throw new Error(
        "Un compte existe déjà avec ce numéro WhatsApp."
      );
    }

    // --------------------------------------------------------
    // Check resend cooldown
    // --------------------------------------------------------

    const cooldown = await redisClient.get(
      keys.cooldown(email)
    );

    if (cooldown) {
      throw new Error(
        "Veuillez patienter avant de redemander un code."
      );
    }

    // --------------------------------------------------------
    // Limit registration/resend requests
    // --------------------------------------------------------

    const resendCount = await redisClient.incr(
      keys.resend(email)
    );

    if (resendCount === 1) {
      await redisClient.expire(
        keys.resend(email),
        OTP_TTL_SECONDS
      );
    }

    if (resendCount > MAX_RESEND_COUNT) {
      throw new Error(
        "Nombre maximum de demandes atteint. Réessayez plus tard."
      );
    }

    // --------------------------------------------------------
    // Generate OTP
    // --------------------------------------------------------

    const otp = this.generateOtp();
    const otpHash = this.hashOtp(otp);

    // --------------------------------------------------------
    // Store OTP in Redis
    // --------------------------------------------------------

    await redisClient.setEx(
      keys.otp(email),
      OTP_TTL_SECONDS,
      otpHash
    );

    // --------------------------------------------------------
    // Store temporary registration information
    // --------------------------------------------------------

    const registrationData: RegistrationData = {
      email,
      phone,
      firstName: extra?.firstName,
      lastName: extra?.lastName,
    };

    await redisClient.setEx(
      keys.registration(email),
      OTP_TTL_SECONDS,
      JSON.stringify(registrationData)
    );

    // Reset verification attempts
    await redisClient.del(keys.attempts(email));

    // Start resend cooldown
    await redisClient.setEx(
      keys.cooldown(email),
      RESEND_COOLDOWN_SECONDS,
      "1"
    );

    // --------------------------------------------------------
    // Send OTP by email
    // --------------------------------------------------------

    try {
      await sendOtpEmail(email, otp);

      console.log(
        `📧 OTP envoyé par email à ${email}`
      );
    } catch (error) {

      console.error(
        "❌ Failed to send OTP email:",
        error
      );

      // Development fallback
      if (process.env.NODE_ENV === "development") {
        console.log(
          `[DEV OTP] Code pour ${email}: ${otp}`
        );
      } else {
        // In production, do not silently continue
        throw new Error(
          "Impossible d'envoyer le code de vérification."
        );
      }
    }

    return {
      success: true,
      message: "Un code OTP a été envoyé à votre adresse email.",
      email,
    };
  }

  // ==========================================================
  // RESEND OTP
  // ==========================================================

  static async resendOtp(email: string) {
    await ensureRedisConnected();

    email = email.trim().toLowerCase();

    // --------------------------------------------------------
    // Get temporary registration
    // --------------------------------------------------------

    const registration = await redisClient.get(
      keys.registration(email)
    );

    if (!registration) {
      throw new Error(
        "Aucune inscription en attente pour cette adresse email."
      );
    }

    const data: RegistrationData =
      JSON.parse(registration);

    // --------------------------------------------------------
    // Check cooldown
    // --------------------------------------------------------

    const cooldown = await redisClient.get(
      keys.cooldown(email)
    );

    if (cooldown) {
      throw new Error(
        "Veuillez patienter avant de redemander un code."
      );
    }

    // --------------------------------------------------------
    // Count resends
    // --------------------------------------------------------

    const resendCount = await redisClient.incr(
      keys.resend(email)
    );

    if (resendCount === 1) {
      await redisClient.expire(
        keys.resend(email),
        OTP_TTL_SECONDS
      );
    }

    if (resendCount > MAX_RESEND_COUNT) {
      throw new Error(
        "Nombre maximum de renvois atteint. Réessayez plus tard."
      );
    }

    // --------------------------------------------------------
    // Generate new OTP
    // --------------------------------------------------------

    const otp = this.generateOtp();
    const otpHash = this.hashOtp(otp);

    await redisClient.setEx(
      keys.otp(email),
      OTP_TTL_SECONDS,
      otpHash
    );

    // Reset verification attempts
    await redisClient.del(keys.attempts(email));

    // Reset cooldown
    await redisClient.setEx(
      keys.cooldown(email),
      RESEND_COOLDOWN_SECONDS,
      "1"
    );

    // --------------------------------------------------------
    // Send email
    // --------------------------------------------------------

    try {
      await sendOtpEmail(email, otp);

      console.log(
        `📧 Nouveau OTP envoyé à ${email}`
      );
    } catch (error) {

      console.error(
        "❌ Failed to resend OTP email:",
        error
      );

      if (process.env.NODE_ENV === "development") {
        console.log(
          `[DEV OTP] Nouveau code pour ${email}: ${otp}`
        );
      } else {
        throw new Error(
          "Impossible d'envoyer le code de vérification."
        );
      }
    }

    return {
      success: true,
      message: "Un nouveau code OTP a été envoyé par email.",
      email: data.email,
    };
  }

  // ==========================================================
  // VERIFY OTP
  // ==========================================================

  static async verifyOtp(
    email: string,
    otp: string
  ) {
    await ensureRedisConnected();

    email = email.trim().toLowerCase();
    otp = otp.trim();

    // --------------------------------------------------------
    // Validate OTP format
    // --------------------------------------------------------

    if (!/^\d{6}$/.test(otp)) {
      throw new Error(
        "Le code OTP doit contenir 6 chiffres."
      );
    }

    // --------------------------------------------------------
    // Check attempt count
    // --------------------------------------------------------

    const attempts = await redisClient.incr(
      keys.attempts(email)
    );

    if (attempts === 1) {
      await redisClient.expire(
        keys.attempts(email),
        OTP_TTL_SECONDS
      );
    }

    if (attempts > MAX_VERIFY_ATTEMPTS) {

      await redisClient.del(
        keys.otp(email)
      );

      throw new Error(
        "Trop de tentatives. Demandez un nouveau code."
      );
    }

    // --------------------------------------------------------
    // Get OTP hash
    // --------------------------------------------------------

    const storedOtpHash = await redisClient.get(
      keys.otp(email)
    );

    if (!storedOtpHash) {
      throw new Error(
        "Code OTP invalide ou expiré."
      );
    }

    // --------------------------------------------------------
    // Compare hashes
    // --------------------------------------------------------

    const submittedOtpHash =
      this.hashOtp(otp);

    if (storedOtpHash !== submittedOtpHash) {
      throw new Error(
        "Code OTP invalide."
      );
    }

    // --------------------------------------------------------
    // Retrieve temporary registration
    // --------------------------------------------------------

    const registration =
      await redisClient.get(
        keys.registration(email)
      );

    if (!registration) {
      throw new Error(
        "Les informations d'inscription ont expiré. Veuillez recommencer."
      );
    }

    const data: RegistrationData =
      JSON.parse(registration);

    // --------------------------------------------------------
    // Final duplicate checks
    // --------------------------------------------------------

    const existingByEmail =
      await prisma.user.findUnique({
        where: {
          email: data.email,
        },
      });

    if (existingByEmail) {
      throw new Error(
        "Un compte existe déjà avec cette adresse email."
      );
    }

    const existingByPhone =
      await prisma.user.findUnique({
        where: {
          phone: data.phone,
        },
      });

    if (existingByPhone) {
      throw new Error(
        "Un compte existe déjà avec ce numéro WhatsApp."
      );
    }

    // --------------------------------------------------------
    // Create verified merchant
    // --------------------------------------------------------

    const user = await prisma.user.create({
      data: {
        email: data.email,
        phone: data.phone,
        firstName: data.firstName,
        lastName: data.lastName,
        role: "MERCHANT",
      },
    });

    // --------------------------------------------------------
    // Remove temporary Redis data
    // --------------------------------------------------------

    await redisClient.del([
      keys.otp(email),
      keys.registration(email),
      keys.attempts(email),
      keys.resend(email),
      keys.cooldown(email),
    ]);

    // --------------------------------------------------------
    // Generate JWT
    // --------------------------------------------------------

    const jwtSecret =
      process.env.JWT_SECRET;

    if (!jwtSecret) {
      throw new Error(
        "JWT_SECRET is not configured."
      );
    }

    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        phone: user.phone,
        role: user.role,
      },
      jwtSecret,
      {
        expiresIn: "30d",
      }
    );

    return {
      success: true,
      token,
      user,
    };
  }
}