// Nodemailer has been removed in favor of Brevo HTTP API
import { env } from "../config/env";

class EmailService {
	private async sendMail(to: string, subject: string, html: string): Promise<boolean> {
		try {
			console.log(`[EmailService] Attempting to send email to: ${to} via Brevo HTTP API`);

			const response = await fetch("https://api.brevo.com/v3/smtp/email", {
				method: "POST",
				headers: {
					"accept": "application/json",
					"api-key": env.EMAIL_PASS,
					"content-type": "application/json"
				},
				body: JSON.stringify({
					sender: {
						name: "Parent Portal",
						email: env.ADMIN_EMAIL
					},
					to: [{ email: to }],
					subject: subject,
					htmlContent: html
				})
			});

			if (!response.ok) {
				const errorData = await response.text();
				throw new Error(`HTTP ${response.status} ${errorData}`);
			}

			const data = await response.json() as any;
			console.log(`[EmailService] ✅ Email sent successfully to ${to}. MessageId: ${data.messageId}`);
			return true;
		} catch (error: any) {
			const errorMsg = error?.message || "Unknown error";
			console.error(`[EmailService] ❌ Failed to send email to ${to}:`, errorMsg);
			throw new Error(`Email delivery failed: ${errorMsg}`);
		}
	}

	/**
	 * Send Welcome Email with Temporary Password
	 */
	public async sendWelcomeEmail(
		userId: string,
		to: string,
		name: string,
		tempPassword: string,
		role: string,
	): Promise<boolean> {
		const subject = "Welcome to the Parent Communication Portal";
		const html = `
			<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
				<h2 style="color: #2b6cb0;">Welcome to the Portal!</h2>
				<p>Hello <strong>${name}</strong>,</p>
				<p>Your account has been created as a <strong>${role}</strong> by the school administrator.</p>
				
				<div style="background-color: #f7fafc; padding: 15px; border-radius: 6px; margin: 20px 0; border-left: 4px solid #2b6cb0;">
					<p style="margin: 0 0 10px 0;">Below are your temporary login credentials:</p>
					<p style="margin: 5px 0;"><strong>Email:</strong> ${to}</p>
					<p style="margin: 5px 0;"><strong>Temporary Password:</strong> <code style="background-color: #edf2f7; padding: 2px 6px; border-radius: 4px; font-size: 1.1em;">${tempPassword}</code></p>
				</div>
				
				<p style="color: #e53e3e; font-weight: bold;">Important: You will be required to change this password upon your first sign-in.</p>
				<p>Please click the link below to access the login page:</p>
				<p><a href="${env.FRONTEND_URL.replace(/\/$/, '')}/login" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 10px 20px; background-color: #2b6cb0; color: white; text-decoration: none; border-radius: 6px; font-weight: bold;">Login to Portal</a></p>
				
				<hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
				<p style="font-size: 0.8em; color: #718096;">This is an automated message. Please do not reply directly to this email.</p>
			</div>
		`;
		
		const { sendNotificationWithTracking } = require("../ai/services/notificationService");
		await sendNotificationWithTracking({
			userId,
			title: subject,
			message: `Welcome ${name}! Your account has been created as a ${role}.`,
			type: "SYSTEM_ALERT",
			priority: "HIGH",
			email: { subject, html }
		});
		return true;
	}

	/**
	 * Send Forgot Password / Verification OTP
	 */
	public async sendForgotPasswordOtp(to: string, name: string, otpCode: string): Promise<boolean> {
		const subject = "Password Reset Code - Parent Portal";
		const html = `
			<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
				<h2 style="color: #2b6cb0;">Reset Your Password</h2>
				<p>Hello <strong>${name}</strong>,</p>
				<p>We received a request to reset the password for your account. Use the verification code below to proceed:</p>
				
				<div style="text-align: center; margin: 30px 0;">
					<span style="font-size: 2em; font-weight: bold; letter-spacing: 4px; background-color: #edf2f7; padding: 10px 25px; border-radius: 6px; border: 1px dashed #cbd5e0; color: #2d3748;">
						${otpCode}
					</span>
				</div>
				
				<p>This code is valid for 10 minutes. If you did not request a password reset, please ignore this email.</p>
				
				<hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
				<p style="font-size: 0.8em; color: #718096;">If you have any security concerns, please contact your administrator.</p>
			</div>
		`;
		return this.sendMail(to, subject, html);
	}

	/**
	 * Send Password Reset Confirmation
	 */
	public async sendPasswordResetConfirmation(to: string, name: string): Promise<boolean> {
		const subject = "Password Changed Successfully";
		const html = `
			<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
				<h2 style="color: #38a169;">Password Reset Successful</h2>
				<p>Hello <strong>${name}</strong>,</p>
				<p>This email is to confirm that the password for your account has been successfully changed.</p>
				<p>If you did not perform this change, please contact your school administrator immediately as your account security may be compromised.</p>
				
				<hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
				<p style="font-size: 0.8em; color: #718096;">Thank you,<br/>Parent Portal Administration</p>
			</div>
		`;
		return this.sendMail(to, subject, html);
	}

	/**
	 * Send Password Reset Link Email (Better Auth forgot password flow)
	 */
	public async sendResetPasswordEmail(
		to: string,
		name: string,
		resetUrl: string,
	): Promise<boolean> {
		const subject = "Reset Your Password - Parent Portal";
		const html = `
			<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
				<h2 style="color: #2b6cb0;">Reset Your Password</h2>
				<p>Hello <strong>${name}</strong>,</p>
				<p>We received a request to reset the password for your account. Click the button below to set a new password:</p>
				
				<div style="text-align: center; margin: 30px 0;">
					<a href="${resetUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 12px 30px; background-color: #2b6cb0; color: white; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 1.1em;">Reset Password</a>
				</div>
				
				<p>If you didn't request this, you can safely ignore this email. The link will expire in 1 hour.</p>
				<p style="font-size: 0.85em; color: #718096;">If the button doesn't work, copy and paste this link into your browser:</p>
				<p style="font-size: 0.8em; word-break: break-all; color: #4a5568;">${resetUrl}</p>
				
				<hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
				<p style="font-size: 0.8em; color: #718096;">If you have any security concerns, please contact your administrator.</p>
			</div>
		`;
		return this.sendMail(to, subject, html);
	}

	/**
	 * Send Fee Reminder Email
	 */
	public async sendFeeAlertEmail(
		userId: string,
		to: string,
		studentName: string,
		feeComponent: string,
		amount: number,
		dueDate: Date,
		alertType: string
	): Promise<boolean> {
		const subject = `Fee Reminder: ${feeComponent} for ${studentName}`;
		const isOverdue = alertType === 'OVERDUE';
		const titleColor = isOverdue ? '#e53e3e' : '#d69e2e';

		const html = `
			<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
				<h2 style="color: ${titleColor};">${isOverdue ? 'Overdue Fee Notice' : 'Upcoming Fee Reminder'}</h2>
				<p>Hello,</p>
				<p>This is a reminder regarding the <strong>${feeComponent}</strong> for your ward, <strong>${studentName}</strong>.</p>
				
				<div style="background-color: #f7fafc; padding: 15px; border-radius: 6px; margin: 20px 0; border-left: 4px solid ${titleColor};">
					<p style="margin: 5px 0;"><strong>Fee Component:</strong> ${feeComponent}</p>
					<p style="margin: 5px 0;"><strong>Pending Amount:</strong> ₹${amount.toLocaleString()}</p>
					<p style="margin: 5px 0;"><strong>Due Date:</strong> ${dueDate.toLocaleDateString()}</p>
				</div>
				
				<p>${isOverdue
				? '<strong style="color: #e53e3e;">This fee is now overdue. Please clear the dues immediately to avoid late penalties.</strong>'
				: 'Please ensure payment is made on or before the due date.'}</p>
				
				<p style="font-size: 0.8em; color: #718096; margin-top: 30px;">This is an automated reminder. If you have already paid, please ignore this email.</p>
			</div>
		`;
		
		const { sendNotificationWithTracking } = require("../ai/services/notificationService");
		await sendNotificationWithTracking({
			userId,
			title: isOverdue ? `OVERDUE: ${feeComponent}` : `Upcoming Deadline: ${feeComponent}`,
			message: `Please pay ₹${amount} for ${studentName}'s ${feeComponent} by ${dueDate.toLocaleDateString()}.`,
			type: "FEE",
			priority: isOverdue || alertType === '1_DAY' ? 'HIGH' : 'MEDIUM',
			smsBody: `EduConnect Alert: ₹${amount} is pending for ${studentName}'s ${feeComponent}. Due by ${dueDate.toLocaleDateString()}.`,
			email: { subject, html }
		});
		return true;
	}
}

export const emailService = new EmailService();

