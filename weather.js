/* CameraApp v1.1.1 - 気象情報・月相アイコン */
(function(root){
'use strict';

const KEY='CameraApp.weather.v1';
const TTL=15*60*1000;
const FRESH=30*60*1000;
const vars=('temperature_2m,relative_humidity_2m,dew_point_2m,'+
 'weather_code,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,'+
 'wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility,precipitation,pressure_msl').split(',');

const num=x=>typeof x==='number'&&Number.isFinite(x)?x:null;
const format=(x,unit='',digits=0)=>num(x)===null?'—':x.toFixed(digits)+unit;

const jstFormatter=new Intl.DateTimeFormat('ja-JP',{
 timeZone:'Asia/Tokyo',
 month:'2-digit',
 day:'2-digit',
 hour:'2-digit',
 minute:'2-digit',
 hourCycle:'h23'
});

const jst=t=>jstFormatter.format(t);

const windDir=x=>num(x)===null?'—':
 ['北','北東','東','南東','南','南西','西','北西']
 [Math.round(((x%360)+360)/45)%8];

const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({
 '&':'&amp;',
 '<':'&lt;',
 '>':'&gt;',
 '"':'&quot;',
 "'":'&#39;'
}[c]));

/* 撮影地点 */

function locationKey(l){
 if(
  !l||
  num(l.lat)===null||
  num(l.lon)===null||
  Math.abs(l.lat)>90||
  Math.abs(l.lon)>180
 )return null;

 return l.lat.toFixed(3)+','+l.lon.toFixed(3);
}

/* 気象API */

function apiURL(key){
 const [lat,lon]=key.split(',');

 const p=new URLSearchParams({
  latitude:lat,
  longitude:lon,
  current:vars.join(','),
  hourly:vars.join(','),
  timezone:'Asia/Tokyo',
  timeformat:'unixtime',
  wind_speed_unit:'ms',
  forecast_days:'16',
  past_days:'1'
 });

 return 'https://api.open-meteo.com/v1/forecast?'+p;
}

/* 天候分類 */

function weatherGroup(code,cloud){

 if(code===0)return '晴天';
 if(code===1||code===2)return '薄曇り';
 if(code===3)return '曇天';
 if([45,48].includes(code))return '霧';

 if([71,73,75,77,85,86].includes(code)){
  return '雪';
 }

 if(
  [51,53,55,56,57,61,63,65,66,67,
   80,81,82,95,96,99].includes(code)
 ){
  return '雨';
 }

 return num(cloud)===null?null:
  cloud<=20?'晴天':
  cloud<=65?'薄曇り':
  '曇天';
}

/* 月の計算情報を取得 */

function moonInfo(ctx){

 if(
  !locationKey(ctx.location)||
  !Number.isFinite(ctx.time)
 )return null;

 try{

  const m=root.Astro.moon(
   ctx.time,
   ctx.location.lat,
   ctx.location.lon
  );

  if(
   Number.isFinite(m.illum)&&
   Number.isFinite(m.phase)
  )return m;

 }catch{}

 return null;
}

/* SVGアイコン共通設定 */

function svgIcon(inner,size=58){

 return '<svg xmlns="http://www.w3.org/2000/svg" '+
  'viewBox="0 0 64 64" '+
  'width="'+size+'" height="'+size+'" '+
  'aria-hidden="true" fill="none" '+
  'stroke="currentColor" stroke-width="2.2" '+
  'stroke-linecap="round" stroke-linejoin="round" '+
  'style="display:block;color:var(--accent);flex-shrink:0">'+
  inner+
  '</svg>';
}

/* 月相の描画 */

function moonDisk(m,x=32,y=32,r=23){

 if(!m)return '';

 const k=Math.round(
  Math.max(0,Math.min(1,m.illum))*10000
 )/10000;

 const phase=((m.phase%360)+360)%360;

 const outer=phase<180?1:0;

 const inner=k>=.5?outer:1-outer;

 const top=y-r;
 const bottom=y+r;

 const rx=+(r*Math.abs(2*k-1)).toFixed(4);

 let lit='';

 if(k>=.999999){

  lit='<circle cx="'+x+'" cy="'+y+
   '" r="'+r+
   '" fill="currentColor" stroke="none"/>';

 }else if(k>.000001){

  const path=
   'M '+x+' '+top+
   ' A '+r+' '+r+' 0 0 '+outer+
   ' '+x+' '+bottom+
   (
    rx===0
     ?' L '+x+' '+top
     :' A '+rx+' '+r+' 0 0 '+inner+
      ' '+x+' '+top
   )+
   ' Z';

  lit='<path d="'+path+
   '" fill="currentColor" stroke="none"/>';

 }

 return '<circle cx="'+x+
  '" cy="'+y+
  '" r="'+r+
  '" fill="var(--panel2)" stroke="none"/>'+
  lit+
  '<circle cx="'+x+
  '" cy="'+y+
  '" r="'+r+
  '" stroke-width="1.5"/>';

}

/* 太陽マーク */

function sunIcon(x,y,r){

 let p='<circle cx="'+x+
  '" cy="'+y+
  '" r="'+r+'"/>';

 for(let i=0;i<8;i++){

  const a=i*Math.PI/4;

  const pt=d=>[
   +(x+Math.cos(a)*d).toFixed(2),
   +(y+Math.sin(a)*d).toFixed(2)
  ].join(' ');

  p+='<path d="M '+pt(r+5)+
   ' L '+pt(r+10)+'"/>';

 }

 return p;
}

/* 天気マーク */

function weatherIcon(code,group,ctx,m){

 const night=
  Number.isFinite(ctx.sunAlt)&&
  ctx.sunAlt<-.833;

 const cloud=
  '<path d="M 15 43 A 9 9 0 0 1 15 25 '+
  'A 14 14 0 0 1 42 24 A 10 10 0 0 1 48 43 Z" '+
  'fill="var(--panel)"/>';

 const lowCloud=
  '<path d="M 15 49 A 9 9 0 0 1 15 31 '+
  'A 14 14 0 0 1 42 30 A 10 10 0 0 1 48 49 Z" '+
  'fill="var(--panel)"/>';

 const star=
  '<path d="M 52 6 V 14 M 48 10 H 56" '+
  'stroke-width="1.6"/>';

 let body='';

 if([95,96,99].includes(code)){

  /* 雷雨 */

  body=cloud+
   '<path d="M 33 43 L 26 53 H 34 '+
   'L 30 61 L 42 49 H 34 L 38 43"/>';

 }else if(group==='晴天'){

  /* 晴天 */

  body=night
   ?(
    m
     ?moonDisk(m,29,33,21)+star
     :star+
      '<path d="M 17 23 V 33 M 12 28 H 22 '+
      'M 41 42 V 50 M 37 46 H 45"/>'
   )
   :sunIcon(32,32,16);

 }else if(group==='薄曇り'){

  /* 薄曇り */

  body=(
   night
    ?(m?moonDisk(m,39,21,14)+star:star)
    :sunIcon(38,22,12)
  )+lowCloud;

 }else if(group==='曇天'){

  body=cloud;

 }else if(group==='雨'){

  body=cloud+
   '<path d="M 20 48 L 16 56 '+
   'M 33 48 L 29 56 M 46 48 L 42 56"/>';

 }else if(group==='雪'){

  body=cloud+
   '<path d="M 21 48 V 58 '+
   'M 17 51 L 25 55 M 25 51 L 17 55 '+
   'M 43 48 V 58 M 39 51 L 47 55 '+
   'M 47 51 L 39 55"/>';

 }else if(group==='霧'){

  body=cloud+
   '<path d="M 9 49 H 55 M 15 56 H 49"/>';

 }else{

  /* 天候不明 */

  body=
   '<circle cx="32" cy="32" r="21"/>'+
   '<path d="M 26 24 Q 26 17 33 17 '+
   'Q 41 17 41 25 Q 41 30 32 34 V 39"/>'+
   '<circle cx="32" cy="46" r="1" '+
   'fill="currentColor"/>';

 }

 return svgIcon(body);
}

/* 撮影準備の月欄に月相を表示 */

function paintMoon(m){

 if(!m)return;

 const h=Array.from(
  document.querySelectorAll('#daily .prep-grid h2')
 ).find(x=>x.textContent.trim()==='月');

 if(!h)return;

 let el=h.querySelector('[data-camera-moon]');

 if(!el){

  el=document.createElement('span');

  el.dataset.cameraMoon='1';

  h.classList.add('flex');

  h.appendChild(el);

 }

 const icon=svgIcon(moonDisk(m),42);

 if(el.dataset.moonHTML!==icon){

  el.innerHTML=icon;

  el.dataset.moonHTML=icon;

  el.title='月相の模式表示・照明率 '+
   Math.round(m.illum*100)+'%';

 }

}

/* 指定日時の気象データ */

function rowAt(data,ctx){

 if(!data||!Number.isFinite(ctx.time)){
  return null;
 }

 if(
  ctx.mode==='now'&&
  Number.isFinite(data.current?.time)
 ){

  return {
   time:data.current.time*1000,
   values:data.current,
   kind:'現在の気象モデル値'
  };

 }

 const times=data.hourly?.time;

 if(!Array.isArray(times)||!times.length){
  return null;
 }

 const target=ctx.time/1000;

 let index=-1;
 let diff=Infinity;

 times.forEach((v,i)=>{

  if(
   Number.isFinite(v)&&
   Math.abs(v-target)<diff
  ){

   diff=Math.abs(v-target);
   index=i;

  }

 });

 if(index<0||diff>1800)return null;

 const values={};

 vars.forEach(k=>{
  values[k]=num(data.hourly[k]?.[index]);
 });

 return {
  time:times[index]*1000,
  values,
  kind:ctx.time>Date.now()
   ?'指定日時の予報'
   :'指定日時の気象モデル値'
 };

}

/* データの鮮度 */

function isFresh(record,row,ctx,now=Date.now()){

 return !!(
  record&&
  row&&
  Number.isFinite(record.fetched)&&
  now-record.fetched>=0&&
  now-record.fetched<=FRESH&&
  (
   ctx.mode!=='now'||
   Math.abs(row.time-now)<=FRESH
  )
 );

}

/* 結露の目安 */

function dewHint(v){

 const t=num(v.temperature_2m);
 const d=num(v.dew_point_2m);

 if(t===null||d===null){
  return '露点情報なし';
 }

 const gap=t-d;

 return '気温と露点の差 '+
  format(gap,'℃',1)+'：'+
  (
   gap<=2?'結露に注意':
   gap<=4?'レンズの曇りを確認':
   '差が比較的大きい'
  );

}

/* 星空と雲量 */

function cloudHint(v){

 const c=num(v.cloud_cover);

 return c===null?'雲量データなし':
  c<=20?'雲が少ない傾向':
  c<=50?'雲の切れ間を確認':
  c<=80?'雲が多い傾向':
  '雲による遮蔽に注意';

}

/* 設定保存 */

let prefs={
 enabled:false,
 auto:false,
 records:{}
};

let bridge=null;

let pending=new Set();
let retry={};
let errors={};
let lastEffective=null;

try{

 const s=JSON.parse(
  localStorage.getItem(KEY)||'null'
 );

 if(s&&typeof s==='object'){

  prefs={
   enabled:s.enabled===true,
   auto:s.auto===true,
   records:s.records||{}
  };

 }

}catch{}

function save(){

 try{

  localStorage.setItem(
   KEY,
   JSON.stringify(prefs)
  );

 }catch{}

}

/* 現在の取得状態 */

function snapshot(){

 const ctx=bridge?.context()||{};

 const key=locationKey(ctx.location);

 const record=key&&prefs.records[key];

 const row=rowAt(record?.data,ctx);

 const fresh=isFresh(record,row,ctx);

 return {
  ctx,
  key,
  record,
  row,
  fresh,
  group:row
   ?weatherGroup(
     row.values.weather_code,
     row.values.cloud_cover
    )
   :null
 };

}

/* 推奨設定への天候反映 */

function effectiveWeather(fallback){

 const s=snapshot();

 return prefs.enabled&&
  prefs.auto&&
  s.fresh&&
  s.group
   ?s.group
   :fallback;

}

/* 気象情報の取得 */

async function refresh(key,force=false){

 if(
  !prefs.enabled||
  !key||
  pending.has(key)||
  navigator.onLine===false
 )return;

 const now=Date.now();

 const old=prefs.records[key];

 if(
  !force&&
  (
   now-(old?.fetched||0)<TTL||
   now<(retry[key]||0)
  )
 )return;

 pending.add(key);

 delete errors[key];

 const controller=new AbortController();

 const timer=setTimeout(
  ()=>controller.abort(),
  12000
 );

 paint();

 try{

  const response=await fetch(apiURL(key),{
   signal:controller.signal,
   cache:'no-store',
   credentials:'omit'
  });

  if(!response.ok){
   throw Error('HTTP '+response.status);
  }

  const data=await response.json();

  if(
   data.error||
   !Array.isArray(data.hourly?.time)||
   !data.hourly.time.length
  ){

   throw Error('invalid response');

  }

  prefs.records[key]={
   fetched:Date.now(),
   data
  };

  const newest=Object.entries(prefs.records)
   .sort((a,b)=>b[1].fetched-a[1].fetched)
   .slice(0,3);

  prefs.records=Object.fromEntries(newest);

  delete retry[key];

  save();

 }catch{

  errors[key]='気象情報を取得できませんでした。';

  retry[key]=Date.now()+120000;

 }finally{

  clearTimeout(timer);

  pending.delete(key);

  tick();

 }

}

/* 気象情報カード */

function cardHTML(s,m){

 const {
  ctx,key,record,row,fresh,group
 }=s;

 const waiting=key&&pending.has(key);

 const status=
  waiting?'取得中':
  !key?'地点未設定':
  !prefs.enabled?'自動取得停止':
  navigator.onLine===false?'オフライン':
  errors[key]?'取得失敗':
  row?(fresh?'取得済み':'前回の情報'):
  '未取得';

 let html=

  '<div class="section-title">'+
   '<h2>撮影地の気象情報</h2>'+
   '<span class="pill">'+esc(status)+'</span>'+
  '</div>'+

  '<p class="caption">'+
   '許可すると、地点の緯度・経度（小数第3位まで）を'+
   'Open-Meteoへ送信し、約15分間隔で更新します。'+
  '</p>'+

  '<div class="flex wrap">'+

   '<button class="'+
    (prefs.enabled?'tiny outline':'primary')+
    '" data-wx="toggle">'+
    (
     prefs.enabled
      ?'自動取得を停止'
      :'気象取得を許可'
    )+
   '</button>'+

   '<button class="tiny outline" data-wx="refresh" '+
    (!prefs.enabled||!key||waiting?'disabled':'')+
   '>今すぐ更新</button>'+

   '<label>'+
    '<input type="checkbox" data-wx="auto" '+
    (prefs.auto?'checked':'')+
    (!prefs.enabled?' disabled':'')+
    '> 天候を自動反映'+
   '</label>'+

  '</div>';

 if(!key){

  html+=
   '<p class="caption">'+
   '先にGPSまたは手動で撮影地点を指定してください。'+
   '</p>';

 }else if(!row){

  html+=
   '<p class="caption">'+
   esc(
    errors[key]||
    (
     record
      ?'指定日時は取得範囲外です（過去1日〜最大16日程度）。'
      :'気象情報はまだ取得されていません。'
    )
   )+
   '</p>';

 }

 if(row){

  const v=row.values;

  const label=
   [95,96,99].includes(v.weather_code)
    ?'雷雨'
    :group||'天候不明';

  const items=[

   ['湿度',format(v.relative_humidity_2m,'%')],

   ['露点',format(v.dew_point_2m,'℃',1)],

   ['雲量',format(v.cloud_cover,'%')],

   ['低層雲',format(v.cloud_cover_low,'%')],

   ['中層雲',format(v.cloud_cover_mid,'%')],

   ['高層雲',format(v.cloud_cover_high,'%')],

   ['風速',format(v.wind_speed_10m,'m/s',1)],

   ['風向',windDir(v.wind_direction_10m)],

   [
    '最大瞬間風速の目安',
    format(v.wind_gusts_10m,'m/s',1)
   ],

   [
    '視程',
    num(v.visibility)===null
     ?'—'
     :format(v.visibility/1000,'km',1)
   ],

   ['降水量',format(v.precipitation,'mm',1)],

   ['海面気圧',format(v.pressure_msl,'hPa',1)]

  ];

  const star=
   Number.isFinite(ctx.sunAlt)&&ctx.sunAlt>-18
    ?'天文上の夜間ではありません。'
    :'星空：'+cloudHint(v);

  html+=

   '<div class="line"></div>'+

   '<span class="caption">'+
    esc(row.kind+' · '+jst(row.time)+' JST')+
   '</span>'+

   '<div class="flex" '+
    'style="justify-content:flex-start;gap:14px;margin:8px 0">'+

    weatherIcon(
     v.weather_code,
     group,
     ctx,
     m
    )+

    '<div>'+

     '<strong style="font-size:30px;color:var(--accent)">'+
      format(v.temperature_2m,'℃',1)+
     '</strong>'+

     '<div><b>'+esc(label)+'</b></div>'+

    '</div>'+

   '</div>'+

   '<div class="cols">'+

    items.map(([n,val])=>

     '<div class="value-box">'+

      '<span>'+esc(n)+'</span>'+

      '<strong style="font-size:20px">'+
       esc(val)+
      '</strong>'+

     '</div>'

    ).join('')+

   '</div>'+

   '<p class="caption">'+

    esc(star)+'<br>'+

    esc(dewHint(v))+'<br>'+

    '取得：'+esc(jst(record.fetched))+' JST'+

    (
     !fresh
      ?' ／ 古い可能性があるため自動反映しません。'
      :''
    )+

   '</p>'+

   '<button class="outline" data-wx="apply" '+
    (!group?'disabled':'')+
   '>この天候を手動で反映</button>'+

   '<p class="caption">'+
    '夜間の晴天・薄曇りでは計算上の月相を表示します。'+
    '月の傾き・地平線上に見えるかどうかは表していません。'+
    '雲量・結露の評価は参考情報です。'+
    '風速は地上10mのモデル値、露点は地上2mの推定値です。'+
    'レンズ温度や光害などは測定していません。'+
   '</p>';

 }

 return html+

  '<div class="caption">'+

   '気象モデルによる推定・予報値（実測ではありません）。'+
   'データ提供：'+

   '<a href="https://open-meteo.com/" '+
   'target="_blank" rel="noopener">Open-Meteo</a>'+

   '（<a href="https://creativecommons.org/licenses/by/4.0/" '+
   'target="_blank" rel="noopener">CC BY 4.0</a>）'+

  '</div>';

}

/* カードの配置 */

function mount(id,before){

 let el=document.getElementById(id);

 const anchor=document.getElementById(before);

 if(!el&&anchor){

  el=document.createElement('div');

  el.id=id;

  el.className='card';

  anchor.before(el);

 }

 return el;
}

/* 画面更新 */

function paint(){

 if(!bridge)return;

 const s=snapshot();

 if(s.ctx.tab==='prep'){

  const m=moonInfo(s.ctx);

  paintMoon(m);

  const el=mount(
   'weatherPanel',
   'daily'
  );

  if(!el)return;

  const next=cardHTML(s,m);

  if(el.dataset.weatherHTML!==next){

   el.innerHTML=next;

   el.dataset.weatherHTML=next;

  }

 }

 if(s.ctx.tab==='recommend'){

  const el=mount(
   'weatherRecNote',
   'recResult'
  );

  if(!el)return;

  const auto=prefs.enabled&&prefs.auto;

  const good=auto&&s.fresh&&s.group;

  const note=

   good
    ?'自動天候：'+s.group+
     '（'+jst(s.row.time)+' JST）'

    :auto
     ?'自動天候：データ未取得または古いため手動設定を使用'

     :'天候：手動設定を使用';

  const next=

   '<div class="flex wrap">'+

    '<div class="caption">'+
     esc(note)+
    '</div>'+

    '<button class="tiny outline" data-wx="prep">'+
     '気象情報の設定'+
    '</button>'+

   '</div>'+

   '<small>'+
    '設定を個別調整中は自動再計算を保留します。'+
    '手動で天候を選ぶと自動反映は停止します。'+
   '</small>';

  if(el.dataset.weatherHTML!==next){

   el.innerHTML=next;

   el.dataset.weatherHTML=next;

  }

 }

}

/* 定期更新 */

function tick(){

 if(!bridge)return;

 const s=snapshot();

 if(
  !document.hidden&&
  (
   s.ctx.tab==='prep'||
   s.ctx.tab==='recommend'
  )
 ){

  refresh(s.key);

 }

 const value=effectiveWeather(s.ctx.weather);

 const change=(
  lastEffective!==null&&
  lastEffective!==value
 );

 lastEffective=value;

 if(change)bridge.recalculate();

 paint();

}

/* アプリとの連携 */

function start(api){

 if(bridge)return;

 bridge=api;

 lastEffective=effectiveWeather(
  bridge.context().weather
 );

 document.addEventListener('click',e=>{

  const b=e.target.closest?.('[data-wx]');

  if(!b)return;

  const s=snapshot();

  switch(b.dataset.wx){

   case 'toggle':

    prefs.enabled=!prefs.enabled;

    if(!prefs.enabled){
     prefs.auto=false;
    }

    save();

    tick();

    break;

   case 'refresh':

    refresh(s.key,true);

    break;

   case 'apply':

    if(s.group){

     prefs.auto=false;

     save();

     bridge.setManualWeather(s.group);

     lastEffective=s.group;

     tick();

    }

    break;

   case 'prep':

    bridge.openPrep();

    break;

  }

 });

 document.addEventListener('change',e=>{

  if(e.target.dataset?.wx==='auto'){

   prefs.auto=prefs.enabled&&e.target.checked;

   save();

   tick();

  }else if(
   e.target.id==='weather'&&prefs.auto
  ){

   prefs.auto=false;

   save();

  }

 },true);

 window.addEventListener('online',tick);

 window.addEventListener('offline',tick);

 document.addEventListener(
  'visibilitychange',
  ()=>{
   if(!document.hidden)tick();
  }
 );

 tick();

 setInterval(tick,1000);

}

/* 外部公開 */

const api={
 start,
 effectiveWeather,
 locationKey,
 apiURL,
 weatherGroup,
 rowAt,
 isFresh,
 dewHint,
 cloudHint,
 moonInfo,
 moonDisk,
 weatherIcon
};

root.CameraWeather=api;

if(typeof module!=='undefined'){
 module.exports=api;
}

})(typeof window!=='undefined'?window:globalThis);
