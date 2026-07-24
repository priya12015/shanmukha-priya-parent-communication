const fs = require('fs');
let content = fs.readFileSync('c:/Users/csahi/Downloads/Parent communication/parent-communication-backend/src/features/admin/services/admin-service.ts', 'utf8');

// Add import
if (!content.includes('import { notificationService }')) {
    content = content.replace(
        /import \{ emailService \} from "\.\.\/\.\.\/\.\.\/services\/email-service";/,
        import { emailService } from "../../../services/email-service";\nimport { notificationService } from "../../../services/notification-service";
    );
}

// Replace welcome emails
content = content.replace(
    /await emailService\.sendWelcomeEmail\(authResult\.user\.id, data\.email, data\.name, password, "TEACHER"\);/g,
    wait notificationService.dispatch({ type: "WELCOME_ACCOUNT", userId: authResult.user.id, title: "Welcome", message: "Welcome to the portal", email: data.email, name: data.name, tempPassword: password, role: "TEACHER" });
);

content = content.replace(
    /await emailService\.sendWelcomeEmail\(authResult\.user\.id, data\.email, data\.name, tempPassword, "PARENT"\);/g,
    wait notificationService.dispatch({ type: "WELCOME_ACCOUNT", userId: authResult.user.id, title: "Welcome", message: "Welcome to the portal", email: data.email, name: data.name, tempPassword: tempPassword, role: "PARENT" });
);

content = content.replace(
    /await emailService\.sendWelcomeEmail\(parentUserId, data\.parentEmail, data\.parentName, parentPassword, "PARENT"\);/g,
    wait notificationService.dispatch({ type: "WELCOME_ACCOUNT", userId: parentUserId, title: "Welcome", message: "Welcome to the portal", email: data.parentEmail, name: data.parentName, tempPassword: parentPassword, role: "PARENT" });
);

content = content.replace(
    /await emailService\.sendWelcomeEmail\(user\.id, email, user\.name, tempPassword, "TEACHER"\);/g,
    wait notificationService.dispatch({ type: "WELCOME_ACCOUNT", userId: user.id, title: "Welcome", message: "Welcome to the portal", email: email, name: user.name, tempPassword: tempPassword, role: "TEACHER" });
);

content = content.replace(
    /await emailService\.sendWelcomeEmail\(user\.id, email, user\.name, tempPassword, "PARENT"\);/g,
    wait notificationService.dispatch({ type: "WELCOME_ACCOUNT", userId: user.id, title: "Welcome", message: "Welcome to the portal", email: email, name: user.name, tempPassword: tempPassword, role: "PARENT" });
);

// Replace fee alerts
content = content.replace(
    /await emailService\.sendFeeAlertEmail\([\s\S]*?\);\n\s*if \(sf\.student\.parent\.user\.phone\) \{[\s\S]*?\}/g,
    wait notificationService.dispatch({
								type: "FEE_ALERT",
								userId: sf.student.parent.userId,
								title: "Fee Payment Reminder",
								message: \Reminder: Pending fee of ?\ for \ is due on \\,
								email: sf.student.parent.user.email,
								phone: sf.student.parent.user.phone || undefined,
								studentName: sf.student.name,
								amount: sf.pendingAmount,
								dueDate: sf.dueDate.toLocaleDateString()
							});
);

// Replace Announcement fan-out dynamic import and manual SMS
content = content.replace(
    /const \{ notificationService \} = require\("\.\.\/\.\.\/\.\.\/services\/notification-service"\);\n\s*if \(notificationService\) \{[\s\S]*?if \(user\.phone\) \{[\s\S]*?\}\n\s*\}/g,
    wait notificationService.dispatch({
									type: "ANNOUNCEMENT_CREATED",
									userId: user.id,
									title: announcement.title,
									message: announcement.content,
									phone: user.phone || undefined
								});
);

fs.writeFileSync('c:/Users/csahi/Downloads/Parent communication/parent-communication-backend/src/features/admin/services/admin-service.ts', content);
console.log('Fixed admin-service.ts');
