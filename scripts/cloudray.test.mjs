import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { cloudrayStore, catalogueReady, items, ticket } from '../src/cloudray.mjs';

function fixture(sku='P') {
  const db=new DatabaseSync(':memory:');
  db.exec('CREATE TABLE recharge_orders(afdian_trade_no TEXT)');
  const store=cloudrayStore(db);
  const ref='A'.repeat(16);
  const {code,url}=store.start(ref,sku);
  const row={out_trade_no:'202701021234567890',status:2,product_type:1,plan_id:items[sku].plan,
    sku_detail:[{sku_id:items[sku].variant,count:1}],total_amount:sku==='P'?'19.90':'9.90',remark:code};
  return {store,db,ref,row,code,url};
}
test('VRC checksum and prices',()=>{
  assert.ok(catalogueReady);
  assert.equal(ticket('AAAA AAAA AAAA AAAA'),'A'.repeat(16));
  assert.equal(ticket('AAAAAAAAAAAAAAAB'),null);
  assert.equal(ticket('0'.repeat(16)),null);
});
for(const sku of ['P','L'])test('purchase and recheck '+sku,()=>{
  const {store,db,ref,row,code,url}=fixture(sku);
  const target=new URL(url);
  assert.equal(target.origin,'https://ifdian.net');
  assert.equal(target.searchParams.get('plan_id'),items[sku].plan);
  assert.equal(target.searchParams.get('custom_order_id'),code);
  assert.deepEqual(JSON.parse(target.searchParams.get('sku')),row.sku_detail);
  assert.equal(store.start(ref,sku).url,url);
  assert.ok(store.related(row));
  assert.ok(store.settle(row).fulfilled);
  assert.ok(store.settle(row).alreadyFulfilled);
  assert.equal(store.start(ref,sku).error,'owned');
  assert.equal(store.feed(),'CR2\n'+sku+' '+ref+'\nEND\n');
  assert.ok(store.settle({...row,status:3}).revoked);
  assert.equal(store.feed(),'CR2\nEND\n');
  assert.equal(store.settle(row).ok,false);
  assert.notEqual(store.start(ref,sku).code,code);
  db.close();
});
test('portal order separation and custom_order_id fallback',()=>{
  const {store,row,code,db}=fixture();
  assert.equal(store.related({remark:'WT202701021234',out_trade_no:row.out_trade_no}),false);
  db.prepare('INSERT INTO recharge_orders VALUES(?)').run(row.out_trade_no);
  assert.equal(store.settle(row).ok,false);
  assert.ok(store.settle({...row,out_trade_no:'202701021234567891',remark:'',custom_order_id:code}).fulfilled);
  db.close();
});
for(const [k,v] of Object.entries({status:1,product_type:0,plan_id:items.L.plan,redeem_id:'coupon',currency:'USD',total_amount:'19.89',custom_order_id:'wrong',remark:'WT202701021234',sku_detail:[{sku_id:items.P.variant,count:2}]})){
  test('reject '+k,()=>{
    const {store,row,db}=fixture();
    assert.equal(store.settle({...row,[k]:v}).ok,false);
    assert.equal(store.feed(),'CR2\nEND\n');
    db.close();
  });
}
