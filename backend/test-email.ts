import { emailService } from './src/services/email-service';

async function testEmail() {
    try {
        console.log("Sending test email...");
        // I will send it to the admin email defined in .env, or a test email.
        await emailService.sendWelcomeEmail("csahithi1225@gmail.com", "Sahithi", "TestPassword123", "TEACHER");
        console.log("Email sent successfully!");
    } catch (e) {
        console.error("Error sending email:", e);
    }
}

testEmail();
