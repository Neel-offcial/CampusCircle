import nodemailer from 'nodemailer';

let transporter = null;
let etherealAccount = null;
let deliveryMode = 'uninitialized';

// Initialize SMTP / Ethereal fallback transporter with short timeouts so blocked SMTP ports never hang for 2 minutes
async function initTransporter() {
  if (process.env.SMTP_USER && process.env.SMTP_PASS) {
    try {
      const baseTimeouts = {
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 10000
      };
      const transportConfig = process.env.SMTP_HOST
        ? {
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT) || 587,
            secure: process.env.SMTP_SECURE === 'true',
            ...baseTimeouts,
            auth: {
              user: process.env.SMTP_USER,
              pass: process.env.SMTP_PASS
            }
          }
        : {
            service: process.env.SMTP_SERVICE || 'gmail',
            ...baseTimeouts,
            auth: {
              user: process.env.SMTP_USER,
              pass: process.env.SMTP_PASS
            }
          };

      transporter = nodemailer.createTransport(transportConfig);
      deliveryMode = 'smtp';
      console.log(`[Email Service] Live SMTP Transporter initialized (${process.env.SMTP_USER})`);
      return;
    } catch (err) {
      console.warn('[Email Service] Failed to initialize live SMTP, falling back to Ethereal:', err.message);
    }
  }

  // Fallback to automatic Ethereal test inbox (dev / preview)
  if (process.env.NODE_ENV !== 'production') {
    try {
      etherealAccount = await nodemailer.createTestAccount();
      transporter = nodemailer.createTransport({
        host: etherealAccount.smtp.host,
        port: etherealAccount.smtp.port,
        secure: etherealAccount.smtp.secure,
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 10000,
        auth: {
          user: etherealAccount.user,
          pass: etherealAccount.pass
        }
      });
      deliveryMode = 'ethereal';
      console.log(`[Email Service] Ethereal Virtual SMTP Transporter initialized (${etherealAccount.user})`);
      return;
    } catch (err) {
      deliveryMode = 'console';
      console.warn('[Email Service] Offline/Console mode active:', err.message);
    }
  } else {
    deliveryMode = 'unconfigured';
  }
}

initTransporter();

export function getEmailProviderStatus() {
  const brevoKey = process.env.BREVO_API_KEY?.trim() || '';
  return {
    brevoConfigured: Boolean(brevoKey),
    brevoKeyFormatValid: Boolean(brevoKey && brevoKey.startsWith('xkeysib-')),
    brevoSenderConfigured: Boolean(process.env.BREVO_SENDER_EMAIL?.trim()),
    resendConfigured: Boolean(process.env.RESEND_API_KEY?.trim()),
    webhookConfigured: Boolean(process.env.EMAIL_WEBHOOK_URL?.trim()),
    smtpConfigured: Boolean(process.env.SMTP_USER && process.env.SMTP_PASS)
  };
}

/**
 * Shared delivery pipeline:
 * 1. Brevo HTTP API (port 443 HTTPS — works on Render Free Tier)
 * 2. Resend HTTP API (port 443 HTTPS)
 * 3. Custom HTTPS Email Webhook (e.g. Google Apps Script Gmail relay over HTTPS)
 * 4. Nodemailer SMTP / Ethereal (works locally and on non-SMTP-restricted hosts)
 */
async function deliverEmail({ to, fromName = 'CampusCircle Atria', subject, html }) {
  const senderEmail =
    process.env.BREVO_SENDER_EMAIL?.trim() ||
    process.env.RESEND_FROM_EMAIL?.trim() ||
    process.env.SMTP_USER?.trim() ||
    'campuscircle.atria@gmail.com';
  let lastProviderError = '';

  // 1. Brevo HTTPS API
  const brevoKey = process.env.BREVO_API_KEY?.trim();
  if (brevoKey) {
    if (brevoKey.startsWith('xsmtpsib-')) {
      lastProviderError = 'BREVO_API_KEY is an SMTP password (xsmtpsib-), expected REST API key starting with xkeysib-.';
      console.error('[Email Service]', lastProviderError);
    } else {
      try {
        const res = await fetch('https://api.brevo.com/v3/smtp/email', {
          method: 'POST',
          headers: {
            'api-key': brevoKey,
            'Content-Type': 'application/json',
            Accept: 'application/json'
          },
          body: JSON.stringify({
            sender: { name: fromName, email: senderEmail },
            to: [{ email: to }],
            subject,
            htmlContent: html
          }),
          signal: AbortSignal.timeout(10000)
        });
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          return { success: true, delivered: true, mode: 'brevo', messageId: data.messageId || null };
        }
        const errText = await res.text();
        lastProviderError = `Brevo ${res.status}: ${errText.slice(0, 220)}`;
        console.error('[Email Service] Brevo API failed:', res.status, errText.slice(0, 220));
      } catch (err) {
        lastProviderError = `Brevo request error: ${err.message}`;
        console.error('[Email Service] Brevo API error:', err.message);
      }
    }
  }

  // 2. Resend HTTPS API
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    try {
      const fromAddr = process.env.RESEND_FROM_EMAIL?.trim() || 'CampusCircle <onboarding@resend.dev>';
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: fromAddr,
          to: [to],
          subject,
          html
        }),
        signal: AbortSignal.timeout(10000)
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        return { success: true, delivered: true, mode: 'resend', messageId: data.id || null };
      }
      const errText = await res.text();
      lastProviderError = `Resend ${res.status}: ${errText.slice(0, 220)}`;
      console.error('[Email Service] Resend API failed:', res.status, errText.slice(0, 220));
    } catch (err) {
      lastProviderError = `Resend request error: ${err.message}`;
      console.error('[Email Service] Resend API error:', err.message);
    }
  }

  // 3. HTTPS Email Webhook Relay (e.g. Google Apps Script under campuscircle.atria@gmail.com)
  const webhookUrl = process.env.EMAIL_WEBHOOK_URL?.trim();
  if (webhookUrl) {
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          secret: process.env.EMAIL_WEBHOOK_SECRET || '',
          fromName,
          to,
          subject,
          html
        }),
        signal: AbortSignal.timeout(12000)
      });
      if (res.ok) {
        return { success: true, delivered: true, mode: 'webhook' };
      }
      const errText = await res.text();
      lastProviderError = `Webhook ${res.status}: ${errText.slice(0, 220)}`;
      console.error('[Email Service] Webhook relay failed:', res.status, errText.slice(0, 220));
    } catch (err) {
      lastProviderError = `Webhook error: ${err.message}`;
      console.error('[Email Service] Webhook relay error:', err.message);
    }
  }

  // 4. Nodemailer SMTP / Ethereal fallback
  if (!transporter) {
    await initTransporter();
  }

  if (!transporter) {
    return {
      success: false,
      delivered: false,
      mode: 'failed',
      error:
        lastProviderError ||
        'No HTTPS email provider (BREVO_API_KEY / RESEND_API_KEY / EMAIL_WEBHOOK_URL) or working SMTP configured.'
    };
  }

  try {
    const fromAddress = process.env.SMTP_USER
      ? `"${fromName}" <${process.env.SMTP_USER}>`
      : `"${fromName}" <no-reply@campuscircle.atria.edu>`;

    const info = await transporter.sendMail({
      from: fromAddress,
      to,
      subject,
      html
    });

    let previewUrl = null;
    if (deliveryMode === 'ethereal') {
      previewUrl = nodemailer.getTestMessageUrl(info);
      console.log(`🔗 [EMAIL PREVIEW URL]: ${previewUrl}`);
    }

    return {
      success: true,
      delivered: true,
      messageId: info.messageId,
      previewUrl,
      mode: deliveryMode
    };
  } catch (err) {
    console.error('[Email Service] Failed to deliver email via SMTP:', err.message);
    return {
      success: false,
      delivered: false,
      error: lastProviderError || err.message,
      mode: 'failed'
    };
  }
}

/**
 * Send 6-digit Registration OTP
 */
export async function sendRegistrationOtp(email, otp, fullName = 'Student') {
  if (process.env.NODE_ENV !== 'production') {
    console.log(`\n======================================================`);
    console.log(`📧 [EMAIL SERVICE] REGISTRATION OTP FOR: ${email}`);
    console.log(`🔑 6-DIGIT VERIFICATION CODE: ${otp}`);
    console.log(`======================================================\n`);
  }

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 18px; background: #ffffff;">
      <div style="text-align: center; margin-bottom: 20px;">
        <div style="display: inline-block; width: 44px; height: 44px; line-height: 44px; background: #4f46e5; color: white; border-radius: 12px; font-weight: 800; font-size: 22px;">C</div>
        <h2 style="color: #1e293b; margin: 12px 0 4px; font-size: 20px;">CampusCircle Student Verification</h2>
        <p style="color: #64748b; font-size: 13px; margin: 0;">Atria Institute of Technology • Campus Network</p>
      </div>

      <p style="color: #334155; font-size: 14px; line-height: 1.5;">Hello <strong>${fullName}</strong>,</p>
      <p style="color: #475569; font-size: 14px; line-height: 1.5;">
        Use the following 6-digit one-time code to complete your student registration or verify your institutional identity:
      </p>

      <div style="background: linear-gradient(135deg, #eef2ff 0%, #f5f3ff 100%); border: 2px dashed #818cf8; padding: 20px; border-radius: 14px; text-align: center; margin: 24px 0;">
        <span style="font-size: 34px; font-weight: 800; letter-spacing: 8px; color: #3730a3; font-family: monospace;">${otp}</span>
      </div>

      <p style="color: #64748b; font-size: 12px; line-height: 1.5;">
        ⏰ This code expires in <strong>10 minutes</strong>. Never share this code with anyone.
      </p>
      <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
      <p style="color: #94a3b8; font-size: 11px; margin: 0; text-align: center;">
        CampusCircle • Atria Institute of Technology, ASKB Campus, Anandnagar, Bengaluru 560024
      </p>
    </div>
  `;

  return deliverEmail({
    to: email,
    fromName: 'CampusCircle Atria',
    subject: `CampusCircle Verification Code: ${otp}`,
    html
  });
}

/**
 * Send 6-digit Password Reset OTP
 */
export async function sendPasswordResetOtp(email, otp, fullName = 'Student') {
  if (process.env.NODE_ENV !== 'production') {
    console.log(`\n======================================================`);
    console.log(`🔐 [EMAIL SERVICE] PASSWORD RESET OTP FOR: ${email}`);
    console.log(`🔑 6-DIGIT RESET CODE: ${otp}`);
    console.log(`======================================================\n`);
  }

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 18px; background: #ffffff;">
      <div style="text-align: center; margin-bottom: 20px;">
        <div style="display: inline-block; width: 44px; height: 44px; line-height: 44px; background: #4f46e5; color: white; border-radius: 12px; font-weight: 800; font-size: 22px;">C</div>
        <h2 style="color: #1e293b; margin: 12px 0 4px; font-size: 20px;">CampusCircle Password Reset</h2>
        <p style="color: #64748b; font-size: 13px; margin: 0;">Atria Institute of Technology • Account Security</p>
      </div>

      <p style="color: #334155; font-size: 14px; line-height: 1.5;">Hello <strong>${fullName}</strong>,</p>
      <p style="color: #475569; font-size: 14px; line-height: 1.5;">
        Use this 6-digit verification code to reset your CampusCircle password:
      </p>

      <div style="background: linear-gradient(135deg, #eef2ff 0%, #f5f3ff 100%); border: 2px dashed #818cf8; padding: 20px; border-radius: 14px; text-align: center; margin: 24px 0;">
        <span style="font-size: 34px; font-weight: 800; letter-spacing: 8px; color: #3730a3; font-family: monospace;">${otp}</span>
      </div>

      <p style="color: #64748b; font-size: 12px; line-height: 1.5;">
        ⏰ This code expires in <strong>10 minutes</strong>. If you did not request a password reset, you can safely ignore this email.
      </p>
      <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
      <p style="color: #94a3b8; font-size: 11px; margin: 0; text-align: center;">
        CampusCircle • Atria Institute of Technology, Bengaluru
      </p>
    </div>
  `;

  return deliverEmail({
    to: email,
    fromName: 'CampusCircle Security',
    subject: `CampusCircle Password Reset Code: ${otp}`,
    html
  });
}

/**
 * Send New Assignment Alert
 */
export async function sendNewAssignmentAlert(recipientEmail, studentName, assignment, groupName) {
  console.log(`\n📧 [DEADLINE ALERT] Sending new assignment alert to: ${recipientEmail} for "${assignment.title}"`);

  const deadlineText = assignment.deadline
    ? new Date(assignment.deadline).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
    : 'No official deadline specified';

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 550px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 16px;">
      <span style="background: #e0e7ff; color: #4338ca; font-size: 11px; font-weight: bold; padding: 4px 10px; border-radius: 20px; text-transform: uppercase;">
        ${groupName}
      </span>
      <h2 style="color: #1e293b; margin-top: 12px; margin-bottom: 6px;">${assignment.title}</h2>
      <p style="color: #64748b; font-size: 13px; margin-bottom: 16px;">Course: <strong>${assignment.subject}</strong></p>

      <div style="background: #f8fafc; border: 1px solid #e2e8f0; padding: 14px; border-radius: 12px; margin-bottom: 16px;">
        <p style="margin: 0; color: #b45309; font-weight: bold; font-size: 13px;">⏰ Due Date: ${deadlineText}</p>
        ${assignment.facultyName ? `<p style="margin: 4px 0 0 0; color: #64748b; font-size: 12px;">Faculty In-Charge: ${assignment.facultyName}</p>` : ''}
      </div>

      ${assignment.description ? `<p style="color: #475569; font-size: 13px; line-height: 1.5;">${assignment.description}</p>` : ''}
    </div>
  `;

  return deliverEmail({
    to: recipientEmail,
    fromName: 'CampusCircle Academic Alerts',
    subject: `[Assignment Alert] New Task: ${assignment.title} (${assignment.subject})`,
    html
  });
}
