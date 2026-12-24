(() => {
'use strict';
const cfg=window.HASSUURI_CONFIG || {};
const db=window.supabase?.createClient(cfg.supabaseUrl,cfg.supabasePublishableKey);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dialog=document.createElement('dialog'); dialog.className='mp-dialog';
dialog.innerHTML='<div class="mp-head"><strong>Хассуурь сан · Гишүүний булан</strong><button type="button" class="mp-close" aria-label="Хаах">×</button></div><div class="mp-body"></div>';
document.body.append(dialog);
const body=dialog.querySelector('.mp-body');
dialog.querySelector('.mp-close').onclick=()=>dialog.close();
const msg=(s)=>{const n=body.querySelector('.mp-msg');if(n)n.textContent=s;};
const safeUrl=s=>{try{const u=new URL(s);return ['https:','http:'].includes(u.protocol)?u.href:'';}catch{return '';}};
const level=h=>h>=100?'Манлайлагч':h>=50?'Идэвхтэй волонтер':h>=20?'Туршлагатай волонтер':h>=5?'Суралцагч волонтер':'Шинэ волонтер';
const next=h=>[5,20,50,100].find(x=>x>h);
function auth(signup=false){
body.innerHTML=`<h2>${signup?'Бүртгэл үүсгэх':'Гишүүн нэвтрэх'}</h2><p>Гишүүнээр зөвшөөрөгдсөн хүсэлтэд бичсэн и-мэйлээ ашиглана уу.</p><form class="mp-form"><label>И-мэйл<input name="email" type="email" required autocomplete="email"></label><label>Нууц үг<input name="password" type="password" required minlength="6" autocomplete="${signup?'new-password':'current-password'}"></label><button>${signup?'Бүртгүүлэх':'Нэвтрэх'}</button></form><p class="mp-msg" role="status"></p><button class="mp-secondary" data-switch>${signup?'Нэвтрэх хэсэг рүү':'Шинэ бүртгэл үүсгэх'}</button>${signup?'':'<button class="mp-secondary" data-reset>Нууц үг мартсан</button>'}`;
body.querySelector('[data-switch]').onclick=()=>auth(!signup);
body.querySelector('[data-reset]')?.addEventListener('click',async()=>{
const email=body.querySelector('[name=email]').value.trim();
if(!email){msg('И-мэйлээ оруулна уу.');return;}
const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:location.origin+'/?member-recovery=1'});
msg(error?error.message:'Нууц үг сэргээх холбоосыг и-мэйлээр илгээлээ.');
});
body.querySelector('form').onsubmit=async e=>{
e.preventDefault();const f=new FormData(e.target);const b=e.target.querySelector('button');b.disabled=true;
try{
const credentials={email:f.get('email').trim(),password:f.get('password')};
const {data,error}=signup?await db.auth.signUp(credentials):await db.auth.signInWithPassword(credentials);
if(error)throw error;
if(!data.session){msg('И-мэйлээ баталгаажуулсны дараа нэвтэрнэ үү.');return;}
await profile();
}catch(err){msg(err.message);}finally{b.disabled=false;}
};
}
async function profile(){
body.innerHTML='<p>Уншиж байна…</p>';
const {data:session}=await db.auth.getSession();
if(!session.session){auth();return;}
const {data:admin}=await db.rpc('is_site_admin');
const {data:rows,error}=await db.rpc('portal_my_profile');
const p=rows?.[0];
if(error||!p){
body.innerHTML=`<h2>Гишүүний бүртгэл</h2><p>${esc(error?.message||'Зөвшөөрөгдсөн бүртгэл олдсонгүй.')}</p><p>Хүсэлтэд оруулсан и-мэйл болон админы зөвшөөрлийг шалгана уу.</p><button data-out>Гарах</button>${admin?'<button data-manage>Гишүүд удирдах</button>':''}`;
bindCommon();return;
}
const result=await db.from('member_portal_activities').select('*').eq('application_id',p.application_id).order('activity_date',{ascending:false});
const items=result.data||[], hours=items.reduce((a,r)=>a+Number(r.hours),0), n=next(hours);
body.innerHTML=`<h2>${esc(p.full_name||'Гишүүн')}</h2><p>${esc(p.email)}</p><div class="mp-stats"><div><b>${hours.toFixed(1)}</b><small>Нийт цаг</small></div><div><b>${items.length}</b><small>Оролцсон ажил</small></div><div><b>${esc(level(hours))}</b><small>Түвшин</small></div></div>${n?`<p>Дараагийн түвшин хүртэл ${Math.max(0,n-hours).toFixed(1)} цаг</p><progress max="${n}" value="${hours}"></progress>`:''}<h3>Ажил, амжилт, сертификат</h3>${result.error?`<p>${esc(result.error.message)}</p>`:items.length?items.map(r=>`<article class="mp-record"><strong>${esc(r.activity_title)}</strong><p>${esc(r.activity_date)} · ${esc(r.hours)} цаг</p><p>${esc(r.achievement||'')}</p>${safeUrl(r.certificate_url)?`<a href="${esc(safeUrl(r.certificate_url))}" target="_blank" rel="noopener">Сертификат үзэх ↗</a>`:''}</article>`).join(''):'<p>Одоогоор бүртгэгдсэн ажил алга.</p>'}<div class="mp-actions"><button data-out>Гарах</button>${admin?'<button data-manage>Гишүүд удирдах</button>':''}</div>`;
bindCommon();
}
function bindCommon(){
body.querySelector('[data-out]')?.addEventListener('click',async()=>{await db.auth.signOut();auth();});
body.querySelector('[data-manage]')?.addEventListener('click',manage);
}
async function manage(){
body.innerHTML='<p>Гишүүдийг уншиж байна…</p>';
const {data,error}=await db.rpc('portal_admin_members');
if(error){body.innerHTML=`<p>${esc(error.message)}</p><button data-back>Буцах</button>`;body.querySelector('[data-back]').onclick=profile;return;}
body.innerHTML=`<h2>Гишүүдийн ажил бүртгэх</h2><p>Зөвшөөрөгдсөн гишүүнийг сонгож цаг, амжилт, сертификатын холбоос нэмнэ.</p><form class="mp-form"><label>Гишүүн<select name="id" required><option value="">Сонгох</option>${(data||[]).map(p=>`<option value="${esc(p.application_id)}">${esc(p.full_name)} — ${esc(p.email)}</option>`).join('')}</select></label><label>Ажлын нэр<input name="title" required minlength="2" maxlength="200"></label><label>Огноо<input name="date" type="date" required></label><label>Цаг<input name="hours" type="number" min="0.01" max="1000" step="0.01" required></label><label>Амжилт / тайлбар<input name="achievement" maxlength="1000"></label><label>Сертификатын холбоос (заавал биш)<input name="url" type="url" placeholder="https://"></label><button>Хадгалах</button></form><p class="mp-msg" role="status"></p><button data-back>Буцах</button>`;
body.querySelector('[data-back]').onclick=profile;
body.querySelector('form').onsubmit=async e=>{
e.preventDefault();const f=new FormData(e.target),b=e.target.querySelector('button');b.disabled=true;
try{
if(f.get('url')&&!safeUrl(f.get('url')))throw new Error('Сертификатын холбоос буруу байна.');
const {error}=await db.from('member_portal_activities').insert({application_id:f.get('id'),activity_title:f.get('title').trim(),activity_date:f.get('date'),hours:Number(f.get('hours')),achievement:f.get('achievement').trim()||null,certificate_url:f.get('url')||null});
if(error)throw error;msg('Амжилттай хадгаллаа.');e.target.reset();
}catch(err){msg(err.message);}finally{b.disabled=false;}
};
}
if(db) db.auth.onAuthStateChange((event,session)=>{
if(event==='PASSWORD_RECOVERY'){
setTimeout(()=>{
if(!dialog.open) dialog.showModal();
body.innerHTML='<h2>Шинэ нууц үг</h2><form class="mp-form"><label>Шинэ нууц үг<input name="password" type="password" minlength="6" required autocomplete="new-password"></label><button>Хадгалах</button></form><p class="mp-msg" role="status"></p>';
body.querySelector('form').onsubmit=async e=>{
e.preventDefault();const password=new FormData(e.target).get('password');
const {error}=await db.auth.updateUser({password});
if(error)msg(error.message);else await profile();
};
},0);
}
});
document.getElementById('portalOpen').onclick=async()=>{
document.getElementById('mainNav')?.classList.remove('open');
document.getElementById('menuToggle')?.setAttribute('aria-expanded','false');
dialog.showModal();
if(!db){body.textContent='Supabase холболт тохируулагдаагүй байна.';return;}
try{await profile();}catch(e){body.textContent=e.message;}
};
})();
