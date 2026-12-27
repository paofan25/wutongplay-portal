const RESEND_API_KEY = (process.env.RESEND_API_KEY || "").trim();
const BREVO_API_KEY = (process.env.BREVO_API_KEY || "").trim();
const MAIL_FROM = (process.env.MAIL_FROM || "梧桐推理游研社 <noreply@wutongplay.top>").trim();
const RESEND_API_BASE = (process.env.RESEND_API_BASE || "https://api.resend.com").trim().replace(/\/+$/, "");

export function getMailerProvider() {
  if (RESEND_API_KEY) return "resend";
  if (BREVO_API_KEY) return "brevo";
  return "unconfigured";
}

export function isMailerConfigured() {
  return getMailerProvider() !== "unconfigured";
}

function buildResetEmailContent(nickname, code) {
  const safeName = String(nickname || "社员").replace(/[<>&"]/g, "");
  const subject = `【梧桐推理游研社】密码重置验证码：${code}`;
  const text = `${safeName} 你好，\n\n你正在申请重置梧桐推理游研社账号密码，验证码为：${code}（10 分钟内有效）。\n如非本人操作，请忽略此邮件。\n\n—— 梧桐推理游研社 (wutongplay.top)`;
  const html = `
    <div style="font-family:'PingFang SC','Microsoft YaHei',sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#FAF7F2;color:#2C272B;border:1px solid #E8E0D7;border-radius:12px;">
      <h2 style="margin:0 0 12px;font-size:18px;color:#2C272B;">梧桐推理游研社 · 密码重置验证</h2>
      <p style="margin:0 0 16px;font-size:14px;color:#685F66;">${safeName} 你好，你正在通过邮箱验证码重置登录密码：</p>
      <div style="background:#FFFFFF;border:1px solid #E8E0D7;border-radius:8px;padding:16px;text-align:center;margin-bottom:16px;">
        <span style="font-family:'Cascadia Mono',Consolas,monospace;font-size:28px;font-weight:800;letter-spacing:6px;color:#D95B7A;">${code}</span>
      </div>
      <p style="margin:0;font-size:12.5px;color:#9A9098;">验证码 10 分钟内有效，请勿泄露给他人。如非本人操作，请直接忽略本邮件。</p>
    </div>
  `;
  return { subject, text, html };
}

export async function sendResetCodeEmail(toEmail, nickname, code) {
  const { subject, text, html } = buildResetEmailContent(nickname, code);

  if (RESEND_API_KEY) {
    const res = await fetch(`${RESEND_API_BASE}/emails`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from: MAIL_FROM, to: [toEmail], subject, html, text }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`邮件发送失败 (Resend HTTP ${res.status}): ${errText}`);
    }
    return { ok: true, mode: "resend" };
  }

  if (BREVO_API_KEY) {
    const emailMatch = MAIL_FROM.match(/<([^>]+)>/);
    const senderEmail = emailMatch ? emailMatch[1] : "noreply@wutongplay.top";
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": BREVO_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        sender: { name: "梧桐推理游研社", email: senderEmail },
        to: [{ email: toEmail, name: nickname || toEmail }],
        subject,
        htmlContent: html,
        textContent: text,
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`邮件发送失败 (Brevo HTTP ${res.status}): ${errText}`);
    }
    return { ok: true, mode: "brevo" };
  }

  if (process.env.RENDER || process.env.NODE_ENV === "production") {
    throw new Error("站长尚未配置邮件服务密钥 (RESEND_API_KEY)，请联系客服 support@wutongplay.top");
  }

  console.log(`[MAILER][DEV] Password reset code for ${toEmail}: ${code}`);
  return { ok: true, mode: "console_dev" };
}
