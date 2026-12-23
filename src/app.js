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
 const {data:{user:u}}=await sb.auth.getUser(); if(!u)return; user=u; owner=u.app_metadata?.role==='owner';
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
$('loginForm').onsubmit=async e=>{e.preventDefault();$('loginError').textContent='';try{const {error}=await sb.auth.signInWithPassword({email:loginEmail($('loginUser').value),password:$('loginPassword').value});if(error)throw error;await showApp();if(user.user_metadata?.must_change_password){alert('กรุณาเปลี่ยน Default Password ก่อนใช้งาน');$('passwordDialog').showModal()}}catch(err){$('loginError').textContent=err.message||'เข้าสู่ระบบไม่สำเร็จ'}};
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
function download(name,content){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff',content],{type:'text/csv;charset=utf-8'}));a.download=name;a.click();URL.revokeObjectURL(a.href)}
$('templateBtn').onclick=()=>download('AIS-Lucky-Number-Template.csv',makeCsv([{branch:location?.name||'AIS Shop',number_name:'เบอร์เศรษฐี',phone:'0812345678',package_price:499,contract_months:12,price:1999,batch_start:today(),expires_at:plus(today(),30),status:'available'}]));
$('exportBtn').onclick=()=>download('AIS-Lucky-Number-Export.csv',makeCsv(records));
$('csvInput').onchange=async e=>{const file=e.target.files[0];if(!file)return;const lines=(await file.text()).replace(/^\ufeff/,'').trim().split(/\r?\n/);const parse=line=>{const a=[];let v='',q=false;for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'&&line[i+1]==='"'&&q){v+='"';i++}else if(c==='"')q=!q;else if(c===','&&!q){a.push(v);v=''}else v+=c}a.push(v);return a};const h=parse(lines.shift()).map(x=>x.trim());const batch=[];for(const line of lines){const o=Object.fromEntries(h.map((k,i)=>[k,parse(line)[i]??'']));if(!/^0[0-9]{9}$/.test(o.phone)||!o.expires_at)continue;batch.push({branch:location.name,location_id:location.id,number_name:o.number_name||'',phone:o.phone,package_price:Number(o.package_price||0),contract_months:Number(o.contract_months||0),price:Number(o.price||0),batch_start:o.batch_start||today(),expires_at:o.expires_at,status:'available'})}if(batch.length){const {error}=await sb.from('lucky_numbers').insert(batch);if(error)alert(error.message);else{alert('นำเข้าสำเร็จ '+batch.length+' รายการ');await loadNumbers()}}e.target.value=''};
try{const {data:{session}}=await sb.auth.getSession();if(session)await showApp()}catch(e){console.warn(e)}
