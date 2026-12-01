'use strict';

const {createHash}=require('node:crypto');

const channels = {
  Laine: 'https://story.kakao.com/devain515',
  Logan: 'https://www.instagram.com/logan_bin/',
};

function productName(text) {
  // Both suppliers quote their product titles near the start of each product announcement.
  const prefix = text.slice(0, 650);
  const quoted = [...prefix.matchAll(/(?=["“”「『]([^"“”「」『』\n]{2,65})["“”」』])/gu)];
  for (const match of quoted) {
    const name = match[1].replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\uFE0F]/gu, '')
      .replace(/\s+/g, ' ').trim();
    if (/[가-힣]/u.test(name) && !/[:@]|https?:|\d{2,}-\d{3,}/u.test(name)) return name;
  }
  return null;
}

function descriptionHash(raw, brand, name) {
  let value = raw.normalize('NFKC').replaceAll('\u00a0',' ');
  if (brand === 'Logan') {
    // OG description adds variable like/comment totals and the publisher before the caption.
    value=value.replace(/^[^\n]{0,180}?(?:on [A-Z][a-z]+ \d{1,2}, \d{4}|\d{4}년\s*\d+월\s*\d+일)\s*:\s*/u,'');
  } else {
    // A repost may prepend date/share totals. The quoted product title starts its description.
    const start=value.indexOf(name);
    if (start>=0) value=value.slice(start);
    value=value.replace(/(?:이전\s*)?다음\s*현재슬라이드[\s\S]*$/u,'').replace(/\.?\.\.더보기/g,'');
  }
  return createHash('sha256').update(value.replace(/\s+/gu,' ').trim()).digest('hex');
}

function kakaoDate(text) {
  const match = text?.match(/(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일\s*(오전|오후)\s*(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const [, y, m, d, half, h, min] = match;
  return y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0')+'T'+String(Number(h)%12+(half==='오후'?12:0)).padStart(2,'0')+':'+min+':00+09:00';
}

function instagramDate(raw, iso) {
  if (iso && !Number.isNaN(Date.parse(iso))) return new Date(iso).toISOString();
  const english = raw.match(/\bon ([A-Z][a-z]+ \d{1,2}, \d{4}):/);
  if (english) {
    const ms = Date.parse(english[1]+' 00:00:00 GMT');
    if (Number.isFinite(ms)) return new Date(ms).toISOString().slice(0,10);
  }
  const korean = raw.match(/(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/);
  return korean ? [korean[1],korean[2].padStart(2,'0'),korean[3].padStart(2,'0')].join('-') : null;
}

function imageURLs(urls, brand) {
  const allowed = brand==='Laine' ? ['kakaocdn.net'] : ['cdninstagram.com','fbcdn.net','instagram.com'];
  return [...new Set(urls.filter(value=>{
    try {
      const u=new URL(value);
      return u.protocol==='https:' && allowed.some(s=>u.hostname===s||u.hostname.endsWith('.'+s));
    } catch { return false; }
  }))];
}

async function collectLaine(page) {
  await page.goto(channels.Laine,{waitUntil:'domcontentloaded',timeout:30000});
  await page.waitForSelector('._activityBody ._contentWrapper',{timeout:15000});
  // The first few cards can be images without product names. Page through the public list.
  for (let i=0;i<20;i++) {
    const count=await page.locator('._activityBody').count();
    if (count>=60) break;
    await page.evaluate(()=>{
      const more=document.querySelector('._viewMoreFeed');
      if (more && more.getClientRects().length) more.click();
      window.scrollTo(0,document.body.scrollHeight);
    });
    try { await page.waitForFunction(n=>document.querySelectorAll('._activityBody').length>n,count,{timeout:3000}); }
    catch { break; }
  }
  const cards=await page.locator('._activityBody').evaluateAll(nodes=>nodes.slice(0,60).map(card=>{
    const anchor=card.querySelector('.add_top ._linkPost');
    return {url:anchor?.href,date:anchor?.title,text:card.querySelector('._contentWrapper')?.textContent||'',
      images:[...card.querySelectorAll('img._mediaImage')].map(image=>image.currentSrc||image.src)};
  }));
  const records=[];
  for (const card of cards) {
    const id=card.url?.match(/^https:\/\/story\.kakao\.com\/devain515\/([\w-]+)\/?$/)?.[1];
    const name=productName(card.text.replaceAll('\u00a0',' '));
    const images=imageURLs(card.images,'Laine');
    if (id && name && images.length) records.push({id:'Laine:'+id,brand:'Laine',name,url:card.url,image_urls:images,posted_at:kakaoDate(card.date),description_sha256:descriptionHash(card.text,'Laine',name)});
  }
  if (!records.length) throw new Error('공개 피드에서 상품명과 사진이 함께 확인된 게시물이 없습니다.');
  return {records,status:'ok',note:'최근 공개 피드 '+cards.length+'건에서 상품명과 사진을 대조했습니다.'};
}

function loganEmbedRecords(markup) {
  // The public embedded profile includes the same top-level posts as its visible grid.
  // Children in each carousel are photos of that post, so they must never become product IDs.
  for (const match of markup.matchAll(/"contextJSON"\s*:\s*("(?:[^"\\]|\\.)*")/g)) {
    let context;
    try { context=JSON.parse(JSON.parse(match[1])).context; } catch { continue; }
    if (context?.username!=='logan_bin' || !Array.isArray(context.graphql_media)) continue;
    const records=[];
    for (const item of context.graphql_media.slice(0,12)) {
      const post=item?.shortcode_media, id=post?.shortcode;
      if (!/^[A-Za-z0-9_-]{5,20}$/.test(id||'') || post.owner?.username!=='logan_bin' || post.owner?.is_private!==false || post.owner?.is_unpublished) continue;
      const text=post.edge_media_to_caption?.edges?.[0]?.node?.text || '';
      const name=productName(text), images=imageURLs([post.display_url], 'Logan');
      if (!name || !images.length) continue;
      const timestamp=Number(post.taken_at_timestamp);
      // Embedded media can be timestamped a few seconds before its post. Keep the day, so a
      // previously confirmed exact post time is preserved by the normal merge operation.
      const date=Number.isSafeInteger(timestamp) && timestamp>0 && timestamp<4102444800 ? new Date(timestamp*1000).toISOString().slice(0,10) : null;
      records.push({id:'Logan:'+id,brand:'Logan',name,url:channels.Logan+'p/'+id+'/',image_urls:images,posted_at:date,
        description_sha256:descriptionHash('"'+text+'".','Logan',name)});
    }
    return records;
  }
  return [];
}

async function collectLoganEmbed(page) {
  const response=await page.goto(channels.Logan+'embed/',{waitUntil:'domcontentloaded',timeout:20000});
  if (!response?.ok() || new URL(page.url()).pathname!=='/logan_bin/embed/') throw new Error('공식 공개 임베드를 읽을 수 없습니다.');
  const records=loganEmbedRecords(await response.text());
  if (!records.length) throw new Error('공개 프로필과 공식 공개 임베드에서 상품명·사진을 확인할 수 없습니다.');
  return {records,status:'partial',note:'공식 공개 임베드의 최근 게시물 '+records.length+'건에서 상품명과 사진을 확인했습니다. 앞서 보관한 다른 게시물은 유지했습니다.'};
}

async function collectLogan(page) {
  await page.goto(channels.Logan,{waitUntil:'domcontentloaded',timeout:30000});
  const selector='a[href*="/p/"],a[href*="/reel/"]';
  await page.waitForSelector(selector,{timeout:14000}).catch(()=>{});
  const links=await page.locator(selector).evaluateAll(anchors=>anchors.map(a=>({url:a.href,alt:a.querySelector('img')?.alt||'',image:a.querySelector('img')?.src||''})));
  const posts=new Map();
  for (const link of links) {
    const match=link.url.match(/^https:\/\/www\.instagram\.com\/(?:logan_bin\/)?(p|reel)\/([\w-]+)\/?(?:\?.*)?$/);
    if (match && !posts.has(match[2])) posts.set(match[2],{...link,url:channels.Logan+match[1]+'/'+match[2]+'/'});
  }
  if (!posts.size) return collectLoganEmbed(page);
  const records=[];
  let unavailable=0;
  const postPage=await page.context().newPage();
  try {
    for (const [id,post] of [...posts].slice(0,12)) {
      try {
        const response=await postPage.goto(post.url,{waitUntil:'domcontentloaded',timeout:18000});
        if (!response?.ok() || /\/(accounts|challenge)\//.test(postPage.url())) throw new Error('비공개 응답');
        const info=await postPage.evaluate(()=>{
          const meta=key=>document.querySelector('meta[property="'+key+'"]')?.content||'';
          return {text:meta('og:description')||document.querySelector('meta[name="description"]')?.content||'',
            image:meta('og:image'),canonical:meta('og:url'),date:document.querySelector('time[datetime]')?.dateTime||null};
        });
        if (!new URL(info.canonical).pathname.endsWith('/'+id+'/')) throw new Error('다른 게시물');
        const name=productName(info.text)||productName(post.alt);
        const images=imageURLs([info.image||post.image],'Logan');
        if (!name || !images.length) { unavailable++; continue; }
        records.push({id:'Logan:'+id,brand:'Logan',name,url:post.url,image_urls:images,posted_at:instagramDate(info.text,info.date),description_sha256:descriptionHash(info.text,'Logan',name)});
      } catch { unavailable++; }
    }
  } finally { await postPage.close(); }
  if (!records.length) throw new Error('공개 게시물에서 상품명과 대표 사진을 확인할 수 없습니다.');
  return {records,status:unavailable?'partial':'ok',note:'공개 프로필에서 확인한 최근 게시물 '+Math.min(posts.size,12)+'건 중 '+records.length+'건을 대조했습니다.'};
}

function imageIdentity(url) {
  const u=new URL(url);
  // Instagram changes the CDN node, signatures and expiry without changing the underlying photo.
  return u.pathname;
}
module.exports={collectLaine,collectLogan,loganEmbedRecords,productName,descriptionHash,imageIdentity,instagramDate,kakaoDate};
