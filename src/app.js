import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
const $=id=>document.getElementById(id);
if(!SUPABASE_URL || !SUPABASE_ANON_KEY){
  $('loginError').textContent='ระบบยังรอการเชื่อมต่อ Supabase Singapore: ตั้งค่า Project URL และ Publishable Key ก่อนเปิดใช้งาน';
  $('loginForm').querySelector('button[type="submit"]').disabled=true;
  throw new Error('Supabase project configuration is missing');
}
const {createClient}=await import('https://esm.sh/@supabase/supabase-js@2.49.1');
const sb=createClient(SUPABASE_URL,SUPABASE_ANON_KEY);
let user=null, profile=null, owner=false, location=null, records=[], locations=[];
const today=()=>new Date().toISOString().slice(0,10);
const plus=(d,n)=>{const x=new Date(d+'T00:00:00');x.setDate(x.getDate()+n);return x.toISOString().slice(0,10)};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>Number(n||0).toLocaleString('th-TH')+' ฿';
const status=r=>r.status==='archived'||r.expires_at<today()?'archived':r.status;
const invoke=async body=>{const {data,error}=await sb.functions.invoke('manage-location',{body});if(error)throw error; if(data?.error)throw new Error(data.error);return data};
function loginEmail(value){const v=value.trim().toLowerCase();return v==='owner'?'owner@lucky.ais-shop.local':v+'@lucky.ais-shop.local'}
async function showApp(){
 const {data:{user:u}}=await sb.auth.getUser(); if(!u)return; user=u; owner=u.app_metadata?.role==='owner' || u.email?.toLowerCase()==='owner@lucky.ais-shop.local';
 if(!owner){const {data,error}=await sb.from('user_profiles').select('location_id,display_name,locations(id,code,name,is_active)').eq('user_id',u.id).single();if(error||!data?.locations?.is_active){await sb.auth.signOut();throw new Error('ไม่พบ Location หรือ Location ถูกปิดใช้งาน');}profile=data;location=data.locations;}
 $('loginScreen').hidden=true;$('appScreen').hidden=false;$('ownerPanel').hidden=!owner;
 $('whoami').textContent=owner?'SYSTEM OWNER':location?.name||'AIS SHOP';
 await refresh();
}
async function refresh(){await loadLocations();await loadNumbers();if(owner)renderLocations()}
async function loadLocations(){const {data,error}=await sb.from('locations').select('id,code,name,is_active').order('name');if(error)throw error;locations=data||[]}
async function loadNumbers(){let q=sb.from('lucky_numbers').select('*').order('created_at',{ascending:false});const {data,error}=await q;if(error)throw error;records=data||[];render()}
function render(){
 const q=$('search').value.toLowerCase(),f=$('statusFilter').value,b=$('branchFilter').value;
 const list=records.filter(r=>(!q||[r.branch,r.number_name,r.phone].join(' ').toLowerCase().includes(q))&&(f==='all'||status(r)===f)&&(b==='all'||r.branch===b));
 $('rows').innerHTML=list.map(r=>{const editable=owner||r.location_id===location?.id;const s=status(r);return '<tr><td>'+esc(r.branch)+'</td><td>'+esc(r.number_name)+'</td><td class="phone">'+esc(r.phone)+'</td><td>'+money(r.package_price)+'</td><td>'+r.contract_months+' เดือน</td><td>'+money(r.price)+'</td><td>'+esc(r.expires_at)+'</td><td><span class="status s-'+s+'">'+({available:'พร้อมจำหน่าย',reserved:'จองแล้ว',sold:'ขายแล้ว',archived:'หมดอายุ'}[s]||s)+'</span></td><td class="row-actions">'+(editable?'<button data-edit="'+r.id+'">แก้ไข</button> <button data-del="'+r.id+'">ลบ</button>':'—')+'</td></tr>'}).join('');
 $('empty').hidden=list.length>0;$('total').textContent=records.length;$('active').textContent=records.filter(r=>status(r)==='available').length;$('soon').textContent=records.filter(r=>status(r)==='available'&&r.expires_at<=plus(today(),7)&&r.expires_at>=today()).length;$('expired').textContent=records.filter(r=>status(r)==='archived').length;
 const branches=[...new Set(records.map(r=>r.branch))];const prev=$('branchFilter').value;$('branchFilter').innerHTML='<option value="all">ทุกสาขา</option>'+branches.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join('');$('branchFilter').value=branches.includes(prev)?prev:'all';
}
function renderLocations(){$('locationsRows').innerHTML=locations.map(l=>'<tr><td>'+esc(l.code)+'</td><td>'+esc(l.name)+'</td><td>'+(l.is_active?'ใช้งาน':'ปิดใช้งาน')+'</td><td><button data-loc-edit="'+l.id+'">แก้ไข</button> <button data-loc-reset="'+l.id+'">Reset Password</button> <button data-loc-delete="'+l.id+'">ลบ Location</button></td></tr>').join('')}
function openRecord(r){$('numberForm').reset();$('recordId').value=r?.id||'';$('formTitle').textContent=r?'แก้ไขเบอร์':'เพิ่มเบอร์';$('branchDisplay').value=r?.branch||location?.name||'';for(const [id,key] of Object.entries({numberName:'number_name',phone:'phone',packagePrice:'package_price',contractMonths:'contract_months',price:'price',batchStart:'batch_start',expiresAt:'expires_at',recordStatus:'status'}))$(id).value=r?.[key]??({packagePrice:499,contractMonths:12,batchStart:today(),expiresAt:plus(today(),30),recordStatus:'available'}[id]??'');$('editor').showModal()}
$('loginForm').addEventListener('submit',async e=>{e.preventDefault();const btn=$('loginForm').querySelector('button[type=submit]');$('loginError').textContent='กำลังตรวจสอบบัญชี...';if(btn){btn.disabled=true;btn.textContent='กำลังเข้าสู่ระบบ...'}try{const email=loginEmail($('loginUser').value);const password=$('loginPassword').value;if(!password)throw new Error('กรุณากรอกรหัสผ่าน');const {data,error}=await sb.auth.signInWithPassword({email,password});if(error)throw error;if(!data?.user)throw new Error('ยืนยันตัวตนไม่สำเร็จ');await showApp();$('loginError').textContent='';if(user?.user_metadata?.must_change_password){alert('กรุณาเปลี่ยน Default Password ก่อนใช้งาน');$('passwordDialog').showModal()}}catch(err){console.error('Lucky Number login failed:',err);$('loginError').textContent='เข้าสู่ระบบไม่สำเร็จ: '+(err?.message||String(err))}finally{if(btn){btn.disabled=false;btn.textContent='เข้าสู่ระบบ'}}});
$('logoutBtn').onclick=async()=>{await sb.auth.signOut();location=null;profile=null;records=[];$('appScreen').hidden=true;$('loginScreen').hidden=false;$('loginPassword').value=''};
$('passwordBtn').onclick=()=>$('passwordDialog').showModal();$('passwordClose').onclick=$('passwordCancel').onclick=()=>$('passwordDialog').close();
$('passwordForm').onsubmit=async e=>{e.preventDefault();const p=$('newPassword').value;if(p!==$('confirmPassword').value)return alert('Password ไม่ตรงกัน');const {error}=await sb.auth.updateUser({password:p,data:{must_change_password:false}});if(error)return alert(error.message);alert('เปลี่ยน Password สำเร็จ');$('passwordDialog').close();$('passwordForm').reset()};
$('addBtn').onclick=()=>{if(!owner&&!location)return alert('ไม่พบ Location');openRecord()};
$('closeModal').onclick=$('cancelBtn').onclick=()=>$('editor').close();
$('numberForm').onsubmit=async e=>{e.preventDefault();const id=$('recordId').value;const r={branch:location?.name||$('branchDisplay').value,location_id:location?.id||null,number_name:$('numberName').value.trim(),phone:$('phone').value.trim(),package_price:Number($('packagePrice').value),contract_months:Number($('contractMonths').value),price:Number($('price').value),batch_start:$('batchStart').value,expires_at:$('expiresAt').value,status:$('recordStatus').value};if(!/^0[0-9]{9}$/.test(r.phone))return alert('กรุณากรอกเบอร์ 10 หลัก');const result=id?await sb.from('lucky_numbers').update(r).eq('id',id):await sb.from('lucky_numbers').insert(r);if(result.error)return alert(result.error.message);$('editor').close();await loadNumbers()};
$('rows').onclick=async e=>{const id=e.target.dataset.edit,del=e.target.dataset.del;if(id){const r=records.find(x=>x.id===id);if(owner||r.location_id===location?.id)openRecord(r)}if(del){const r=records.find(x=>x.id===del);if(!owner&&r.location_id!==location?.id)return alert('แก้ไขได้เฉพาะข้อมูลสาขาตัวเอง');if(confirm('ยืนยันลบเบอร์นี้?')){const {error}=await sb.from('lucky_numbers').delete().eq('id',del);if(error)alert(error.message);else await loadNumbers()}}};
['search','statusFilter','branchFilter'].forEach(id=>$(id).addEventListener('input',render));
$('addLocationBtn').onclick=()=>{ $('locationForm').reset();$('locationId').value='';$('locationTitle').textContent='เพิ่ม Location';$('initialPasswordWrap').hidden=false;$('initialPassword').required=true;$('locationDialog').showModal()};
$('locationClose').onclick=$('locationCancel').onclick=()=>$('locationDialog').close();
$('locationForm').onsubmit=async e=>{e.preventDefault();try{const id=$('locationId').value;if(id){await invoke({action:'update',id,code:$('locationCode').value,name:$('locationName').value,is_active:true})}else{await invoke({action:'create',code:$('locationCode').value,name:$('locationName').value,password:$('initialPassword').value})} $('locationDialog').close();await refresh()}catch(err){alert(err.message)}};
$('locationsRows').onclick=async e=>{const edit=e.target.dataset.locEdit,del=e.target.dataset.locDelete,reset=e.target.dataset.locReset;if(edit){const l=locations.find(x=>x.id===edit);$('locationId').value=l.id;$('locationCode').value=l.code;$('locationName').value=l.name;$('locationTitle').textContent='แก้ไข Location';$('initialPasswordWrap').hidden=true;$('initialPassword').required=false;$('locationDialog').showModal()}if(reset){const p=prompt('กำหนด Default Password ใหม่ (อย่างน้อย 10 ตัวอักษร)');if(p)try{await invoke({action:'reset_password',id:reset,password:p});alert('Reset Password สำเร็จ')}catch(err){alert(err.message)}}if(del){const l=locations.find(x=>x.id===del);if(confirm('ยืนยันลบ Location '+l.name+'? บัญชีจะถูกลบ แต่ประวัติเบอร์จะคงไว้โดยไม่ผูกกับ Location'))try{await invoke({action:'delete',id:del});await refresh()}catch(err){alert(err.message)}}};
const headers=['branch','number_name','phone','package_price','contract_months','price','batch_start','expires_at','status'];
const makeCsv=rows=>[headers.join(','),...rows.map(r=>headers.map(k=>'"'+String(r[k]??'').replace(/"/g,'""')+'"').join(','))].join('\r\n');
function download(name,content){const a=document.createElement('a');const url=URL.createObjectURL(new Blob(['\ufeff',content],{type:'text/csv;charset=utf-8'}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function parseCsv(text){
 const out=[];let row=[],value='',quoted=false;
 for(let i=0;i<text.length;i++){const ch=text[i];
  if(ch==='"'&&quoted&&text[i+1]==='"'){value+='"';i++}
  else if(ch==='"'){quoted=!quoted}
  else if(ch===','&&!quoted){row.push(value);value=''}
  else if((ch==='\n'||ch==='\r')&&!quoted){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(value);if(row.some(v=>v.trim()!==''))out.push(row);row=[];value=''}
  else value+=ch;
 }
 if(value.length||row.length){row.push(value);if(row.some(v=>v.trim()!==''))out.push(row)}
 return out;
}
$('templateBtn').onclick=()=>download('AIS-Lucky-Number-Template.csv',makeCsv([{branch:location?.name||'AIS Shop',number_name:'เบอร์เศรษฐี',phone:'0812345678',package_price:499,contract_months:12,price:1999,batch_start:today(),expires_at:plus(today(),30),status:'available'}]));
$('exportBtn').onclick=()=>download('AIS-Lucky-Number-Export.csv',makeCsv(records));
$('csvInput').addEventListener('change',async e=>{
 const input=e.target,file=input.files?.[0];if(!file)return;
 const importLabel=document.querySelector('label[for="csvInput"]');
 const originalText=importLabel?.textContent||'Import CSV';
 if(!location?.id){alert('ไม่พบ Location ของผู้ใช้ กรุณาออกจากระบบแล้วเข้าสู่ระบบสาขาอีกครั้ง');input.value='';return}
 try{
  if(importLabel){importLabel.textContent='กำลังนำเข้า...';importLabel.style.pointerEvents='none'}
  const raw=(await file.text()).replace(/^\uFEFF/,'');
  const parsed=parseCsv(raw);
  if(parsed.length<2)throw new Error('ไฟล์ไม่มีข้อมูล หรือมีเฉพาะหัวตาราง');
  const h=parsed.shift().map(x=>x.trim().toLowerCase());
  const required=['number_name','phone','package_price','contract_months','price','batch_start','expires_at'];
  const missing=required.filter(k=>!h.includes(k));
  if(missing.length)throw new Error('หัวคอลัมน์ไม่ครบ: '+missing.join(', ')+' กรุณาดาวน์โหลด Template ล่าสุด');
  const batch=[],invalid=[];
  parsed.forEach((cols,index)=>{
   const o=Object.fromEntries(h.map((k,i)=>[k,(cols[i]??'').trim()]));
   const line=index+2;
   let phone=String(o.phone??'').trim().replace(/^['"]|['"]$/g,'').replace(/[\s-]/g,'');
   // Excel may remove the leading zero when a phone number is treated as numeric.
   if(/^\d{9}$/.test(phone)) phone='0'+phone;
   if(!/^0[0-9]{9}$/.test(phone)){invalid.push('แถว '+line+': หมายเลขโทรศัพท์ต้องมี 10 หลักและขึ้นต้นด้วย 0 (ค่าที่อ่านได้: '+(phone||'ว่าง')+')');return}
   if(!o.expires_at||!/^(\d{4})-(\d{2})-(\d{2})$/.test(o.expires_at)){invalid.push('แถว '+line+': วันหมดอายุต้องเป็น YYYY-MM-DD');return}
   const st=o.status||'available';
   if(!['available','reserved','sold','archived'].includes(st)){invalid.push('แถว '+line+': สถานะไม่ถูกต้อง');return}
   batch.push({branch:location.name,location_id:location.id,number_name:o.number_name||'',phone,package_price:Number(o.package_price||0),contract_months:Number(o.contract_months||0),price:Number(o.price||0),batch_start:o.batch_start||today(),expires_at:o.expires_at,status:st});
  });
  if(invalid.length)throw new Error('พบข้อมูลไม่ถูกต้อง '+invalid.length+' รายการ\n'+invalid.slice(0,8).join('\n'));
  if(!batch.length)throw new Error('ไม่พบรายการเบอร์ที่นำเข้าได้');
  const {data,error}=await sb.from('lucky_numbers').insert(batch).select('id,phone');
  if(error)throw error;
  await loadNumbers();
  alert('นำเข้าสำเร็จ '+(data?.length??batch.length)+' รายการ จากไฟล์ '+file.name);
 }catch(err){console.error('CSV import failed:',err);alert('นำเข้า CSV ไม่สำเร็จ\n'+(err?.message||String(err)))}
 finally{input.value='';if(importLabel){importLabel.textContent=originalText;importLabel.style.pointerEvents=''}}
});

$('aiAnalyzeBtn').onclick=async()=>{
 const btn=$('aiAnalyzeBtn'),query=$('aiQuery').value.trim();
 if(!query)return alert('กรุณาระบุความต้องการ เช่น ค้าขาย การเงิน หรือการงาน');
 btn.disabled=true;btn.textContent='กำลังวิเคราะห์...';$('aiStatus').textContent='กำลังอ่านคลังเบอร์และตรวจสอบคู่เลขจากฐานความรู้';$('aiResults').innerHTML='';
 try{
  const {data,error}=await sb.functions.invoke('lucky-number-analyze',{body:{query}});
  if(error)throw error;if(data?.error)throw new Error(data.error);
  $('aiStatus').textContent='พบเบอร์พร้อมจำหน่าย '+data.total_available+' เบอร์ • มีกฎคู่เลขที่ผ่านการตรวจสอบ '+data.knowledge_rules+' รายการ';
  if(data.knowledge_warning)$('aiStatus').textContent+=' • '+data.knowledge_warning;
  $('aiResults').innerHTML=(data.results||[]).map((r,i)=>'<article class="ai-result"><div class="ai-rank">#'+(i+1)+'</div><div class="ai-main"><b class="ai-phone">'+esc(r.phone)+'</b><span>'+esc(r.branch)+' • '+esc(r.number_name)+'</span><small>คู่เลข: '+r.pairs.map(p=>p.pair).join(' – ')+'</small><small>คู่เลขมีข้อมูลอ้างอิง '+r.knowledge_coverage+'%</small><details><summary>ดูคะแนนและความหมายรายคู่</summary>'+r.pairs.map(p=>'<p><b>'+p.pair+'</b> (ตำแหน่ง '+p.position+') : '+(p.meanings.length?p.meanings.map(m=>esc(m.meaning)+' ['+esc(m.school)+']').join(' / '):'ยังไม่มีข้อมูลอ้างอิงที่ยืนยัน')+'</p>').join('')+'</details></div><div class="ai-score"><b>'+r.score+'</b><small>คะแนน</small><span>'+money(r.price)+'</span></div></article>').join('')||'<div class="empty">ไม่พบเบอร์ที่พร้อมจำหน่าย</div>';
 }catch(err){console.error(err);$('aiStatus').textContent='วิเคราะห์ไม่สำเร็จ: '+(err.message||String(err))}
 finally{btn.disabled=false;btn.textContent='วิเคราะห์และจัดอันดับ Top 10'}
};
\ntry{const {data:{session}}=await sb.auth.getSession();if(session)await showApp()}catch(e){console.warn(e)}
