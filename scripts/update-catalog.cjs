'use strict';

const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {createHash,randomUUID}=require('node:crypto');
const {collectLaine,collectLogan,imageIdentity}=require('./public-feeds.cjs');

const repo=path.resolve(__dirname,'..');
const out=path.join(repo,'data/sourcing.json');
const brands=['Laine','Logan'];
const fields=['name','url','posted_at','description','image_urls'];
const notes={ok:'공식 공개 목록을 확인했습니다.',partial:'읽을 수 있는 공개 게시물을 갱신했습니다.',error:'공개 목록을 읽지 못해 이전 결과를 유지했습니다.'};

function date(value) {
  return typeof value==='string' && /^\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\d(?:\.\d{3})?(?:Z|[+-]\d\d:\d\d))?$/.test(value) && Number.isFinite(Date.parse(value)) ? value:null;
}
function identity(brand,id) {
  if (!brands.includes(brand) || typeof id!=='string') return false;
  return id.startsWith(brand+':') && /^[a-zA-Z0-9_-]{3,50}$/.test(id.slice(brand.length+1));
}
function name(value) {
  if (typeof value!=='string' || !/^[가-힣\p{L}\p{N}\s,.·/+&()_-]{2,65}$/u.test(value) ||
      /@|https?|\d{2,}[- .]?\d{3,4}[- .]?\d{4}|\d[\d,]*\s*원(?:$|\s)|도매가|사입가/.test(value)) return null;
  return value.replace(/\s+/g,' ').trim();
}
function publicProduct(p) {
  if (!identity(p.brand,p.id) || !name(p.name)) return null;
  const code=p.id.split(':')[1];
  const allowed=p.brand==='Laine'?['https://story.kakao.com/devain515/'+code]:
    ['https://www.instagram.com/logan_bin/p/'+code+'/','https://www.instagram.com/logan_bin/reel/'+code+'/'];
  if (!allowed.includes(p.url)) return null;
  return {id:p.id,brand:p.brand,name:name(p.name),url:p.url,posted_at:date(p.posted_at),
    first_seen:date(p.first_seen),updated_at:date(p.updated_at),change:['new','updated','unchanged'].includes(p.change)?p.change:'unchanged'};
}
function publicData(source) {
  const products=source.products.map(publicProduct).filter(Boolean);
  const ids=new Set(products.map(p=>p.id));
  const history=(source.history||[]).filter(e=>ids.has(e.id)&&identity(e.brand,e.id)&&name(e.name)&&date(e.at)&&['new','updated'].includes(e.kind))
    .map(e=>({id:e.id,brand:e.brand,name:name(e.name),at:date(e.at),kind:e.kind,fields:fields.filter(f=>e.fields?.includes(f))})).slice(-5000);
  const channels={};
  for (const b of brands) {
    const c=source.channels[b];
    if (!c) continue;
    const status=Object.hasOwn(notes,c.status)?c.status:'error';
    channels[b]={status,checked_at:date(c.checked_at),last_success:date(c.last_success),note:notes[status],
      new_count:Number.isSafeInteger(c.new_count)&&c.new_count>=0?c.new_count:0,
      changed_count:Number.isSafeInteger(c.changed_count)&&c.changed_count>=0?c.changed_count:0};
  }
  return {version:1,updated_at:date(source.updated_at),channels,products,history};
}

function update(state,cache,brand,result,stamp) {
  const existing=new Map(state.products.map(p=>[p.id,p]));
  let added=0,changed=0,accepted=0;
  for (const row of new Map(result.records.map(p=>[p.id,p])).values()) {
    const p=publicProduct(row);
    if (!p||p.brand!==brand) continue;
    accepted++;
    const old=existing.get(p.id), prior=cache[p.id];
    if (old?.posted_at && (!p.posted_at||p.posted_at.length===10&&old.posted_at.startsWith(p.posted_at))) p.posted_at=old.posted_at;
    const imageHash=createHash('sha256').update(JSON.stringify(row.image_urls.map(imageIdentity))).digest('hex');
    const reasons=[];
    if (old) {
      for (const key of ['name','url','posted_at']) if (p[key]!==old[key]) reasons.push(key);
      if (prior?.images && prior.images!==imageHash) reasons.push('image_urls');
      if (prior?.body && prior.body!==row.description_sha256) reasons.push('description');
    }
    cache[p.id]={images:imageHash,body:row.description_sha256};
    p.change=!old?'new':reasons.length?'updated':'unchanged';
    p.first_seen=old?.first_seen||stamp;
    p.updated_at=p.change==='unchanged'?old.updated_at:stamp;
    existing.set(p.id,p);
    if (p.change==='new') added++;
    if (p.change==='updated') changed++;
    if (p.change!=='unchanged') state.history.push({id:p.id,brand,name:p.name,at:stamp,kind:p.change,fields:reasons});
  }
  state.products=[...existing.values()];
  const status=!accepted?'error':accepted<result.records.length?'partial':result.status;
  state.channels[brand]={status,checked_at:stamp,last_success:accepted?stamp:state.channels[brand]?.last_success||null,
    note:notes[status],new_count:added,changed_count:changed};
}
async function readOr(file,fallback) {
  try {return JSON.parse(await fs.readFile(file,'utf8'));}
  catch(e){if(e.code==='ENOENT') return fallback;throw e;}
}
async function atomicJSON(target,data) {
  await fs.mkdir(path.dirname(target),{recursive:true});
  const tmp=target+'.'+randomUUID()+'.tmp';
  await fs.writeFile(tmp,JSON.stringify(data,null,2)+'\n');
  await fs.rename(tmp,target);
}
async function main() {
  const {chromium}=require('playwright');
  const state=publicData(await readOr(out,{version:1,channels:{},products:[],history:[]}));
  const cachePath=path.resolve(process.env.SOURCING_DIGEST_CACHE||path.join(os.tmpdir(),'dolce-primavera-public-cache','digests-v1.json'));
  const rel=path.relative(repo,cachePath);
  if (!rel.startsWith('..'+path.sep)&&rel!=='..') throw Error('실행 캐시는 저장소 외부에 둬야 합니다.');
  const cache=await readOr(cachePath,{});
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined});
  const stamp=new Date().toISOString();
  try {
    for (const [b,collect] of [['Laine',collectLaine],['Logan',collectLogan]]) {
      const context=await browser.newContext({locale:'en-US',timezoneId:'Asia/Seoul'});
      let result;
      try {result=await collect(await context.newPage());}
      catch {result={status:'error',records:[]};}
      finally {await context.close();}
      update(state,cache,b,result,stamp);
      console.log(b,state.channels[b].status,'new',state.channels[b].new_count,'updated',state.channels[b].changed_count);
    }
  } finally {await browser.close();}
  state.updated_at=stamp;
  state.products.sort((a,b)=>(b.posted_at||'').localeCompare(a.posted_at||'')||a.id.localeCompare(b.id));
  await atomicJSON(out,publicData(state));
  // The cache contains only per-post SHA-256 digests. It is outside the Git checkout.
  const digests=Object.fromEntries(Object.entries(cache).filter(([id,v])=>state.products.some(p=>p.id===id) && /^[a-f0-9]{64}$/.test(v.body)&&/^[a-f0-9]{64}$/.test(v.images)).map(([id,v])=>[id,{body:v.body,images:v.images}]));
  await atomicJSON(cachePath,digests);
  if(brands.some(b=>state.channels[b].status==='error'))process.exitCode=2;
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={publicProduct,publicData,update};
