require('dotenv').config();

async function testEmail() {
  console.log("Sending email via Brevo HTTP API...");
  try {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
            "accept": "application/json",
            "api-key": process.env.EMAIL_PASS,
            "content-type": "application/json"
        },
        body: JSON.stringify({
            sender: {
                name: "Parent Portal",
                email: process.env.ADMIN_EMAIL
            },
            to: [{ email: "csahithi1225@gmail.com" }],
            subject: "Brevo HTTP API Test",
            htmlContent: "<h1>Success!</h1><p>Brevo HTTP API is working.</p>"
        })
    });

    if (!response.ok) {
        const err = await response.text();
        throw new Error(`HTTP ${response.status}: ${err}`);
    }
    
    const data = await response.json();
    console.log("✅ Email sent successfully! MessageId:", data.messageId);
  } catch (err) {
    console.error("❌ Failed to send email:", err.message);
  }
}

testEmail();
