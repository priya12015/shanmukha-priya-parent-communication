require('dotenv').config();
const nodemailer = require('nodemailer');

async function testEmail() {
  console.log("Configuring transporter...");
  const transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST,
    port: Number(process.env.EMAIL_PORT),
    secure: false, // Brevo uses port 587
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
      from: `"EduConnect School Portal" <${process.env.ADMIN_EMAIL}>`, // Use a real verified email
      to: 'csahithi1225@gmail.com',
      subject: 'Brevo SMTP Test 2',
      html: '<h1>Success!</h1><p>Brevo SMTP is working perfectly with the new sender address.</p>'
    });
    console.log("✅ Email sent successfully! MessageId:", info.messageId);
  } catch (err) {
    console.error("❌ Failed to send email:", err.message);
  }
}

testEmail();
