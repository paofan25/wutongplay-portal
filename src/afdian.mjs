import crypto from "node:crypto";

function normalizeCreatorSlug(raw) {
  let s = String(raw || "").trim();
  if (!s) return "";
  s = s.replace(/^https?:\/\/(www\.)?(afdian|ifdian)\.(com|net)\/a\//i, "");
  s = s.replace(/^\/?a\//i, "");
  return s.replace(/\/+.*$/, "").trim();
}

export function getAfdianConfig(siteCfg = {}) {
  const userId = (process.env.AFDIAN_USER_ID || "").trim();
  const token = (process.env.AFDIAN_TOKEN || "").trim();
  const webhookSecret = (process.env.AFDIAN_WEBHOOK_SECRET || "").trim();
  const creatorSlug = normalizeCreatorSlug(process.env.AFDIAN_CREATOR_SLUG || siteCfg?.afdian?.creatorSlug || "");
  const planId = (process.env.AFDIAN_PLAN_ID || siteCfg?.afdian?.planId || "").trim();
  return { userId, token, webhookSecret, creatorSlug, planId };
}

export function getAfdianStatus(siteCfg = {}) {
  const cfg = getAfdianConfig(siteCfg);
  return {
    configured: Boolean(cfg.userId && cfg.token),
    hasPayLink: Boolean(cfg.creatorSlug || cfg.planId),
    creatorSlug: cfg.creatorSlug,
    planId: cfg.planId,
    webhookUrl: "https://wutongplay.top/api/webhooks/afdian",
  };
}

export function signAfdianParams(userId, token, paramsObj, ts) {
  const paramsStr = JSON.stringify(paramsObj || {});
  const raw = `${token}params${paramsStr}ts${ts}user_id${userId}`;
  const sign = crypto.createHash("md5").update(raw, "utf8").digest("hex");
  return { user_id: userId, params: paramsStr, ts, sign };
}

export async function queryAfdianOrders({ out_trade_no = "", page = 1, siteCfg = {} } = {}) {
  const { userId, token } = getAfdianConfig(siteCfg);
  if (!userId || !token) {
    throw new Error("未配置 AFDIAN_USER_ID 或 AFDIAN_TOKEN");
  }
  const ts = Math.floor(Date.now() / 1000);
  const paramsObj = out_trade_no ? { out_trade_no: String(out_trade_no).trim() } : { page: Number(page) || 1 };
  const payload = signAfdianParams(userId, token, paramsObj, ts);
  const res = await fetch("https://ifdian.net/api/open/query-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || Number(json.ec) !== 200) {
    throw new Error(json.em || `爱发电查询失败 (HTTP ${res.status})`);
  }
  return Array.isArray(json?.data?.list) ? json.data.list : [];
}

export function buildAfdianPayUrl({ orderNo, creatorSlug, planId }) {
  if (planId) {
    return `https://ifdian.net/order/create?product_type=0&plan_id=${encodeURIComponent(planId)}&custom_order_id=${encodeURIComponent(orderNo)}&remark=${encodeURIComponent(orderNo)}`;
  }
  if (creatorSlug) {
    return `https://ifdian.net/a/${encodeURIComponent(creatorSlug)}?custom_order_id=${encodeURIComponent(orderNo)}`;
  }
  return "";
}

export function extractLocalOrderNo(afdianOrder) {
  const c1 = String(afdianOrder?.custom_order_id || "").trim();
  const m1 = c1.match(/\b(WT\d{8,14})\b/i);
  if (m1) return m1[1].toUpperCase();
  const c2 = String(afdianOrder?.remark || "").trim();
  const m2 = c2.match(/\b(WT\d{8,14})\b/i);
  if (m2) return m2[1].toUpperCase();
  return "";
}
