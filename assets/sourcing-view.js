(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const brands = ['Laine', 'Logan'];
  const states = {ok: '수집 완료', partial: '일부 수집', error: '수집 실패'};
  const changes = {new: '신규', updated: '변경', unchanged: '유지'};
  const format = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
  });
  const el = (tag, text = '') => {
    const element = document.createElement(tag);
    element.textContent = text;
    return element;
  };
  const time = value => {
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(date.valueOf()) ? '' : format.format(date);
  };
  function sourceUrl(value) {
    try {
      const u = new URL(value);
      return u.protocol === 'https:' && ['story.kakao.com','instagram.com','www.instagram.com'].includes(u.hostname) ? u.href : '';
    } catch { return ''; }
  }
  let data;
  function accept(value) {
    if (value?.version !== 1 || !value.channels || !Array.isArray(value.products)) throw new Error('파일 형식을 확인하세요.');
    if (!brands.every(brand => value.channels[brand] && Object.hasOwn(states,value.channels[brand].status))) throw new Error('거래처 상태를 확인하세요.');
    if (!value.products.every(record => brands.includes(record?.brand) && typeof record?.name === 'string' && typeof record?.url === 'string')) throw new Error('상품 기록을 확인하세요.');
    data = value;
  }
  function showList() {
    const target = byId('source-list');
    target.replaceChildren();
    if (!data) return;
    const filter = byId('source-filter').value;
    for (const brand of brands) {
      const records = data.products.filter(p=>p.brand===brand && (filter==='all' || p.change===filter));
      records.sort((a,b) => String(b.updated_at||'').localeCompare(String(a.updated_at||'')) || a.name.localeCompare(b.name,'ko'));
      const group = el('details'); group.open = true;
      const heading=el('summary'); heading.append(el('b',brand),el('span',records.length+'개 게시물')); group.append(heading);
      if (!records.length) {
        const note = el('p', '이 조건에 맞는 보관 게시물이 없습니다.'); note.className='rowtext'; group.append(note);
      }
      for (const item of records) {
        const line=el('div'); line.className='rowtext';
        line.append(el('b',item.name));
        const stamp=time(item.posted_at);
        line.append(el('div',[changes[item.change]||'기록됨',stamp&&'게시 '+stamp].filter(Boolean).join(' · ')));
        const url=sourceUrl(item.url);
        if (url) {
          const tools=el('div'); tools.className='tools';
          const source=el('a','상품 원문'); source.href=url;
          const create=el('a','이 상품으로 상세 만들기');
          const params=new URLSearchParams({brand:item.brand,name:item.name,source:url});
          create.href='generator.html?'+params.toString(); tools.append(source,create); line.append(tools);
        }
        group.append(line);
      }
      target.append(group);
    }
  }
  function showHistory() {
    const target=byId('history-rows'); target.replaceChildren();
    const records=Array.isArray(data.history) ? data.history : [];
    byId('history-count').textContent=records.length+'건';
    if(!records.length) { target.append(el('p','보관된 변경 이력이 없습니다.')); return; }
    const labels={description:'설명',image_urls:'사진',name:'상품명',posted_at:'게시 시각',url:'원문 주소'};
    const ordered=[...records].sort((a,b)=>String(b.at||'').localeCompare(String(a.at||'')));
    let visible=0;
    const more=el('button','이력 더 보기');
    more.type='button';
    function appendPage(){
      const end=Math.min(visible+30,ordered.length);
      for(const record of ordered.slice(visible,end)){
        const fields=Array.isArray(record.fields)?record.fields.map(f=>labels[f]||f).join(', '):'';
        const line=el('div'); line.className='rowtext';
        line.append(el('strong',record.name),el('div',[record.brand,changes[record.kind]||'기록',time(record.at),fields].filter(Boolean).join(' · ')));
        target.append(line);
      }
      visible=end;
      if(visible<ordered.length)target.append(more);else more.remove();
    }
    more.onclick=appendPage;
    appendPage();
  }
  function show(status) {
    showHistory();
    byId('sourcing-summary').textContent=status+' · 기준 '+(time(data.updated_at)||'시각 미기록')+' (한국시간)';
    for (const brand of brands) {
      const ch=data.channels[brand];
      const counts=ch.status==='error' ? '' : ' · 신규 '+ch.new_count+'건 / 변경 '+ch.changed_count+'건';
      const last=ch.status==='ok' ? '' : ch.last_success ? ' 최근 성공 '+time(ch.last_success)+'.' : ' 성공 기록 없음.';
      byId('status-'+brand).textContent=states[ch.status]+' · '+(time(ch.checked_at)||'점검 시각 미기록')+counts+'. '+(ch.note||'')+last;
    }
    showList();
  }
  byId('source-filter').addEventListener('change',showList);
  async function readFeed(url) {
    const response = await fetch(url, {cache:'no-store',signal:AbortSignal.timeout(10000)});
    if (!response.ok) throw new Error('응답 '+response.status);
    accept(await response.json());
  }
  async function load() {
    if(location.protocol!=='file:') {
      if(location.hostname==='sungsulee1190-star.github.io'){
        try{
          const bucket=Math.floor(Date.now()/300000);
          await readFeed('https://raw.githubusercontent.com/sungsulee1190-star/dolce-primavera-catalog/main/data/sourcing.json?v='+bucket);
          show('최신 수집 파일'); return;
        }catch{/* 사이트에 함께 배포한 공개 사본을 사용한다. */}
      }
      try{ await readFeed('data/sourcing.json'); show('사이트에 보관한 수집 파일'); return; }catch{/* 로컬 사본을 읽는다. */}
    }
    try{
      accept(JSON.parse(byId('local-sourcing').textContent));
      show('보관 시점의 수집 결과');
    }catch{ byId('sourcing-summary').textContent='수집 결과를 불러올 수 없습니다. 거래처 원문을 열어 주세요.'; }
  }
  load();
})();
