const $=id=>document.getElementById(id);
const nodes=[...document.querySelectorAll('[data-t]')];
const labels={
 zh:{...Object.fromEntries(nodes.map(n=>[n.dataset.t,n.textContent])),
 invalid:'请核对 16 位票号和所选商品。',owned:'此票号已拥有该权益，请回地图刷新。',closed:'当前暂停销售，请稍后再来。',order:'尚未匹配成功。请核对爱发电订单号和留言，勿重复付款。',unavailable:'暂时无法确认。请稍后重试，已付款请勿重复购买。',limit:'操作频繁，请稍后再试。',ok:'已确认付款，请用原账号回地图刷新订单。',wait:'正在核对…'},
 en:{back:'Wutong Play · Worlds',name:'Cloudray Haven',welcome:'Last ferry cancelled. We left the lights on.',title:'Passenger desk',reference:'Pass ID',hint:'Enter the 16 characters shown at the in-world desk. Check your VRChat account.',
 pass:'Star Pass',show:'Host Star Mail and Lantern Tide. Shared cooldown of 180 seconds.',lamp:'Lantern Case',shade:'Unlock three table lamp styles visible to friends.',terms:'One-time payment in CNY. Permanent in this PC world only. Requires external URLs. Anonymous IDs and item codes are public. Resetting world data can break the link.',review:'Review order',help:'Paid but still locked?',orderNo:'Afdian order number',verify:'Check payment',support:'Keep your order number and contact the creator for help.',
 confirm:'Confirm on Afdian',copy:'Keep this code in the Afdian order note. If the note is empty, paste the whole code there.',caution:'Check the item, quantity (1) and total. Stop if details differ or you cannot keep the code. Direct donations grant no items.',pay:'Pay on Afdian ↗',after:'Refresh at the desk after payment. If necessary, check the order below instead of paying again.',edit:'← Edit order',
 invalid:'Check your pass ID and selection.',owned:'Already owned. Refresh at the desk.',closed:'Sales are paused.',order:'No matching payment yet. Check the order number and note. Do not pay again.',unavailable:'Cannot confirm right now. Try again later. Do not pay twice.',limit:'Please wait a minute before trying again.',ok:'Verified. Refresh at the desk with your original account.',wait:'Checking…'},
 ja:{back:'梧桐 Play · ワールド',name:'雲エイの宿',welcome:'今夜は欠航。灯りはそのまま。',title:'旅客カウンター',reference:'乗船番号',hint:'ワールドの窓口にある16桁の番号を入力してください。VRChat アカウントをご確認ください。',
 pass:'星河乗船券',show:'星の便りと灯りの港を開催。全員共通で180秒間隔。',lamp:'旅人の灯箱',shade:'仲間にも見える卓上ランプ3種類。',terms:'人民元での買い切り。本ワールドのPC版限定。外部URLの許可が必要です。匿名番号と特典コードは公開されます。ワールドデータを初期化すると連携が失われる場合があります。',review:'注文内容を確認',help:'決済後も使えない場合',orderNo:'愛発電の注文番号',verify:'決済を再確認',support:'注文番号を控えて作者にお問い合わせください。',
 confirm:'愛発電の注文を確認',copy:'愛発電の備考欄にこの識別コードを残してください。空欄の場合はすべてコピーして貼り付けてください。',caution:'商品・数量1・金額を確認し、相違がある場合やコードを残せない場合は支払わないでください。通常の支援に特典は付きません。',pay:'愛発電で支払う ↗',after:'決済後に窓口で更新してください。未反映の場合は下記から確認し、再度支払わないでください。',edit:'← 注文を修正',
 invalid:'乗船番号と商品をご確認ください。',owned:'購入済みです。窓口で更新してください。',closed:'販売を休止しています。',order:'未確認です。注文番号と備考欄を確認し、再度支払わないでください。',unavailable:'現在確認できません。時間をおいて再確認してください。',limit:'しばらく待ってからお試しください。',ok:'入金確認済み。元のアカウントで窓口に戻り更新してください。',wait:'確認中…'}
};
let lang='zh',message='',chosen='';
function note(key){
  message=key;
  $('result').textContent=key ? labels[lang][key] || labels[lang].unavailable : '';
}
function language(key){
  lang=['zh','en','ja'].includes(key)?key:'zh';
  document.documentElement.lang=lang==='zh'?'zh-Hans':lang;
  document.title=labels[lang].name+' · '+labels[lang].title+' | Wutong Play';
  for(const n of nodes)n.textContent=labels[lang][n.dataset.t];
  for(const n of document.querySelectorAll('nav button'))n.setAttribute('aria-pressed',String(n.lang===lang));
  if(chosen)$('title').textContent=labels[lang][chosen];
  note(message);
}
for(const btn of document.querySelectorAll('nav button'))btn.onclick=()=>language(btn.lang);
language(new URLSearchParams(location.search).get('lang')||navigator.language.split('-')[0]);
async function call(route,params){
  const r=await fetch('/api/cloudray/'+route,params?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(params)}:{cache:'no-store'});
  const data=await r.json();
  if(!r.ok)throw new Error(data.error || 'unavailable');
  return data;
}
$('sale').onsubmit=async e=>{
  e.preventDefault();
  const sku=new FormData(e.target).get('sku');
  const ref=$('ref').value.toUpperCase().replace(/[ -]/g,'');
  $('start').disabled=true;
  note('wait');
  try{
    const {url,code}=await call('start',{sku,ref});
    const destination=new URL(url);
    if(destination.origin!=='https://ifdian.net'||destination.pathname!=='/order/create')throw new Error('unavailable');
    chosen=sku==='P'?'pass':'lamp';
    $('title').textContent=labels[lang][chosen];
    $('price').textContent=sku==='P'?'CNY ¥19.90':'CNY ¥9.90';
    $('ticket').textContent=ref.match(/.{4}/g).join(' ');
    $('code').textContent=code;
    $('pay').href=url;
    $('choose').hidden=true;
    $('confirm').hidden=false;
    note('');
    $('confirm').scrollIntoView({block:'nearest'});
  }catch(err){note(err.message);}
  finally{$('start').disabled=false;}
};
$('edit').onclick=()=>{
  $('confirm').hidden=true;
  $('choose').hidden=false;
  $('pay').removeAttribute('href');
  $('ref').focus();
  note('');
};
$('query').onsubmit=async e=>{
  e.preventDefault();
  const button=e.target.querySelector('button');
  button.disabled=true;
  note('wait');
  try{
    await call('verify',{number:$('number').value.trim()});
    note('ok');
    $('help').open=false;
    $('confirm').hidden=true;
    $('choose').hidden=false;
    $('pay').removeAttribute('href');
  }catch(err){note(err.message);}
  finally{button.disabled=false;}
};
call('catalog').then(c=>{
  if(c.open && c.currency==='CNY' && c.prices.P===1990 && c.prices.L===990)$('start').disabled=false;
  else note('closed');
}).catch(()=>note('unavailable'));
