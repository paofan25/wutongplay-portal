// Season One. Only settle orders re-fetched from Afdian by the merchant.
export const plan = 'de808eaa067711f294e652540083324c';
export const price = 3000;
export function ticket(v) {
  if (typeof v !== 'string') return null;
  const id = v.trim().toUpperCase().replace(/[ 　]/g, '-');
  return /^AL(?:[1-9]\d{3}){3}$/.test(id) || /^AL(?:-[1-9]\d{3}){3}$/.test(id)
    ? id.replaceAll('-', '') : null;
}
export function amberStore(db) {
  db.exec('CREATE TABLE IF NOT EXISTS amberlake_s01 (trade TEXT PRIMARY KEY, ref TEXT NOT NULL, paid INTEGER NOT NULL, revoked INTEGER); CREATE INDEX IF NOT EXISTS amberlake_ref ON amberlake_s01(ref,revoked)');
  const byTrade = db.prepare('SELECT ref,revoked FROM amberlake_s01 WHERE trade=?');
  const insert = db.prepare('INSERT INTO amberlake_s01(trade,ref,paid) VALUES(?,?,?)');
  const revoke = db.prepare('UPDATE amberlake_s01 SET revoked=? WHERE trade=? AND revoked IS NULL');
  const other = db.prepare('SELECT 1 FROM recharge_orders WHERE afdian_trade_no=? UNION ALL SELECT 1 FROM cloudray_orders WHERE trade=? LIMIT 1');
  const list = db.prepare('SELECT DISTINCT ref FROM amberlake_s01 WHERE revoked IS NULL ORDER BY ref');
  const active = db.prepare('SELECT 1 FROM amberlake_s01 WHERE ref=? AND revoked IS NULL');
  const owns = ref => !!active.get(ref);
  const related = o => o?.plan_id === plan || !!ticket(o?.remark) ||
    (/^\d{10,48}$/.test(String(o?.out_trade_no)) && !!byTrade.get(String(o.out_trade_no)));
  function settle(o) {
    const trade = String(o?.out_trade_no ?? '');
    if (!/^\d{10,48}$/.test(trade)) return {ok:false};
    const previous = byTrade.get(trade);
    if (previous?.revoked) return {ok:false};
    if (previous && /^\d+$/.test(String(o.status)) && String(o.status)!=='2') {
      revoke.run(Date.now(),trade);
      return {ok:false,revoked:true};
    }
    const ref=ticket(o.remark);
    if (!ref || o.plan_id!==plan || String(o.status)!=='2' || String(o.product_type)!=='1' ||
        !/^30(?:\.0{1,2})?$/.test(String(o.total_amount)) || o.redeem_id ||
        !['CNY','RMB'].includes(String(o.currency ?? 'CNY').toUpperCase()) ||
        !Array.isArray(o.sku_detail) || o.sku_detail.length!==1 ||
        String(o.sku_detail[0]?.count)!=='1' || other.get(trade,trade)) return {ok:false};
    if (previous) return previous.ref===ref ? {ok:true,alreadyFulfilled:true} : {ok:false};
    insert.run(trade,ref,Date.now());
    return {ok:true,fulfilled:true};
  }
  function feed() {
    return 'AMBER-S01-30-V1\n'+list.all().map(row=>row.ref+'\n').join('')+'END\n';
  }
  return {related,settle,feed,owns};
}
