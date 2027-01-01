import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

export const items = JSON.parse(readFileSync(new URL('../config/cloudray.json',import.meta.url),'utf8'));
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const tradePattern = /^\d{10,48}$/;
const codePattern = /^CR[A-F0-9]{22}$/;
export const catalogueReady = ['P','L'].every(key => {
  const item = items[key];
  return item && /^[0-9a-f]{32}$/.test(item.plan) && /^[0-9a-f]{32}$/.test(item.variant)
    && item.cents === (key === 'P' ? 1990 : 990);
}) && items.P.variant !== items.L.variant;

export function ticket(value) {
  if (typeof value !== 'string') return null;
  const ref = value.replace(/[ -]/g,'').toUpperCase();
  if (ref.length !== 16 || [...ref].some(c => !alphabet.includes(c))) return null;
  let sum = 0;
  for (const c of ref.slice(0,15)) sum = (sum*5 + alphabet.indexOf(c)) % 32;
  return alphabet[sum] === ref[15] ? ref : null;
}

function checkoutURL(item,code) {
  const q = new URLSearchParams({
    product_type:'1', plan_id:item.plan, sku:JSON.stringify([{sku_id:item.variant,count:1}]),
    custom_order_id:code, remark:code,
  });
  return 'https://ifdian.net/order/create?' + q;
}

function matchesPayment(order,item) {
  const amount = String(order.total_amount ?? '');
  const rows = order.sku_detail;
  return String(order.status) === '2' && String(order.product_type) === '1' &&
    !order.redeem_id && order.plan_id === item.plan &&
    ['CNY','RMB'].includes(String(order.currency ?? 'CNY').toUpperCase()) &&
    /^\d{1,7}(?:\.\d{1,2})?$/.test(amount) && Math.round(Number(amount)*100) === item.cents &&
    Array.isArray(rows) && rows.length === 1 && rows[0]?.sku_id === item.variant && String(rows[0]?.count) === '1';
}

// A Cloudray sale can never grant recharge points, including via the portal's manual sync.
export function cloudrayStore(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS cloudray_orders (
      code TEXT PRIMARY KEY, ref TEXT NOT NULL, sku TEXT NOT NULL CHECK(sku IN ('P','L')),
      created INTEGER NOT NULL, trade TEXT UNIQUE, paid INTEGER, revoked INTEGER);
    CREATE INDEX IF NOT EXISTS cloudray_by_ticket ON cloudray_orders(ref,sku,created);
    CREATE UNIQUE INDEX IF NOT EXISTS cloudray_active ON cloudray_orders(ref,sku)
      WHERE paid IS NOT NULL AND revoked IS NULL;
  `);
  const active = db.prepare('SELECT 1 FROM cloudray_orders WHERE ref=? AND sku=? AND paid IS NOT NULL AND revoked IS NULL');
  const pending = db.prepare('SELECT code FROM cloudray_orders WHERE ref=? AND sku=? AND created>? AND trade IS NULL ORDER BY created DESC LIMIT 1');
  const insert = db.prepare('INSERT INTO cloudray_orders(code,ref,sku,created) VALUES(?,?,?,?)');
  const lookup = db.prepare('SELECT * FROM cloudray_orders WHERE code=?');
  const byTrade = db.prepare('SELECT * FROM cloudray_orders WHERE trade=?');
  const mark = db.prepare('UPDATE cloudray_orders SET paid=?,trade=? WHERE code=? AND trade IS NULL');
  const withdraw = db.prepare('UPDATE cloudray_orders SET revoked=? WHERE trade=? AND revoked IS NULL');
  const alreadyRecharge = db.prepare('SELECT 1 FROM recharge_orders WHERE afdian_trade_no=? LIMIT 1');
  const rows = db.prepare('SELECT ref,sku FROM cloudray_orders WHERE paid IS NOT NULL AND revoked IS NULL ORDER BY sku,ref');
  const owns = (ref,sku) => !!active.get(ref,sku);
  function start(value,sku) {
    const ref = ticket(value);
    if (!ref || (sku !== 'P' && sku !== 'L')) return {error:'invalid'};
    if (owns(ref,sku)) return {error:'owned'};
    const now = Date.now();
    const prior = pending.get(ref,sku,now-3600000);
    const code = prior?.code ?? ('CR'+randomBytes(11).toString('hex').toUpperCase());
    if (!prior) insert.run(code,ref,sku,now);
    return {code,url:checkoutURL(items[sku],code)};
  }
  function related(order) {
    return Object.values(items).some(i=>i.plan===order?.plan_id)
      || codePattern.test(String(order?.custom_order_id || '').trim())
      || codePattern.test(String(order?.remark || '').trim())
      || !!byTrade.get(String(order?.out_trade_no||''));
  }
  // Call only after an authenticated query using the portal's Afdian credentials.
  function settle(order) {
    const trade = String(order?.out_trade_no ?? '');
    if (!tradePattern.test(trade)) return {ok:false};
    const existing = byTrade.get(trade);
    if (existing) {
      if (existing.revoked) return {ok:false};
      if (String(order.status)==='2') return {ok:true,alreadyFulfilled:true};
      if (/^\d+$/.test(String(order.status))) {
        withdraw.run(Date.now(),trade);
        return {ok:false,revoked:true};
      }
      return {ok:false};
    }
    const id = String(order.custom_order_id || '').trim();
    const note = String(order.remark || '').trim();
    const code = id || note;
    if (!codePattern.test(code) || (id && note && note !== id)) return {ok:false};
    const row = lookup.get(code);
    if (!row || row.trade || owns(row.ref,row.sku) || alreadyRecharge.get(trade)
        || !matchesPayment(order,items[row.sku])) return {ok:false};
    if (mark.run(Date.now(),trade,code).changes !== 1) return {ok:false};
    return {ok:true,fulfilled:true};
  }
  function feed() {
    return 'CR2\n' + rows.all().map(row=>row.sku+' '+row.ref+'\n').join('') + 'END\n';
  }
  return {start,related,settle,feed};
}

const attempts = new Map();
export function allowCloudrayRequest(req) {
  const now = Date.now();
  const source = String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for']?.split(',').at(-1) || req.socket.remoteAddress || '').trim();
  if (attempts.size>4096) for (const [ip,r] of attempts) if (r.until<=now) attempts.delete(ip);
  const old = attempts.get(source);
  if (!old || old.until<=now) {
    if (attempts.size>=8192) return false;
    attempts.set(source,{count:1,until:now+60000});
    return true;
  }
  return ++old.count <= 25;
}
