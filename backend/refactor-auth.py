import re

with open('c:/Users/csahi/Downloads/Parent communication/parent-communication-backend/src/auth/auth.ts', 'r', encoding='utf8') as f:
    content = f.read()

# Add import
if 'import { notificationService }' not in content:
    content = content.replace(
        'import { emailService } from "../services/email-service";',
        'import { emailService } from "../services/email-service";\nimport { notificationService } from "../services/notification-service";'
    )

# Replace password reset
content = re.sub(
    r'await emailService\.sendResetPasswordEmail\(([^,]+), ([^,]+), ([^\)]+)\);',
    r'await notificationService.dispatch({ type: "PASSWORD_RESET", userId: user.id, title: "Reset Password", message: "Reset your password", email: \1, name: \2, url: \3 });',
    content
)

# Replace OTP
content = re.sub(
    r'await emailService\.sendForgotPasswordOtp\(email, name, otp\);',
    r'await notificationService.dispatch({ type: "OTP", userId: user.id, title: "Reset Password OTP", message: "Your OTP code", email: email, name: name, otp: otp });',
    content
)

with open('c:/Users/csahi/Downloads/Parent communication/parent-communication-backend/src/auth/auth.ts', 'w', encoding='utf8') as f:
    f.write(content)
print("done")
