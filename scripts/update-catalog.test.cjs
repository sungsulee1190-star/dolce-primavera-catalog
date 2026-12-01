'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {publicData,publicProduct,update}=require('./update-catalog.cjs');
const stamp='2026-12-02T00:00:00Z';
const p={id:'Logan:sample',brand:'Logan',name:'공식 샘플',url:'https://www.instagram.com/logan_bin/p/sample/',posted_at:'2026-11-24',
  whole_cost:43000,mobile:'010-0000-0000',image_urls:['https://cdninstagram.com/v/img.jpg?sig=x'],description_sha256:'a'.repeat(64)};
const st=()=>({version:1,updated_at:stamp,channels:{},products:[],history:[]});
test('공식 링크와 공개 필드만 통과한다',()=>{
  const row=publicProduct(p);assert.deepEqual(Object.keys(row).sort(),['id','brand','name','url','posted_at','first_seen','updated_at','change'].sort());
  assert.equal(publicProduct({...p,url:p.url+'?sig=x'}),null);assert.equal(publicProduct({...p,name:'샘플 010-1234-5678'}),null);
  const state=st();state.products=[p];state.channels.Logan={status:'error',note:'개인 연락처',wholesale:43000};
  const raw=JSON.stringify(publicData(state));assert.doesNotMatch(raw,/010-|개인 연락처|image_urls|description_sha256|wholesale|sig=x/);
});
test('서명 변경·지문 초기화는 수정으로 기록하지 않고 실제 설명 변경과 과거 행을 보존한다',()=>{
  const state=st(),cache={};const add=(records,at=stamp)=>update(state,cache,'Logan',{records,status:records.length?'ok':'error'},at);
  add([p]);add([{...p,image_urls:['https://another.cdninstagram.com/v/img.jpg?sig=changed']}]);
  assert.equal(state.history.length,1);add([{...p,description_sha256:'b'.repeat(64)}],'2026-12-03T00:00:00Z');
  assert.deepEqual(state.history.at(-1).fields,['description']);const before=JSON.stringify(state.products);
  add([]);assert.equal(state.channels.Logan.status,'error');assert.equal(JSON.stringify(state.products),before);
  const recovered=publicData(state);update(recovered,{},'Logan',{records:[p],status:'ok'},stamp);assert.equal(recovered.channels.Logan.changed_count,0);
});
test('실제 공개 카탈로그가 허용된 데이터 구조에 정확히 맞는다',()=>{
  const file=path.resolve(__dirname,'../data/sourcing.json');
  const actual=JSON.parse(fs.readFileSync(file,'utf8'));assert.deepEqual(publicData(actual),actual);
  assert.ok(actual.products.length>0);assert.equal(new Set(actual.products.map(p=>p.id)).size,actual.products.length);
  assert.ok(actual.products.every(p=>p.name&&p.url&&p.first_seen&&p.updated_at));
});

test('공식 공개 임베드는 로건 소유 상위 게시물의 상품명과 사진만 사용한다',()=>{
 const {loganEmbedRecords}=require('./public-feeds.cjs');
 const post={__typename:'GraphSidecar',shortcode:'CodeABC1',owner:{username:'logan_bin',is_private:false},display_url:'https://img.cdninstagram.com/v/test.jpg',taken_at_timestamp:1795512828,
   edge_media_to_caption:{edges:[{node:{text:'2026 F/W “투어 코위찬“ 출고'}}]}, edge_sidecar_to_children:{edges:[{node:{shortcode:'ChildABC'}}]}};
 const html=rows=>JSON.stringify({contextJSON:JSON.stringify({context:{username:'logan_bin',graphql_media:rows.map(shortcode_media=>({shortcode_media}))}})});
 assert.deepEqual(loganEmbedRecords(html([post,{...post,owner:{username:'other',is_private:false}},{...post,owner:{username:'logan_bin',is_private:true}}])).map(x=>[x.id,x.name,x.posted_at]),[['Logan:CodeABC1','투어 코위찬','2026-11-24']]);
 assert.deepEqual(loganEmbedRecords('<html>로그인</html>'),[]);
});
