(async()=>{
'use strict';
const VERSION='jolly-promotion-blockers-collector-v2-2026-11-29';
const WAIT=300,ORIGIN=location.origin;
const DEFAULT_CARDS=[
 {card_no:'1529',card_name:'瞬刻のグレイソン'},
 {card_no:'1650',card_name:'暗刻の瞬星グレイソン'},
 {card_no:'1597',card_name:'雪空のエブリーナ'},
 {card_no:'1598',card_name:'冬空特急便エブリーナ'},
 {card_no:'1600',card_name:'奏でる聖弦ルミエ'},
 {card_no:'1601',card_name:'聖響の奏者ルミエ'},
 {card_no:'2636',card_name:'幻煙郷の煌牙'},
 {card_no:'2637',card_name:'幻煙郷の覇猫煌牙'}
];
const DEFAULT_SKILLS=['【落星のレイラ】護衛','【栄星のレイラ】護衛'];
const EXPECTED_PAIRS=[['1529','1650'],['1597','1598'],['1600','1601'],['2636','2637']];
const CATS=[
 [1,'攻撃系スキル'],[2,'回復・支援系スキル'],[3,'デッキ制御系スキル'],[4,'援護系スキル'],
 [5,'潜在能力系スキル'],[6,'攻撃補助系スキル'],[7,'仲間系スキル'],[100,'防御系スキル'],
 [13,'ステータスUP系スキル'],[8,'対レイドモンスター系スキル']
].map(([id,name])=>({id,name}));
const clean=s=>String(s||'').replace(/\s+/g,' ').trim();
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const abs=(u,b=location.href)=>{try{return new URL(u||'',b).href}catch{return String(u||'')}};
const state={started_at:new Date().toISOString(),steps:[],warnings:[],errors:[],result:null};

document.getElementById('jolly-promotion-blockers-v1')?.remove();
const panel=document.createElement('section');panel.id='jolly-promotion-blockers-v1';
panel.style='position:fixed;z-index:2147483647;inset:8px;background:#101827;color:#fff;padding:14px;border:3px solid #7dd3fc;border-radius:16px;overflow:auto;font:15px/1.45 -apple-system,BlinkMacSystemFont,sans-serif';
panel.innerHTML=`<h2 style="margin:0 0 8px">JOLLY 正式版昇格用・補完コレクター v2</h2>
<p style="margin:4px 0">未分類スキル、公式転生関係、差分カード用の強化アイテムをまとめて確認します。所有カード一覧は再収集しません。</p>
<p style="margin:8px 0"><b>開始画面：</b>ゲーム内「アイテム」→「強化」</p>
<label>差分JSON（任意。未選択なら今回の対象を使用）<br><input id="jpb-file" type="file" accept=".json,application/json" style="max-width:100%"></label>
<div style="margin:10px 0"><button id="jpb-go" style="padding:10px">補完情報を取得・保存</button> <button id="jpb-save" style="padding:10px" disabled>結果を再保存</button> <button id="jpb-close" style="padding:10px">閉じる</button></div>
<progress id="jpb-progress" value="0" max="100" style="width:100%"></progress>
<div id="jpb-summary" style="margin:10px 0"></div>
<pre id="jpb-log" style="white-space:pre-wrap;background:#030712;padding:10px;max-height:38vh;overflow:auto"></pre>`;
(document.body||document.documentElement).appendChild(panel);
const $=id=>panel.querySelector('#'+id),logEl=$('jpb-log'),progressEl=$('jpb-progress'),summaryEl=$('jpb-summary');
function log(s,k='INFO'){const x=`[${new Date().toLocaleTimeString()}] ${k} ${s}`;state.steps.push(x);logEl.textContent+=(logEl.textContent?'\n':'')+x;logEl.scrollTop=logEl.scrollHeight}
function progress(n,s){progressEl.value=n;summaryEl.textContent=s||''}
function warn(s){state.warnings.push(s);log(s,'WARN')}
function fail(e,where){const x={where,message:String(e?.message||e)};state.errors.push(x);log(`${where}: ${x.message}`,'ERROR')}
function download(obj){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}));a.download=`jolly_promotion_blockers_${new Date().toISOString().slice(0,10)}.json`;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},3000)}
async function get(url){const r=await fetch(url,{credentials:'include',cache:'no-store'});if(!r.ok)throw Error(`HTTP ${r.status}`);const html=await r.text();return {doc:new DOMParser().parseFromString(html,'text/html'),url:r.url||url,html}}
function pageLinks(doc,base){return [...doc.querySelectorAll('a[href]')].map(a=>({text:clean(a.textContent),url:abs(a.getAttribute('href'),base)})).filter(x=>{try{return new URL(x.url).origin===ORIGIN}catch{return false}})}
function param(u,k){try{return new URL(u,location.href).searchParams.get(k)}catch{return null}}
function normalizeName(s){return clean(s).replace(/[\[\]【】「」『』\s・･]/g,'').toLowerCase()}

async function inputTargets(){const f=$('jpb-file').files[0];if(!f)return {cards:DEFAULT_CARDS,skills:DEFAULT_SKILLS,input_version:null,input_file:null,detail_urls:[]};
 const d=JSON.parse(await f.text()),rows=Array.isArray(d.cards)?d.cards:Array.isArray(d.card_details)?d.card_details:[];
 if(!rows.length)throw Error('差分JSONにcardsまたはcard_details配列がありません');
 const cards=[...new Map(rows.map(x=>[String(x.card_no),{card_no:String(x.card_no),card_name:x.card_name||x.listing_record?.listing_text||''}])).values()];
 const skills=[];for(const x of rows){for(const s of x.detail?.skills||[]){const n=s.skill_name||s.name;if(n&&!['－','SKILL SLOT'].includes(n))skills.push(n)}if(x.skill_name)skills.push(x.skill_name)}
 for(const x of d.skill_genres||[])if(x.skill_name&&x.status!=='resolved')skills.push(x.skill_name);
 const unresolved=[...new Set(skills)];
 const detail_urls=rows.map(x=>x.detail?.fetched_url||x.detail?.detail_url||x.detail_url).filter(Boolean);
 return {cards,skills:unresolved.length?unresolved:DEFAULT_SKILLS,input_version:d.version||null,input_file:f.name,detail_urls};
}

function parseItem(li,page,base){const a=li.querySelector('a[href*="item="],a[href*="id="],a[href*="Resurrection"],a[href*="BreakThrough"],a[href*="LimitBreak"]')||li.querySelector('a'),href=abs(a?.getAttribute('href'),base),u=new URL(href||base),img=li.querySelector('img'),image_url=abs(img?.getAttribute('src'),base),text=clean(li.textContent),name=clean(li.querySelector('.item_name,.design_item_default_item_list_name,.textcolor_blue')?.textContent)||clean(text.split(/もっている数|所持数/)[0]),m=text.match(/(?:もっている数|所持数)[：:]?\s*([0-9,]+)/),ct=li.querySelector('.textcolor_red'),owned=m?Number(m[1].replace(/,/g,'')):ct?Number(clean(ct.textContent).replace(/,/g,'')):null,detail=clean((li.querySelector('.lineheight1_1_white')||li.querySelector('.ui-li-desc'))?.textContent),hash=(u.hash||'').match(/(?:^|[?&#])id=([0-9]+)/),im=image_url.match(/\/img\/item\/150\/([0-9]+)\./),item_id=u.searchParams.get('item')||u.searchParams.get('id')||(hash&&hash[1])||(im&&im[1])||null;return {page_index:page,item_id,item_name:name,owned_count:owned,detail,href,image_url,raw_text:text}}
async function collectItems(targets){const active=param(location.href,'M')==='Item'&&param(location.href,'type')==='2';if(!active)throw Error('ゲーム内「アイテム」→「強化」画面で実行してください');
 const rows=[],pages=[],sigs=new Set();for(let p=0;p<60;p++){const list=[...document.querySelectorAll('li.design_item_default_item_list')],part=list.map(x=>parseItem(x,p,location.href)),sig=part.map(x=>`${x.item_id}|${x.item_name}`).join('||');if(sigs.has(sig))break;sigs.add(sig);rows.push(...part);pages.push({page_index:p,row_count:part.length});log(`強化アイテム ${p+1}ページ: ${part.length}件`);const next=[...document.querySelectorAll('a,button')].find(x=>clean(x.textContent)==='NEXT'&&x.offsetParent!==null);if(!next)break;next.click();let changed=false;for(let t=0;t<50;t++){await sleep(150);const ns=[...document.querySelectorAll('li.design_item_default_item_list')].map(x=>parseItem(x,p+1,location.href)).map(x=>`${x.item_id}|${x.item_name}`).join('||');if(ns&&ns!==sig){changed=true;break}}if(!changed){warn('強化アイテムの次ページ切替を確認できなかったため停止');break}}
 const valid=[...new Map(rows.filter(x=>x.item_id&&x.item_name&&Number.isFinite(x.owned_count)).map(x=>[String(x.item_id),x])).values()];
 const matches=[];for(const item of valid){const hay=normalizeName(item.item_name+' '+item.detail+' '+item.raw_text);for(const c of targets.cards){const needle=normalizeName(c.card_name);if(needle&&hay.includes(needle))matches.push({card_no:c.card_no,card_name:c.card_name,item_id:item.item_id,item_name:item.item_name,owned_count:item.owned_count,detail:item.detail,match_basis:'card_name_in_item_row'})}}
 return {status:valid.length?'collected':'no_valid_rows',pages,all_items:valid,target_item_matches:matches,raw_row_count:rows.length};
}

function skillUrl(base,cat,page){const u=new URL(base);u.searchParams.set('M','Help');u.searchParams.set('A','SkillSearch');u.searchParams.set('skill_kind','0');u.searchParams.set('SkillType',String(cat.id));u.searchParams.set('search','');u.searchParams.set('page_scroll','1');u.searchParams.set('p',String(page));return u.href}
function skillRows(doc,cat,url){const out=[];for(const a of doc.querySelectorAll('a[href*="skill_no="],a[href*="skill_id="]')){const id=param(a.href,'skill_no')||param(a.href,'skill_id'),name=clean(a.textContent||a.getAttribute('title'));if(id&&name)out.push({skill_id:String(id),skill_name:name,genre:cat.name,category_id:cat.id,source_url:url})}return out}
function pagination(doc,base){const a=[];for(const x of doc.querySelectorAll('a[href]')){const u=new URL(x.getAttribute('href'),base),p=u.searchParams.get('p');if(p!==null&&/^\d+$/.test(p))a.push(Number(p))}return [...new Set(a)]}
async function collectSkills(targets){const evidence=[],pages=[],errors=[];const base=abs('?M=Help&A=SkillSearch&skill_kind=0&SkillType=0&search=&page_scroll=1&p=0');
 for(const cat of CATS){for(let p=0;p<300;p++){const url=skillUrl(base,cat,p);try{const x=await get(url),rows=skillRows(x.doc,cat,x.url),ps=pagination(x.doc,x.url);pages.push({category_id:cat.id,genre:cat.name,page_index:p,row_count:rows.length,url:x.url});for(const row of rows)if(targets.skills.includes(row.skill_name))evidence.push(row);if(!rows.length||!ps.some(n=>n>p))break}catch(e){errors.push({category_id:cat.id,page_index:p,error:String(e)});break}await sleep(WAIT)}log(`${cat.name}: 照合完了`)}
 const results=targets.skills.map(name=>{const m=evidence.filter(x=>x.skill_name===name);return {skill_name:name,status:m.length===1?'resolved':m.length?'ambiguous':'not_in_official_skill_categories',genre:m.length===1?m[0].genre:null,skill_id:m.length===1?m[0].skill_id:null,matches:m}});
 return {results,pages,errors,rule:'category pages scanned with empty search term; no genre inferred from prose'};
}

function relationRows(doc,url){const out=[],imgs=[...doc.querySelectorAll('img')];for(let i=0;i<imgs.length;i++){const m=(imgs[i].getAttribute('src')||'').match(/\/img\/card\/(320|120)\/(\d+)\.(?:jpg|png)/i);if(!m||m[1]!=='320')continue;for(let j=i+1;j<imgs.length;j++){const n=(imgs[j].getAttribute('src')||'').match(/\/img\/card\/(320|120)\/(\d+)\.(?:jpg|png)/i);if(!n)continue;if(n[1]==='320')break;if(n[1]==='120'){out.push({source_card_no:n[2],target_card_no:m[2],source_url:url,match_basis:'official_limitbreak_image_order_320_target_then_120_source'});break}}}return out}
function isLimitBreak(x){return /LimitBreak|Limit_Break|Limitbreak/i.test((x.url||'')+' '+(x.text||''))}
async function discoverLimitBreak(targets,itemResult){const examined=[],found=[];for(const x of itemResult?.all_items||[])if(isLimitBreak({url:x.href,text:x.item_name}))found.push(x.href);const seeds=[location.href,abs('?M=Card&A=Default'),abs('?M=Card&A=Album'),abs('?M=Help'),...targets.detail_urls];
 for(const seed of [...new Set(seeds)]){try{const x=await get(seed);examined.push(x.url);for(const link of pageLinks(x.doc,x.url))if(isLimitBreak(link))found.push(link.url)}catch(e){warn(`転生一覧リンク探索失敗: ${seed}`)}}
 if(isLimitBreak({url:location.href,text:document.title}))found.unshift(location.href);
 return {url:[...new Set(found)][0]||null,examined};
}
async function collectRelations(targets,itemResult){const discovery=await discoverLimitBreak(targets,itemResult);if(!discovery.url)return {status:'official_limitbreak_url_not_discovered',source_url:null,examined_pages:discovery.examined,pages:[],pairs:[],expected_pairs:EXPECTED_PAIRS.map(([s,t])=>({source_card_no:s,target_card_no:t,status:'not_checked'}))};
 const first=await get(discovery.url),pageSet=new Set([0,...pagination(first.doc,first.url)]),pages=[],all=[];let max=Math.max(...pageSet);for(let p=0;p<=max;p++){const u=new URL(discovery.url);u.searchParams.set('p',String(p));try{const x=p===0?first:await get(u.href),rows=relationRows(x.doc,x.url),ps=pagination(x.doc,x.url);ps.forEach(n=>{pageSet.add(n);max=Math.max(max,n)});all.push(...rows);pages.push({page_index:p,row_count:rows.length,url:x.url})}catch(e){fail(e,`LimitBreak p=${p}`)}await sleep(WAIT)}
 const unique=[...new Map(all.map(x=>[`${x.source_card_no}-${x.target_card_no}`,x])).values()],expected=EXPECTED_PAIRS.map(([s,t])=>({source_card_no:s,target_card_no:t,status:unique.some(x=>x.source_card_no===s&&x.target_card_no===t)?'confirmed':'not_found_in_official_list'}));
 return {status:pages.length?'collected':'error',source_url:discovery.url,examined_pages:discovery.examined,pages,pairs:unique,expected_pairs:expected};
}

async function run(){state.errors=[];state.warnings=[];state.steps=[];progress(2,'入力確認中');const targets=await inputTargets();log(`対象カード ${targets.cards.length}件 / 未分類候補スキル ${targets.skills.length}件`);
 progress(8,'強化アイテムを収集中');let items;try{items=await collectItems(targets)}catch(e){fail(e,'items');items={status:'error',error:String(e),all_items:[],target_item_matches:[]}}
 progress(35,'公式スキル分類を照合中');let skills;try{skills=await collectSkills(targets)}catch(e){fail(e,'skills');skills={results:targets.skills.map(skill_name=>({skill_name,status:'error'})),pages:[],errors:[String(e)]}}
 progress(68,'公式転生一覧を探索・照合中');let reincarnation;try{reincarnation=await collectRelations(targets,items)}catch(e){fail(e,'reincarnation');reincarnation={status:'error',error:String(e),pairs:[],expected_pairs:[]}}
 const unresolvedSkills=skills.results.filter(x=>x.status!=='resolved').length,unconfirmedPairs=reincarnation.expected_pairs.filter(x=>x.status!=='confirmed').length;
 const output={version:VERSION,collected_at:new Date().toISOString(),source_origin:ORIGIN,privacy:'contains_private_item_ownership_do_not_publish',input:{file:targets.input_file,version:targets.input_version,target_cards:targets.cards,target_skills:targets.skills},summary:{item_rows:items.all_items?.length||0,target_item_matches:items.target_item_matches?.length||0,skills_resolved:skills.results.filter(x=>x.status==='resolved').length,skills_unresolved:unresolvedSkills,expected_reincarnation_pairs:reincarnation.expected_pairs.length,reincarnation_pairs_confirmed:reincarnation.expected_pairs.filter(x=>x.status==='confirmed').length,error_count:state.errors.length,warning_count:state.warnings.length,promotion_ready:state.errors.length===0&&unresolvedSkills===0&&unconfirmedPairs===0},sections:{items,skills,reincarnation},warnings:state.warnings,errors:state.errors,steps:state.steps};
 state.result=output;$('jpb-save').disabled=false;download(output);progress(100,output.summary.promotion_ready?'取得完了：正式版へ統合可能':'取得完了：結果を確認します');summaryEl.innerHTML=`<b>保存しました</b><br>強化アイテム ${output.summary.item_rows}件（差分カード一致 ${output.summary.target_item_matches}件）<br>未分類スキル解決 ${output.summary.skills_resolved}/${targets.skills.length}<br>転生関係確認 ${output.summary.reincarnation_pairs_confirmed}/${output.summary.expected_reincarnation_pairs}<br>エラー ${output.summary.error_count}件`;log('JSON保存を開始しました','OK')}
$('jpb-go').onclick=()=>run().catch(e=>{fail(e,'main');const out={version:VERSION,collected_at:new Date().toISOString(),privacy:'contains_private_item_ownership_do_not_publish',summary:{promotion_ready:false},errors:state.errors,warnings:state.warnings,steps:state.steps};state.result=out;$('jpb-save').disabled=false;download(out);progress(100,'エラーがありましたが診断JSONを保存しました')});
$('jpb-save').onclick=()=>state.result&&download(state.result);$('jpb-close').onclick=()=>panel.remove();progress(0,'「アイテム」→「強化」画面で開始してください');
})();
