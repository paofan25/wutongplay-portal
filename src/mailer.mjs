const RESEND_API_KEY = (process.env.RESEND_API_KEY || "").trim();
const BREVO_API_KEY = (process.env.BREVO_API_KEY || "").trim();
const MAIL_FROM = (process.env.MAIL_FROM || "梧桐游研社 <noreply@wutongplay.top>").trim();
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
  const subject = `【梧桐游研社】密码重置验证码：${code}`;
  const text = `${safeName} 你好，\n\n你正在申请重置梧桐游研社账号密码，验证码为：${code}（10 分钟内有效）。\n如非本人操作，请忽略此邮件。\n\n—— 梧桐游研社 (wutongplay.top)`;
  const html = `
    <div style="font-family:'PingFang SC','Microsoft YaHei',sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#FAF7F2;color:#2C272B;border:1px solid #E8E0D7;border-radius:12px;">
      <h2 style="margin:0 0 12px;font-size:18px;color:#2C272B;">梧桐游研社 · 密码重置验证</h2>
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
        sender: { name: "梧桐游研社", email: senderEmail },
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

export async function sendFeedbackEmail({ toEmails = [], category = "网站报错", name = "访客", replyEmail = "", message = "", pageUrl = "", screenshotUrl = "", errorLog = "" }) {
  const recipients = [...new Set((toEmails || []).map((e) => String(e || "").trim()).filter((e) => e.includes("@")))];
  if (!recipients.length) return { ok: false, error: "no_recipients" };
  const escH = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const subject = `【梧桐游研社 · 反馈/报错】${category} - 来自 ${name}`;
  const text = [
    `分类：${category}`,
    `提交人：${name}${replyEmail ? ` (${replyEmail})` : ""}`,
    pageUrl ? `页面：${pageUrl}` : "",
    `\n内容：\n${message}`,
    screenshotUrl ? `\n截图：${screenshotUrl}` : "",
    errorLog ? `\n报错日志：\n${errorLog}` : "",
  ].filter(Boolean).join("\n");
  const html = `
    <div style="font-family:'PingFang SC','Microsoft YaHei',sans-serif;max-width:560px;margin:0 auto;padding:20px;background:#FAF7F2;color:#2C272B;border:1px solid #E8E0D7;border-radius:12px;">
      <h2 style="margin:0 0 10px;font-size:17px;color:#D95B7A;">梧桐游研社 · 收到新反馈/报错</h2>
      <div style="font-size:13px;color:#685F66;margin-bottom:12px;">
        <div><strong>分类：</strong>${escH(category)}</div>
        <div><strong>提交人：</strong>${escH(name)}${replyEmail ? ` (${escH(replyEmail)})` : ""}</div>
        ${pageUrl ? `<div><strong>页面：</strong>${escH(pageUrl)}</div>` : ""}
      </div>
      <div style="background:#FFFFFF;border:1px solid #E8E0D7;border-radius:8px;padding:14px;font-size:14px;white-space:pre-wrap;margin-bottom:12px;">${escH(message)}</div>
      ${screenshotUrl ? `<div style="margin-bottom:10px;font-size:13px;"><strong>截图：</strong><a href="${escH(screenshotUrl)}">${escH(screenshotUrl)}</a></div>` : ""}
      ${errorLog ? `<div style="background:#17171A;color:#F87171;padding:10px;border-radius:6px;font-family:monospace;font-size:12px;white-space:pre-wrap;">${escH(errorLog)}</div>` : ""}
    </div>
  `;

  if (RESEND_API_KEY) {
    const res = await fetch(`${RESEND_API_BASE}/emails`, {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: MAIL_FROM, to: recipients, subject, html, text }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return { ok: false, error: `Resend HTTP ${res.status}: ${errText}` };
    }
    return { ok: true, sentTo: recipients };
  }
  if (BREVO_API_KEY) {
    const emailMatch = MAIL_FROM.match(/<([^>]+)>/);
    const senderEmail = emailMatch ? emailMatch[1] : "noreply@wutongplay.top";
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": BREVO_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ sender: { name: "梧桐游研社", email: senderEmail }, to: recipients.map((e) => ({ email: e })), subject, htmlContent: html, textContent: text }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return { ok: false, error: `Brevo HTTP ${res.status}: ${errText}` };
    }
    return { ok: true, sentTo: recipients };
  }
  return { ok: false, error: "mailer_unconfigured" };
}


export async function sendRecallEmail({ toEmail, nickname, title, body, link = "/" }) {
  const to = String(toEmail || "").trim();
  if (!to || !to.includes("@")) return { ok: false, reason: "invalid_email" };
  const escH = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const safeName = escH(nickname || "社员");
  const safeTitle = escH(title || "你有新的社区动态");
  const safeBody = escH(body || "快回梧桐游研社看看吧~");
  const ctaUrl = `https://wutongplay.top${String(link || "/").startsWith("/") ? link : "/"}`;
  const subject = `【梧桐游研社】${String(title || "你有新消息").slice(0, 80)}`;
  const text = `${safeName} 你好，\n\n${title}\n${body || ""}\n\n点击查看：${ctaUrl}\n\n（可在个人主页 -> 装扮与设置中关闭离线邮件提醒）`;
  const html = `
    <div style="font-family:'PingFang SC','Microsoft YaHei',sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#FAF7F2;color:#2C272B;border:1px solid #E8E0D7;border-radius:12px;">
      <h2 style="margin:0 0 10px;font-size:18px;color:#D95B7A;">梧桐游研社 · 离线动态提醒</h2>
      <p style="margin:0 0 12px;font-size:14px;color:#685F66;">${safeName} 你好，你离线期间有新的互动：</p>
      <div style="background:#FFFFFF;border:1px solid #E8E0D7;border-radius:10px;padding:16px;margin-bottom:16px;">
        <div style="font-weight:700;font-size:15px;color:#2C272B;margin-bottom:6px;">${safeTitle}</div>
        <div style="font-size:13.5px;color:#685F66;line-height:1.6;">${safeBody}</div>
      </div>
      <a href="${escH(ctaUrl)}" style="display:inline-block;padding:10px 20px;background:#D95B7A;color:#FFFFFF;text-decoration:none;border-radius:8px;font-weight:700;font-size:14px;">立即前往查看 →</a>
      <p style="margin:16px 0 0;font-size:11.5px;color:#9A9098;">每小时最多发送 1 封提醒；如需退订，请前往「个人主页 → 装扮与设置」关闭离线邮件提醒。</p>
    </div>
  `;

  if (RESEND_API_KEY) {
    const res = await fetch(`${RESEND_API_BASE}/emails`, {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: MAIL_FROM, to: [to], subject, html, text }),
    });
    return { ok: res.ok, mode: "resend", status: res.status };
  }
  if (BREVO_API_KEY) {
    const emailMatch = MAIL_FROM.match(/<([^>]+)>/);
    const senderEmail = emailMatch ? emailMatch[1] : "noreply@wutongplay.top";
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": BREVO_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ sender: { name: "梧桐游研社", email: senderEmail }, to: [{ email: to, name: safeName }], subject, htmlContent: html, textContent: text }),
    });
    return { ok: res.ok, mode: "brevo", status: res.status };
  }
  return { ok: false, reason: "unconfigured" };
}
