(() => {
  'use strict';
  const roles = ['거래처·판매처 원본', '자체 제작 AI 착장', '출처 모델컷', '실물 상세컷'];
  const fields = ['brand','name','color','sourceType','source','observed','scene','pairing','palette','shape','specs','pending'];
  const required = fields.filter(key => !['specs','pending'].includes(key));
  const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const validImage = url => /^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(url);
  const validUrl = value => { try { return ['https:', 'http:'].includes(new URL(value).protocol); } catch { return false; } };
  function validate(d){
    if(!d || d.version!==1 || fields.some(k=>typeof d[k]!=='string') || required.some(k=>!d[k].trim())||!validUrl(d.source))throw Error('상품 원문과 착장 선정 기준을 모두 입력하세요.');
    if(!Array.isArray(d.photos) || d.photos.some(p=>!p || !roles.includes(p.role) || typeof p.caption!=='string' || typeof p.url!=='string' || typeof p.image!=='string'))throw Error('사진 목록 형식을 확인하세요.');
    if(![roles[0],roles[1]].every(r=>d.photos.some(p=>p.role===r&&p.image)))throw Error('원본 사진과 자체 제작 착장 사진을 각각 한 장 이상 넣어 주세요.');
    if(d.photos.some(p=>!validImage(p.image)||!p.caption.trim()||(p.url&&!validUrl(p.url))))throw Error('각 사진의 파일·설명·출처 주소를 확인하세요. 비어 있는 사진 행은 뺄 수 있습니다.');
  }
  const detailStyles = `
:root{color-scheme:light;--paper:#FFFFFF;--plinth:#EBEBEB;--grid-line:#D9DCE0;--ink:#000000;--muted:#767676;--grid-gap:1px;--font:Graphik,Pretendard,"Helvetica Neue","Apple SD Gothic Neo",sans-serif}
*{box-sizing:border-box}
body{max-width:960px;margin:auto;padding:clamp(16px,4vw,48px);background:var(--paper);color:var(--ink);font:15px/1.8 var(--font);font-variant-numeric:tabular-nums;word-break:keep-all;overflow-wrap:anywhere}
header{font:700 20px/1.2 var(--font);letter-spacing:.16em;text-transform:uppercase}
h1{font-size:clamp(30px,5vw,54px);font-weight:600}
h2{font-weight:600}
section{border-top:1px solid var(--grid-line);margin:22px 0;padding:18px 0}
.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--grid-gap);border:1px solid var(--grid-line);background:var(--grid-line)}
.pair>*{background:var(--paper)}
figure{margin:0}
img{width:100%;display:block;aspect-ratio:3/4;object-fit:contain;background:var(--plinth)}
figcaption,small{font-size:13px;color:var(--muted)}
figcaption{padding:8px}
figcaption b{display:block}
p{white-space:pre-line}
a{color:var(--ink);text-underline-offset:4px}
:focus-visible{outline:3px solid var(--ink);outline-offset:2px}
`;
  function render(d){
    validate(d);
    const original=d.photos.find(p=>p.role===roles[0]),look=d.photos.find(p=>p.role===roles[1]);
    const photo=p=>'<figure><img src="'+p.image+'" alt="'+esc(p.caption)+'"><figcaption><b>'+esc(p.role)+'</b> '+esc(p.caption)+(p.role!==roles[1]?' · <a href="'+esc(p.url||d.source)+'">출처</a>':'')+'</figcaption></figure>';
    const sections=roles.map(role=>{const items=d.photos.filter(p=>p!==original&&p!==look&&p.role===role);return items.length?'<section><h2>'+esc(role)+'</h2><div class="pair">'+items.map(photo).join('')+'</div></section>':'';}).join('');
    return '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(d.name)+' · Dolce Primavera</title><style>'+detailStyles+'</style><header>Dolce Primavera</header><small>'+esc(d.brand)+'</small><h1>'+esc(d.name)+'</h1><p>'+esc(d.observed)+'</p><div class="pair">'+photo(original)+photo(look)+'</div><section><h2>'+esc(d.scene)+'에 이렇게 입어요</h2><p>'+esc(d.color)+' · '+esc(d.pairing)+'</p><p>'+esc(d.palette)+'</p><p>'+esc(d.shape)+'</p></section>'+sections+(d.specs?'<section><h2>상품 정보</h2><p>'+esc(d.specs)+'</p></section>':'')+'<footer><a href="'+esc(d.source)+'">'+esc(d.sourceType)+'</a> · 내부 검토본'+(d.pending?'<p>'+esc(d.pending)+'</p>':'')+'</footer></html>';
  }
  const engine = {roles,fields,validImage,validUrl,validate,render};
  if (typeof module !== 'undefined' && module.exports) module.exports = engine;
  else globalThis.DPDetails = engine;
})();
