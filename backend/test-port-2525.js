require('dotenv').config();
const nodemailer = require('nodemailer');

async function testEmail() {
  console.log("Configuring transporter for port 2525...");
  const transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST,
    port: 2525,
    secure: false, // Port 2525 does not use implicit TLS
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 10000,
  });

  try {
    console.log("Sending email...");
    const info = await transporter.sendMail({
      from: `"EduConnect School Portal" <${process.env.ADMIN_EMAIL}>`,
      to: 'csahithi1225@gmail.com',
      subject: 'Brevo Port 2525 Test',
      html: '<h1>Success!</h1><p>Brevo SMTP on Port 2525 is working perfectly.</p>'
    });
    console.log("✅ Email sent successfully! MessageId:", info.messageId);
  } catch (err) {
    console.error("❌ Failed to send email:", err.message);
  }
}

testEmail();
