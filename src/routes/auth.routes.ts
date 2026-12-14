// src/routes/auth.routes.ts

import {
  Router,
  Request,
  Response,
} from "express";

import { AuthService } from "../services/auth.service";

const router = Router();

// ==========================================================
// REGISTER
// ==========================================================

router.post(
  "/register",
  async (req: Request, res: Response) => {

    try {

      const {
        email,
        phone,
        firstName,
        lastName,
      } = req.body;

      if (!email || !phone) {

        res.status(400).json({
          error:
            "Email et numéro WhatsApp requis",
        });

        return;
      }

      const result =
        await AuthService.register(
          email,
          phone,
          {
            firstName,
            lastName,
          }
        );

      res.json(result);

    } catch (error: any) {

      console.error(
        "Registration error:",
        error
      );

      res.status(400).json({
        error:
          error.message ||
          "Erreur lors de l'inscription",
      });
    }
  }
);

// ==========================================================
// RESEND OTP
// ==========================================================

router.post(
  "/resend-otp",
  async (req: Request, res: Response) => {

    try {

      const { email } = req.body;

      if (!email) {

        res.status(400).json({
          error: "Email requis",
        });

        return;
      }

      const result =
        await AuthService.resendOtp(
          email
        );

      res.json(result);

    } catch (error: any) {

      res.status(400).json({
        error:
          error.message ||
          "Impossible de renvoyer le code",
      });
    }
  }
);

// ==========================================================
// VERIFY OTP
// ==========================================================

router.post(
  "/verify-otp",
  async (req: Request, res: Response) => {

    try {

      const {
        email,
        otp,
      } = req.body;

      if (!email || !otp) {

        res.status(400).json({
          error:
            "Email et code OTP requis",
        });

        return;
      }

      const result =
        await AuthService.verifyOtp(
          email,
          otp
        );

      res.json(result);

    } catch (error: any) {

      res.status(400).json({
        error:
          error.message ||
          "Code OTP invalide ou expiré",
      });
    }
  }
);

export default router;