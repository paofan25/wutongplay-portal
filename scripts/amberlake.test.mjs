import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {amberStore,plan,ticket} from '../src/amberlake.mjs';
import {cloudrayStore} from '../src/cloudray.mjs';
const ref='AL123456789012';
const sample={plan_id:plan,remark:'AL-1234-5678-9012',out_trade_no:'202701021234567890',status:2,product_type:1,sku_detail:[{count:1}],total_amount:'30.00'};
function setup(){
 const db=new DatabaseSync(':memory:');
 db.exec('CREATE TABLE recharge_orders(afdian_trade_no TEXT)');
 const cloud=cloudrayStore(db);
 return {store:amberStore(db),db,cloud};
}
test('single pass only, exact feed, no side effects',()=>{
 const {store,cloud}=setup();
 assert.equal(ticket('al-1234-5678-9012'),ref);
 assert.equal(ticket('AL-1234-5678-90123'),null);
 assert.equal(ticket('AL 1234 5678 9012'),ref);
 assert.equal(ticket('AL 1234 5678 9012 extra'),null);
 assert.ok(store.related(sample));
 assert.ok(store.settle(sample).fulfilled);
 assert.ok(store.settle(sample).alreadyFulfilled);
 assert.ok(!store.settle({...sample,remark:'AL123456789013'}).ok);
 assert.equal(store.feed(),'AMBER-S01-30-V1\n'+ref+'\nEND\n');
 assert.equal(cloud.feed(),'CR2\nEND\n');
 assert.ok(store.settle({...sample,status:3}).revoked);
 assert.ok(!store.owns(ref));
 assert.ok(!store.settle(sample).ok);
});
for(const [key,v] of Object.entries({total_amount:'29.99',currency:'USD',product_type:0,status:1,remark:'bad',plan_id:'other',sku_detail:[{count:2}],redeem_id:'gift',out_trade_no:''})){
 test('reject '+key,()=>assert.ok(!setup().store.settle({...sample,[key]:v}).ok));
}
test('recharge exclusion',()=>{
 const {db,store}=setup();
 db.prepare('INSERT INTO recharge_orders VALUES(?)').run(sample.out_trade_no);
 assert.ok(!store.settle(sample).ok);
});
