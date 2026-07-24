import { Role, UserStatus } from "@prisma/client";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { admin, emailOTP, openAPI, twoFactor } from "better-auth/plugins";
import { env } from "../config/env";
import { prisma } from "../database";
import { notificationService } from "../services/notification-service";

import { randomBytes, scryptSync } from "crypto";

export const auth = betterAuth({
	database: prismaAdapter(prisma, {
		provider: "postgresql",
	}),
	secret: env.BETTER_AUTH_SECRET,
	baseURL: env.BETTER_AUTH_URL,
	trustedOrigins: [env.BETTER_AUTH_URL, env.FRONTEND_URL],

	// When mapProfileToUser throws, redirect here with ?error=<message>
	// instead of showing a raw 500 page.
	errorCallbackURL: `${env.FRONTEND_URL}/login`,

	advanced: {
		defaultCookieAttributes: {
			// Development (HTTP localhost): lax + non-secure so the browser actually
			// stores and sends cookies. Production (HTTPS, cross-origin): none + secure
			// as required by the cross-site cookie spec.
			sameSite: env.NODE_ENV === "production" ? "none" : "lax",
			secure: env.NODE_ENV === "production",
			httpOnly: true,
		},
	},

	// ── Email + Password ─────────────────────────────────────────────────────
	// DO NOT MODIFY — password hashing, verification, and mustChangePassword
	// first-login flow all depend on this being exactly as written.
	emailAndPassword: {
		enabled: true,
		password: {
			hash: async (password) => {
				const salt = randomBytes(16).toString("hex");
				const hash = scryptSync(password, salt, 64).toString("hex");
				return `${salt}:${hash}`;
			},
			verify: async ({ hash, password }) => {
				const [salt, key] = hash.split(":");
				const derivedKey = scryptSync(password, salt, 64).toString("hex");
				return key === derivedKey;
			},
		},
		sendResetPassword: async ({ user, url }) => {
			await notificationService.dispatch({
				type: "PASSWORD_RESET",
				userId: user.id,
				title: "Reset Password",
				message: "Reset your password",
				email: user.email,
				name: user.name,
				url: url,
			});
		},
	},

	// ── User schema ──────────────────────────────────────────────────────────
	user: {
		additionalFields: {
			role: {
				type: "string",
				required: true,
				defaultValue: Role.PARENT,
			},
			status: {
				type: "string",
				required: true,
				defaultValue: UserStatus.ACTIVE,
			},
			mustChangePassword: {
				type: "boolean",
				required: true,
				defaultValue: false,
			},
			phoneNumber: {
				type: "string",
				required: false,
			},
			phoneVerified: {
				type: "boolean",
				required: false,
				defaultValue: false,
			},
		},
	},

	// ── Account linking ───────────────────────────────────────────────────────
	// When a seed/invite-created user (email+password) signs in via Google
	// using the same email address, Better Auth links the Google credential to
	// the existing user record instead of creating a duplicate account.
	account: {
		accountLinking: {
			enabled: true,
			trustedProviders: ["google"],
		},
	},

	// ── Google OAuth ──────────────────────────────────────────────────────────
	socialProviders: {
		google: {
			clientId: env.GOOGLE_CLIENT_ID,
			clientSecret: env.GOOGLE_CLIENT_SECRET,
			redirectURL:
				env.GOOGLE_CALLBACK_URL ||
				`${env.BETTER_AUTH_URL}/api/auth/callback/google`,

			// Never auto-create a new user from Google — only allow sign-in for
			// accounts that were already created via seeding or admin invite.
			disableImplicitSignUp: true,

			mapProfileToUser: async (profile) => {
				if (!profile.email) {
					throw new Error("Google did not return an email address. Please ensure your Google account has a verified email.");
				}

				// Look up the pre-existing account by email.
				const existingUser = await prisma.user.findUnique({
					where: { email: profile.email },
				});

				// Block sign-in if no matching account exists in our system.
				// Error message is forwarded to the frontend via errorCallbackURL.
				if (!existingUser) {
					throw new Error(
						"No account found for this email. Please contact your administrator.",
					);
				}

				// Any role (ADMIN, TEACHER, PARENT) may use Google login as long as
				// their account already exists. No 2FA pre-requirement enforced here.
				return {
					name: profile.name || existingUser.name,
					email: profile.email,
					image: profile.picture || existingUser.image,
				};
			},
		},
	},

	// ── App metadata & session ────────────────────────────────────────────────
	appName: "Parent Portal",
	session: {
		updateAge: 24 * 60 * 60,        // refresh token every 24 h
		absoluteLifetime: 30 * 24 * 60 * 60, // hard-expire after 30 days
	},

	// ── Plugins ───────────────────────────────────────────────────────────────
	plugins: [
		admin({
			adminRoles: [Role.ADMIN],
			defaultRole: Role.PARENT,
		}),
		twoFactor({
			issuer: "Parent Portal",
			skipVerificationOnEnable: false,
			backupCodeOptions: {
				storeBackupCodes: "encrypted",
			},
		}),
		emailOTP({
			sendVerificationOTP: async ({ email, otp, type }) => {
				const user = await prisma.user.findUnique({ where: { email } });
				const name = user?.name || "User";

				if (
					(type as string) === "forget-password" ||
					(type as string) === "forgot-password"
				) {
					await notificationService.dispatch({
						type: "OTP",
						userId: user?.id || "",
						title: "Reset Password OTP",
						message: "Your OTP code",
						email,
						name,
						otp,
					});
				} else {
					await notificationService.dispatch({
						type: "OTP",
						userId: user?.id || "",
						title: "Verification OTP",
						message: "Your OTP code",
						email,
						name,
						otp,
					});
				}
			},
		}),
		openAPI(),
	],
});
