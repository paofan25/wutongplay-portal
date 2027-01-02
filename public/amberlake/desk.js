'use strict';
const $=id=>document.getElementById(id);
const strings={
 name:'第一季 · 单人通票|第一季 · 單人通票|Season 1 · One reader|第1期・1名用通し券|시즌 1 · 1인 이용권',
 scope:'一次购买，从摩天轮登舱读到第十五章，含重读。需能进入对应 VRChat 世界。|一次購買，從摩天輪登艙讀到第十五章，含重讀。需能進入對應 VRChat 世界。|One purchase, from boarding the Ferris wheel through EP 15, including replays. You need access to the VRChat world.|観覧車への乗車から第15章まで。再読可。対象のVRChatワールドに入れる方のみご購入ください。|한 번 구매로 관람차 탑승부터 15장까지 다시 읽을 수 있습니다. 해당 VRChat 월드 입장 권한이 필요합니다.',
 label:'输入游戏检票口显示的个人票号|輸入遊戲驗票口顯示的個人票號|Enter the ID shown at the in-world ticket desk|ゲームの改札に表示された番号|게임 속 개찰구에 표시된 번호',
 guide:'请逐位核对。购买 1 件，在爱发电订单留言中只粘贴票号。没有留言栏请勿付款。|請逐位核對。購買 1 件，在愛發電訂單留言中只貼上票號。沒有留言欄請勿付款。|Check every digit. Buy one item. Paste only your ID in the Afdian order note. If the note field is missing, do not pay.|番号を確認し、1点のみ購入。愛発電の注文メモに番号だけを貼り付けてください。メモ欄がなければ支払わないでください。|번호를 확인하고 한 개만 구매하세요. 주문 메모에 번호만 붙여 넣으세요. 메모란이 없으면 결제하지 마세요.',
 check:'核对票号|核對票號|Check ticket ID|番号を確認|번호 확인',
 copy:'复制票号|複製票號|Copy ID|番号をコピー|번호 복사',
 buy:'前往爱发电购买 ¥30|前往愛發電購買 ¥30|Buy on Afdian · CNY 30|愛発電で購入・30元|아이파뎬에서 구매 · 30위안',
 paid:'已付款但未解锁？请补查，勿重复购买|已付款但未解鎖？請補查，勿重複購買|Paid but locked? Recheck instead of paying twice|支払済みの場合は再購入せず照会してください|결제 후 잠겼다면 재구매 대신 조회하세요',
 ol:'爱发电订单号（上方也需要填写票号）|愛發電訂單號（上方也需要填寫票號）|Afdian order number and ticket ID above|注文番号（上のチケット番号も必要）|주문 번호 (위의 이용권 번호도 입력)',
 verify:'补查订单|補查訂單|Recheck payment|注文を照会|주문 조회',
 info:'付款后回游戏点「验票」。需允许读取 wutongplay.top，匿名票号将写入公开验票表。保留订单号，勿清除世界存档。|付款後回遊戲點「驗票」。需允許讀取 wutongplay.top，匿名票號將寫入公開驗票表。保留訂單號，勿清除世界存檔。|After paying, verify in-world. Requires access to wutongplay.top. Anonymous IDs appear in the public pass list. Keep the receipt and your world save.|決済後、ゲーム内で確認。wutongplay.top の読み込みが必要です。匿名番号は公開リストに載ります。注文番号とセーブを保管してください。|결제 후 게임에서 확인하세요. wutongplay.top 접근이 필요합니다. 익명 번호가 공개 목록에 표시됩니다. 주문 번호와 월드 저장 데이터를 보관하세요.',
 invalid:'请核对票号格式|請核對票號格式|Check ID format|番号を確認してください|번호 형식을 확인하세요',
 ok:'已购票，请回游戏验票|已購票，請回遊戲驗票|Paid. Verify in-world.|購入済み。ゲーム内で確認してください|구매 완료. 게임에서 확인하세요',
 unavailable:'暂时无法查询，请稍后再试，勿重复付款|暫時無法查詢，請稍後再試，勿重複付款|Unavailable. Retry later. Do not pay again.|後で再試行してください。再購入不要です|나중에 다시 시도하세요. 중복 결제하지 마세요',
 order:'未匹配，请检查票号和订单号，勿重复付款|未匹配，請檢查票號和訂單號，勿重複付款|Check both numbers. Do not pay twice.|番号が一致しません。再購入しないでください|번호를 확인하세요. 다시 결제하지 마세요',
 copied:'已复制，请粘贴至订单留言|已複製，請貼至訂單留言|Copied. Paste in the order note.|注文メモに貼り付けてください|복사 완료. 주문 메모에 붙여 넣으세요'
};
strings.scanned='????????????????|????????????????|Ticket ID scanned. Check it against the game.|??????????????????????|??? ??? ?? ??? ?????';
const locales=['zh-Hans','zh-Hant','en','ja','ko'];
const tag=navigator.language.toLowerCase();
$('lang').selectedIndex=/^zh-(tw|hk|mo|hant)/.test(tag)?1:tag.startsWith('zh')?0:tag.startsWith('ja')?3:tag.startsWith('ko')?4:2;
const tr=k=>strings[k].split('|')[$('lang').selectedIndex];
let revision=0;
function clear(){revision++;$('check').hidden=false;$('ready').hidden=true;$('buy').removeAttribute('href');$('feedback').textContent=$('result').textContent='';}
function locale(){clear();document.documentElement.lang=locales[$('lang').selectedIndex];for(const key in strings)if($(key))$(key).textContent=tr(key);}
$('lang').onchange=()=>{locale();if($('ref').value===scanned && scanned)loadTicket();};
$('ref').oninput=()=>{clear();$('label').textContent=tr('label');};
locale();
async function request(verify){
 clear();const current=revision;
 const out=$(verify?'feedback':'result'), btn=$(verify?'verify':'check');
 btn.disabled=true;
 try{
  const response=await fetch('/api/amberlake/'+(verify?'verify':'start'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ref:$('ref').value,number:verify?$('order').value:undefined})});
  const data=await response.json();if(revision!==current)return;
  if(!response.ok){out.textContent=tr(['invalid','order'].includes(data.error)?data.error:'unavailable');return;}
  if(data.owned){out.textContent=tr('ok');return;}
  if(!verify && data.url==='https://ifdian.net/item/de808eaa067711f294e652540083324c'){
    $('code').textContent=data.ref;$('buy').href=data.url;$('ready').hidden=false;$('check').hidden=true;
  }
 }catch{if(revision===current)out.textContent=tr('unavailable');}finally{btn.disabled=false;}
}
$('check').disabled=false;$('check').onclick=()=>request(false);$('verify').onclick=()=>request(true);
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText($('code').textContent);$('result').textContent=tr('copied');}catch{const range=document.createRange();range.selectNodeContents($('code'));getSelection().removeAllRanges();getSelection().addRange(range);}};

let scanned='';
function loadTicket(){
 const id=location.hash.slice(1);
 scanned=/^AL(?:[1-9]\d{3}){3}$/.test(id)?id:'';
 $('ref').value=scanned;
 $('label').textContent=tr(scanned?'scanned':'label');
 clear();
 if(scanned)request(false);
}
window.addEventListener('hashchange',loadTicket);
loadTicket();
