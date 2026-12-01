(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const form = $('maker');
  const roles = ['거래처·판매처 원본', '자체 제작 AI 착장', '출처 모델컷', '실물 상세컷'];
  const fields = ['brand','name','color','sourceType','source','observed','scene','pairing','palette','shape','specs','pending'];
  const required = fields.filter(key => !['specs','pending'].includes(key));
  const photos = new Map();
  const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const validImage = url => /^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(url);
  const validUrl = value => { try { return ['https:', 'http:'].includes(new URL(value).protocol); } catch { return false; } };
  const report = message => { $('message').textContent = message; };
  const params = new URLSearchParams(location.search);
  const source = params.get('source') || '';
  const draftKey = validUrl(source) ? 'product:' + source : 'last';
  if (draftKey !== 'last') {
    form.elements.source.value = source;
    form.elements.brand.value = params.get('brand') || '';
    form.elements.name.value = params.get('name') || '';
  }
  let db, saveTimer, reading = 0, restored = false;
  const model = () => ({version:1, ...Object.fromEntries(fields.map(k=>[k,form.elements[k].value.trim()])), photos:[...photos.values()].map(p=>({...p}))});
  function autosave() {
    if (!restored) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (!db) return;
      const tx = db.transaction('drafts','readwrite');
      tx.objectStore('drafts').put(model(),draftKey);
      tx.oncomplete = () => { $('saved').textContent = '이 브라우저에 마지막 작업을 저장했습니다.'; };
      tx.onerror = tx.onabort = () => { $('saved').textContent = '브라우저 저장 공간을 확인하고 작업 JSON을 내려받으세요.'; };
    },250);
  }
  function addPhoto(role, data = {}) {
    const p = {role, caption:data.caption || '', url:data.url || '', image:data.image || ''};
    const node = document.createElement('article');
    node.className='photo';
    node.innerHTML='<div class="grid"><label>사진 종류<select></select></label><label>사진 파일<input type="file" accept="image/jpeg,image/png,image/webp"></label></div><img alt="" hidden><label>사진 설명<input class="caption" placeholder="이 컷에서 무엇이 보이는지 적어 주세요."></label><label>사진 출처 링크 <small>상품 원문과 다를 때</small><input class="url" type="url" placeholder="https://"></label><button type="button">이 사진 빼기</button>';
    const select=node.querySelector('select'),image=node.querySelector('img');
    roles.forEach(r=>select.add(new Option(r,r)));select.value=role;
    node.querySelector('.caption').value=p.caption;node.querySelector('.url').value=p.url;
    function paint(){image.hidden=!p.image;if(p.image)image.src=p.image;else image.removeAttribute('src');}
    paint();photos.set(node,p);$('photos').append(node);
    node.addEventListener('input',()=>{p.role=select.value;p.caption=node.querySelector('.caption').value.trim();p.url=node.querySelector('.url').value.trim();autosave();});
    node.querySelector('input[type=file]').addEventListener('change',async event=>{
      const file=event.target.files[0];if(!file)return;const picker=event.target;picker.disabled=true;reading++;
      try {
        if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('JPG·PNG·WebP 사진을 선택하세요.');
        const data=await new Promise((done,fail)=>{const r=new FileReader();r.onload=()=>done(r.result);r.onerror=fail;r.readAsDataURL(file);});
        const probe=new Image();probe.src=data;await probe.decode();p.image=data;paint();autosave();report('');
      } catch(e){report(e.message||'사진을 열 수 없습니다.');} finally{reading--;picker.disabled=false;}
    });
    node.querySelector('button').onclick=()=>{photos.delete(node);node.remove();autosave();};
  }
  function load(input) {
    if (!input || input.version!==1 || !Array.isArray(input.photos) || fields.some(k=>typeof input[k]!=='string') || input.photos.some(p=>!p || !roles.includes(p.role)||typeof p.caption!=='string'||typeof p.url!=='string'||typeof p.image!=='string'||(p.image && !validImage(p.image)))) throw Error('이 생성기에서 저장한 작업 JSON을 선택하세요.');
    fields.forEach(k=>{form.elements[k].value=input[k];});photos.clear();$('photos').replaceChildren();input.photos.forEach(p=>addPhoto(p.role,p));autosave();
  }
  function validate(d){
    if(reading)throw Error('사진을 읽고 있습니다. 잠시 뒤 다시 눌러 주세요.');
    if(!form.reportValidity()||required.some(k=>!d[k])||!validUrl(d.source))throw Error('상품 원문과 착장 선정 기준을 모두 입력하세요.');
    if(![roles[0],roles[1]].every(r=>d.photos.some(p=>p.role===r&&p.image)))throw Error('원본 사진과 자체 제작 착장 사진을 각각 한 장 이상 넣어 주세요.');
    if(d.photos.some(p=>!validImage(p.image)||!p.caption||(p.url&&!validUrl(p.url))))throw Error('각 사진의 파일·설명·출처 주소를 확인하세요. 비어 있는 사진 행은 뺄 수 있습니다.');
  }
  function render(d){
    validate(d);
    const original=d.photos.find(p=>p.role===roles[0]),look=d.photos.find(p=>p.role===roles[1]);
    const photo=p=>'<figure><img src="'+p.image+'" alt="'+esc(p.caption)+'"><figcaption><b>'+esc(p.role)+'</b> '+esc(p.caption)+(p.role!==roles[1]?' · <a href="'+esc(p.url||d.source)+'">출처</a>':'')+'</figcaption></figure>';
    const sections=roles.map(role=>{const items=d.photos.filter(p=>p!==original&&p!==look&&p.role===role);return items.length?'<section><h2>'+esc(role)+'</h2><div class="pair">'+items.map(photo).join('')+'</div></section>':'';}).join('');
    return '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(d.name)+' · Dolce Primavera</title><style>*{box-sizing:border-box}body{max-width:960px;margin:auto;padding:clamp(14px,4vw,48px);background:#faf9f4;color:#25352c;font:16px/1.65 system-ui,sans-serif;word-break:keep-all}header{font:22px Georgia,serif}h1{font-size:clamp(30px,5vw,54px)}section{border-top:1px solid #ccd0c5;margin:22px 0;padding:18px 0}.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}figure{margin:0}img{width:100%;display:block;aspect-ratio:3/4;object-fit:contain;background:#edece5}figcaption,small{font-size:13px}figcaption b{display:block}p{white-space:pre-line}a{color:#345940}</style><header>Dolce Primavera</header><small>'+esc(d.brand)+'</small><h1>'+esc(d.name)+'</h1><p>'+esc(d.observed)+'</p><div class="pair">'+photo(original)+photo(look)+'</div><section><h2>'+esc(d.scene)+'에 이렇게 입어요</h2><p>'+esc(d.color)+' · '+esc(d.pairing)+'</p><p>'+esc(d.palette)+'</p><p>'+esc(d.shape)+'</p></section>'+sections+(d.specs?'<section><h2>상품 정보</h2><p>'+esc(d.specs)+'</p></section>':'')+'<footer><a href="'+esc(d.source)+'">'+esc(d.sourceType)+'</a> · 내부 검토본'+(d.pending?'<p>'+esc(d.pending)+'</p>':'')+'</footer></html>';
  }
  function download(text,name,type){const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=url;a.download=name.replace(/[/\\:*?"<>|]/g,'_');a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
  function run(work){try{work();report('');}catch(e){report(e.message);}}
  form.addEventListener('submit',e=>{e.preventDefault();run(()=>{const html=render(model());$('preview').querySelector('iframe').srcdoc=html;$('preview').showModal();});});
  $('close').onclick=()=>$('preview').close();
  $('export').onclick=()=>run(()=>{const d=model();download(render(d),d.name+'.html','text/html;charset=utf-8');});
  $('backup').onclick=()=>run(()=>{if(reading)throw Error('사진을 모두 읽은 뒤 저장하세요.');const d=model();download(JSON.stringify(d),(d.name||'상세페이지')+'_작업.json','application/json');});
  $('restore').onchange=async e=>{try{if(!e.target.files[0])return;load(JSON.parse(await e.target.files[0].text()));report('작업을 불러왔습니다.');}catch(err){report(err.message);}finally{e.target.value='';}};
  $('add').onclick=()=>{addPhoto(roles[3]);autosave();};
  form.addEventListener('input',autosave);
  addPhoto(roles[0]);addPhoto(roles[1]);
  const unavailable=()=>{restored=true;$('saved').textContent='작업 JSON으로 저장하고 다시 열 수 있습니다.';};
  try {const request=indexedDB.open('dolce-detail-maker',1);request.onupgradeneeded=()=>request.result.createObjectStore('drafts');request.onerror=unavailable;request.onsuccess=()=>{db=request.result;const get=db.transaction('drafts').objectStore('drafts').get(draftKey);get.onsuccess=()=>{try{if(get.result)load(get.result);}catch(e){report(e.message);}restored=true;};get.onerror=unavailable;};}catch{unavailable();}
})();
