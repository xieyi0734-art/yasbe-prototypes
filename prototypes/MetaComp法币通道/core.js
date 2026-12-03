const MC = (() => {
  const key = 'beeznis.manual-fiat.review.v1';
  const currencies = ['USD','HKD','SGD'];
  const now = () => new Date().toISOString();
  const cents = n => Math.round(Number(n) * 100);
  function order(type,currency,status,fields={}) {
    const created = now();
    return {id:({open:'VA',in:'IN',out:'OUT'})[type]+'-'+crypto.randomUUID().slice(0,8).toUpperCase(),type,currency,status,created,amount:0,logs:[{time:created,text:'已提交申请'}],messages:[],...fields};
  }
  function read() {
    const raw=localStorage.getItem(key);
    if(raw)return JSON.parse(raw);
    const orders=[order('open','USD','done',{owner:'Northstar Trading Ltd',account:'DEMO-USD-0186',bank:'Example Bank',channel:'MetaComp'}),order('in','USD','done',{amount:25000,actual:25000,fee:0,reference:'DEMO-IN-801'}),order('open','HKD','pending'),order('in','USD','pending',{amount:1280}),order('out','USD','pending',{amount:650,beneficiary:'Northstar Trading Ltd',recipientAccount:'DEMO-USD-5278',purpose:'业务结算'})];
    const data={orders}; save(data);return data;
  }
  function save(data){localStorage.setItem(key,JSON.stringify(data));}
  function balance(currency,data=read()) {
    let total=0,held=0;
    for(const o of data.orders.filter(x=>x.currency===currency)){
      if(o.type==='in'&&o.status==='done')total+=cents(o.actual);
      if(o.type!=='out')continue;
      if(['pending','working','check'].includes(o.status))held+=cents(o.amount);
      if(['done','returned'].includes(o.status))total-=cents(o.amount);
      if(o.status==='returned')total+=cents(o.refund);
    }
    return {total:total/100,held:held/100,available:(total-held)/100};
  }
  function add(type,currency,fields={}) {
    const data=read(); if(!currencies.includes(currency))throw Error('请选择币种');
    const accounts=data.orders.filter(o=>o.type==='open'&&o.currency===currency);
    if(type==='open'&&accounts.some(o=>!['failed','rejected'].includes(o.status)))throw Error('该币种已有账户或开户申请');
    if(type!=='open'){
      if(!accounts.some(o=>o.status==='done'))throw Error('请先开通账户');
      if(!(cents(fields.amount)>0))throw Error('请输入有效金额');
      if(type==='out'&&cents(fields.amount)>cents(balance(currency,data).available))throw Error('可用余额不足');
    }
    const o=order(type,currency,'pending',fields);data.orders.unshift(o);save(data);return o;
  }
  function update(id,next,fields={},expected){
    const data=read(), o=data.orders.find(x=>x.id===id);
    if(!o||expected&&o.status!==expected)throw Error('记录已更新，请重新打开');
    const allowed={pending:['working','rejected','check'],working:['working','check','done','rejected','failed'],check:['working','check','done','failed','rejected'],done:['returned']};
    if(!allowed[o.status]?.includes(next))throw Error('该状态无法执行此操作');
    const row={...o,...fields};
    if(next==='done'&&o.type==='open'&&(!row.channel||!row.owner||!row.account))throw Error('请填写开户通道、户名和账号');
    if(next==='done'&&o.type!=='open'){
      if(!row.reference?.trim())throw Error('请录入最终流水号');
      if(data.orders.some(x=>x.id!==id&&x.type===o.type&&x.reference===row.reference&&['done','returned'].includes(x.status)))throw Error('该流水已关联其他记录');
      if(o.type==='in'&&!(cents(row.actual)>0))throw Error('请核对实收金额');
    }
    if(next==='returned'&&(o.type!=='out'||!(cents(row.refund)>0)||cents(row.refund)>cents(o.amount)))throw Error('请核对实际退回金额');
    if(['failed','rejected'].includes(next)&&!row.reason?.trim())throw Error('请填写原因');
    Object.assign(o,fields,{status:next});o.logs.push({time:now(),text:({working:'办理中',check:'转待核查',done:'已确认完成',rejected:'已拒绝',failed:'办理失败',returned:'已确认退回'})[next]});
    if(o.type==='open'&&next==='rejected'){
      const text=`您的 ${o.currency} 开户申请 ${o.id} 已被拒绝。原因：${o.reason}`;
      o.messages=['站内通知','邮件'].map(kind=>({kind,text,status:'已发送',time:now()}));
    }
    save(data);return o;
  }
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const dlg=()=>document.querySelector('#dlg');
  function modal(title,html){const d=dlg();d.innerHTML=`<header class="modalhead"><h2>${esc(title)}</h2><button type="button" aria-label="关闭" onclick="MC.close()">×</button></header><div class="modalbody">${html}</div>`;if(!d.open)d.showModal();}
  window.addEventListener('storage',e=>{if(e.key===key&&!dlg()?.open&&typeof render==='function')render();});
  return {read,add,update,balance,esc,modal,close:()=>dlg().close(),money:n=>Number(n||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}),btn:(t,fn)=>`<button onclick="${esc(fn)}">${esc(t)}</button>`};
})();
