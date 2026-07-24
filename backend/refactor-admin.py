import re

with open('c:/Users/csahi/Downloads/Parent communication/parent-communication-backend/src/features/admin/services/admin-service.ts', 'r', encoding='utf8') as f:
    content = f.read()

# Add import
if 'import { notificationService }' not in content:
    content = content.replace(
        'import { emailService } from "../../../services/email-service";',
        'import { emailService } from "../../../services/email-service";\nimport { notificationService } from "../../../services/notification-service";'
    )

# Replace welcome emails
content = re.sub(
    r'await emailService\.sendWelcomeEmail\(authResult\.user\.id, data\.email, data\.name, password, "TEACHER"\);',
    r'await notificationService.dispatch({ type: "WELCOME_ACCOUNT", userId: authResult.user.id, title: "Welcome", message: "Welcome to the portal", email: data.email, name: data.name, tempPassword: password, role: "TEACHER" });',
    content
)
content = re.sub(
    r'await emailService\.sendWelcomeEmail\(authResult\.user\.id, data\.email, data\.name, tempPassword, "PARENT"\);',
    r'await notificationService.dispatch({ type: "WELCOME_ACCOUNT", userId: authResult.user.id, title: "Welcome", message: "Welcome to the portal", email: data.email, name: data.name, tempPassword: tempPassword, role: "PARENT" });',
    content
)
content = re.sub(
    r'await emailService\.sendWelcomeEmail\(parentUserId, data\.parentEmail, data\.parentName, parentPassword, "PARENT"\);',
    r'await notificationService.dispatch({ type: "WELCOME_ACCOUNT", userId: parentUserId, title: "Welcome", message: "Welcome to the portal", email: data.parentEmail, name: data.parentName, tempPassword: parentPassword, role: "PARENT" });',
    content
)
content = re.sub(
    r'await emailService\.sendWelcomeEmail\(user\.id, email, user\.name, tempPassword, "TEACHER"\);',
    r'await notificationService.dispatch({ type: "WELCOME_ACCOUNT", userId: user.id, title: "Welcome", message: "Welcome to the portal", email: email, name: user.name, tempPassword: tempPassword, role: "TEACHER" });',
    content
)
content = re.sub(
    r'await emailService\.sendWelcomeEmail\(user\.id, email, user\.name, tempPassword, "PARENT"\);',
    r'await notificationService.dispatch({ type: "WELCOME_ACCOUNT", userId: user.id, title: "Welcome", message: "Welcome to the portal", email: email, name: user.name, tempPassword: tempPassword, role: "PARENT" });',
    content
)

# Replace fee alerts
fee_alert_regex = r'await emailService\.sendFeeAlertEmail\([^;]+\);\s*if \(sf\.student\.parent\.user\.phone\) \{\s*await sendFeeAlertSMS\([^;]+\);\s*\}'
content = re.sub(fee_alert_regex, r'''await notificationService.dispatch({
								type: "FEE_ALERT",
								userId: sf.student.parent.userId,
								title: "Fee Payment Reminder",
								message: Reminder: Pending fee of ? for  is due on ,
								email: sf.student.parent.user.email,
								phone: sf.student.parent.user.phone || undefined,
								studentName: sf.student.name,
								amount: sf.pendingAmount,
								dueDate: sf.dueDate.toLocaleDateString()
							});''', content)

# Replace Announcement dynamic fan-out
announcement_regex = r'const \{ notificationService \} = require\("\.\.\/\.\.\/\.\.\/services\/notification-service"\);\s*if \(notificationService\) \{\s*await notificationService\.createNotification\([^;]+\);\s*\}\s*if \(user\.phone\) \{\s*const \{ sendAnnouncementSMS \} = require\("\.\.\/\.\.\/\.\.\/services\/smsService"\);\s*await sendAnnouncementSMS\(user\.phone, announcement\.title, announcement\.content\);\s*\}'
content = re.sub(announcement_regex, r'''await notificationService.dispatch({
									type: "ANNOUNCEMENT_CREATED",
									userId: user.id,
									title: announcement.title,
									message: announcement.content,
									phone: user.phone || undefined
								});''', content)

with open('c:/Users/csahi/Downloads/Parent communication/parent-communication-backend/src/features/admin/services/admin-service.ts', 'w', encoding='utf8') as f:
    f.write(content)
print("done")
