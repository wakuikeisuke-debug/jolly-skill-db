(()=>{
'use strict';
const VERSION='jolly-card-delta-detail-v1';
const BASE=location.origin,WAIT=420;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const clean=s=>String(s??'').replace(/\s+/g,' ').trim();
const el=(tag,style,text='')=>{const n=document.createElement(tag);if(style)n.style.cssText=style;n.textContent=text;return n};
const css='position:fixed;z-index:2147483647;inset:6px;background:#111827;color:#f9fafb;padding:13px;border:1px solid #64748b;border-radius:14px;font:14px/1.45 -apple-system,BlinkMacSystemFont,sans-serif;max-height:95vh;overflow:auto;box-shadow:0 4px 24px #0008;';
document.getElementById('jolly-card-delta-detail')?.remove();
const box=el('div',css);box.id='jolly-card-delta-detail';
const title=el('div','font-size:17px;font-weight:800;margin-bottom:8px','JOLLY 差分カード詳細収集 v1');
const note=el('div','padding:9px;background:#1f2937;border-radius:9px;margin-bottom:9px','現在のマスターJSONと、今回のカード一覧JSONを読み込みます。未登録カードだけを公式ページから取得します。所有情報は収集しません。');
const fileLabel=el('label','display:block;margin:8px 0;font-weight:700','1) ファイルを選択（現行マスターJSON＋カード一覧JSON。複数選択可）');
const files=el('input','display:block;width:100%;padding:8px;background:#fff;color:#111;border-radius:8px');files.type='file';files.accept='.json,application/json';files.multiple=true;
const summary=el('div','margin:9px 0;padding:8px;background:#0f172a;border-radius:8px','ファイル未選択');
const progress=el('div','height:8px;background:#475569;border-radius:8px;margin:8px 0');const bar=el('div','height:8px;width:0;background:#34d399;border-radius:8px');progress.appendChild(bar);
const logBox=el('pre','white-space:pre-wrap;overflow:auto;max-height:35vh;background:#030712;padding:9px;border-radius:8px;font-size:12px','');
const buttons=el('div','display:flex;flex-wrap:wrap;gap:8px;margin:8px 0');
function button(label,fn){const b=el('button','padding:10px;border:0;border-radius:9px;background:#e5e7eb;color:#111827;font-weight:800',label);b.onclick=fn;buttons.appendChild(b);return b}
box.append(title,note,fileLabel,files,summary,progress,buttons,logBox);document.body.appendChild(box);
let baseline=null,catalogRows=[],delta=[],running=false;
function log(s){logBox.textContent+=s+'\n';logBox.scrollTop=logBox.scrollHeight}
function extractCards(d){if(Array.isArray(d?.cards))return d.cards;if(d?.mode==='cards'&&Array.isArray(d?.records))return d.records;return null}
async function loadFiles(){baseline=null;catalogRows=[];for(const f of files.files){try{const d=JSON.parse(await f.text());const cards=extractCards(d);if(!cards){log('対象外: '+f.name);continue}if(d.mode==='cards'||f.name.includes('catalog')){catalogRows.push(...cards);log('カード一覧: '+f.name+' / '+cards.length+'件')}else if(!baseline){baseline=cards;log('現行マスター: '+f.name+' / '+cards.length+'件')}else{log('複数のマスターが選択されています。最初のマスターを使用: '+f.name)}}catch(e){log('JSON読込失敗: '+f.name+' / '+e)}}
if(!baseline)throw Error('現行マスターJSON（cards配列あり）が必要です');if(!catalogRows.length)throw Error('カード一覧JSON（mode=cards、records配列あり）が必要です');
const known=new Set(baseline.map(c=>String(c.card_no)));const byNo=new Map();for(const c of catalogRows){const no=String(c.card_no||'');if(/^\d+$/.test(no)&&!known.has(no)){if(!byNo.has(no))byNo.set(no,c);else if(byNo.get(no).listing_text!==c.listing_text)log('同じIDで一覧内容が不一致: No.'+no)}}
delta=[...byNo.values()].sort((a,b)=>Number(a.card_no)-Number(b.card_no));summary.textContent=`マスター ${baseline.length}件 / 一覧 ${catalogRows.length}件 / 新規候補 ${delta.length}件`;
if(!delta.length)log('新規候補はありません。');else delta.forEach(c=>log(`未登録 No.${c.card_no} ${c.listing_text||c.card_name||''}`));
}
const propOptions=[['1','戦'],['2','魔'],['3','飛'],['4','獣'],['9','船']];
function albumUrl(c,pid){const u=new URL('/?M=Card&A=Album',BASE);u.searchParams.set('property',pid);u.searchParams.set('p','0');u.searchParams.set('name_text',c.listing_text||c.card_name||'');u.searchParams.set('rare','');u.searchParams.set('gacha_style','0');u.searchParams.set('year','0');u.searchParams.set('skill_no','');u.searchParams.set('card_no','');return u.href}
function hasCard(doc,no){return [...doc.querySelectorAll('a[href]')].some(a=>{try{return new URL(a.href,BASE).searchParams.get('card')===String(no)&&new URL(a.href,BASE).searchParams.get('A')==='AlbumDetail'}catch(e){return false}})}
async function fetchDoc(url){const r=await fetch(url,{credentials:'include',cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);const html=await r.text();return {doc:new DOMParser().parseFromString(html,'text/html'),htmlBytes:html.length,url:r.url||url}}
function safeDetailUrl(c){const u=new URL(c.source_url||`/?M=Card&A=AlbumDetail&card=${encodeURIComponent(c.card_no)}&property=&p=${c.source_page||0}&name_text=&rare=&gacha_style=0&year=0`,BASE);if(u.origin!==BASE||u.searchParams.get('M')!=='Card'||u.searchParams.get('A')!=='AlbumDetail'||u.searchParams.get('card')!==String(c.card_no))throw Error('source_urlが公式AlbumDetailの同一カードURLではありません');return u.href}
function textOf(root,selector){return clean(root.querySelector(selector)?.textContent||'')}
function detailData(doc,c){
 const root=doc.querySelector('#page_card_albumDetail');if(!root)return {ok:false,error:'AlbumDetail領域が見つかりません（ログイン切れまたは画面変更の可能性）'};
 const img=root.querySelector('img[src*="/img/card/"]');const m=(img?.src||'').match(/\/card\/(?:120|320|640)\/(\d+)\./);const pageNo=m?.[1]||'';
 const rareNode=root.querySelector('#page_card_cardDetail_card_rare');const rareText=rareNode?.nextElementSibling?.textContent||'';
 const skills=[...root.querySelectorAll('.skill_border02')].map(block=>{
   const label=[...block.querySelectorAll('span')].find(s=>!s.classList.contains('skillDetail')&&clean(s.textContent));
   const detail=block.querySelector('.skillDetail');const clone=detail?.cloneNode(true);if(clone)clone.querySelectorAll('span').forEach(s=>s.remove());
   const tags=detail?[...detail.querySelectorAll('span')].map(s=>clean(s.textContent)).filter(Boolean):[];
   return {skill_name:clean(label?.textContent),effect_text:clean(clone?.textContent||''),tags};
 }).filter(x=>x.skill_name||x.effect_text);
 const status=root.querySelector('#card_status');
 const text=clean(root.innerText||root.textContent||'');
 const stat=id=>{const v=textOf(root,'#'+id);const q=v.match(/([\d,]+)\s*~\s*([\d,]+)/);return q?[Number(q[1].replace(/,/g,'')),Number(q[2].replace(/,/g,''))]:null};
 const genderMatch=(status?.innerText||'').match(/性別\s*([男女？?])/);
 const safeRoot=root.cloneNode(true);safeRoot.querySelectorAll('.card_storage_icon').forEach(n=>n.closest('div')?.remove());safeRoot.querySelectorAll('#trade_info,#special_card_img_modal,#special_card_img_modal_bg,[style*="display:none"]').forEach(n=>n.remove());
 const ids=[...safeRoot.querySelectorAll('a[href*="AlbumDetail"]')].map(a=>{try{return new URL(a.href,BASE).searchParams.get('card')}catch(e){return null}}).filter(Boolean);
 const slotCount=(text.match(/SKILL\s*SLOT/gi)||[]).length;
 return {ok:pageNo===String(c.card_no),card_no:pageNo||String(c.card_no),listing_name:c.listing_text||c.card_name||'',page_card_name:clean(root.querySelector('span[style*="color:#FFFF00"],span[style*="color: rgb(255, 255, 0)"]')?.textContent),rarity_name:clean(rareText).replace(/[\[\]]/g,''),rarity_stars:rareNode?[...rareNode.querySelectorAll('img')].length:null,hp_range:stat('page_deck_select_master_hp'),attack_range:stat('page_deck_select_master_attack'),speed_range:stat('page_deck_select_master_speed'),cost:textOf(root,'#page_deck_select_master_cost'),gender:genderMatch?.[1]||null,image_url:img?.src||'',skills,skill_slot_present:slotCount?true:null,skill_slot_markers_visible:slotCount,related_card_nos:[...new Set(ids)],public_detail_text:clean(safeRoot.innerText||safeRoot.textContent||'').slice(0,12000),detail_url:new URL(doc.baseURI||location.href).href};
}
async function collect(){if(running||!delta.length)return;running=true;buttons.querySelectorAll('button').forEach(b=>b.disabled=true);const results=[];let done=0;
try{for(const c of delta){const item={card_no:String(c.card_no),card_name:c.listing_text||c.card_name||'',listing_record:c,property_evidence:[],detail:null,errors:[]};
  for(const [pid,label] of propOptions){try{const u=albumUrl(c,pid);const x=await fetchDoc(u);if(hasCard(x.doc,c.card_no)){item.property_evidence.push({property_id:Number(pid),property:label,confirmed:true,method:'property-filtered Album name search',url:u});break}}catch(e){item.errors.push(`property ${label}: ${e}`)}await sleep(WAIT)}
  try{const src=safeDetailUrl(c);const x=await fetchDoc(src);item.detail=detailData(x.doc,c);item.detail.fetched_url=x.url;item.detail.html_bytes=x.htmlBytes;if(!item.detail.ok)item.errors.push(item.detail.error||'ID不一致')}catch(e){item.errors.push('AlbumDetail: '+e)}
  results.push(item);done++;bar.style.width=Math.round(done/delta.length*100)+'%';log(`取得 ${done}/${delta.length}: No.${c.card_no} ${item.card_name} / 詳細 ${item.detail?.ok?'OK':'要確認'} / 属性 ${item.property_evidence[0]?.property||'未確定'}`);await sleep(WAIT)
 }
 const out={version:VERSION,collected_at:new Date().toISOString(),source_origin:BASE,privacy:'public_card_details_only_no_owner_data',baseline_card_count:baseline.length,catalog_record_count:catalogRows.length,delta_count:delta.length,summary:{detail_ok:results.filter(x=>x.detail?.ok).length,property_confirmed:results.filter(x=>x.property_evidence.length).length,needs_review:results.filter(x=>!x.detail?.ok||!x.property_evidence.length||x.errors.length).length},cards:results};
 const blob=new Blob([JSON.stringify(out,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`jolly_card_details_delta_${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);log(`JSON保存を開始: ${a.download}`);summary.textContent+=` / 詳細OK ${out.summary.detail_ok} / 属性確認 ${out.summary.property_confirmed} / 要確認 ${out.summary.needs_review}`;
}catch(e){log('停止: '+e)}finally{running=false;buttons.querySelectorAll('button').forEach(b=>b.disabled=false)}}
button('JSONを読み込み差分を表示',()=>loadFiles().catch(e=>log('読込エラー: '+e)));
button('差分カードの詳細を取得・保存',collect);
button('閉じる',()=>box.remove());
})();
