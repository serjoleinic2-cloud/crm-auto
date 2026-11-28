'use strict';
const stages = [
  {title:'Договор', fields:[['number','Номер договора','text'],['date','Дата договора','date'],['managerPhone','Телефон менеджера','tel'],['managerEmail','Электронная почта менеджера','email']]},
  {title:'Клиент', fields:[['fullName','Фамилия, имя, отчество','text'],['birthDate','Дата рождения','date'],['phone','Телефон клиента','tel'],['email','Электронная почта клиента','email'],['inn','ИНН','text']]},
  {title:'Паспорт и адрес', fields:[['passportSeries','Серия паспорта','text'],['passportNumber','Номер паспорта','text'],['passportDate','Дата выдачи','date'],['passportAuthority','Кем выдан','text'],['passportCode','Код подразделения','text'],['address','Адрес регистрации','text']]},
  {title:'Автомобиль', fields:[['body','Тип кузова','text'],['brand','Марка','text'],['model','Модель','text'],['carYear','Год выпуска','number'],['engine','Объём или мощность двигателя','text'],['engineType','Тип двигателя','text'],['drive','Привод','text'],['gearbox','КПП','text'],['configuration','Комплектация','text'],['color','Цвет','text'],['mileage','Пробег','text'],['carPrice','Стоимость автомобиля','text'],['payment','Сумма платежа','text'],['other','Иное','text']]},
  {title:'Найденный автомобиль', fields:[['reportBody','Тип кузова','text'],['reportBrand','Марка','text'],['reportModel','Модель','text'],['reportCarYear','Год выпуска (мин.–макс.)','text'],['reportEngine','Объём или мощность двигателя','text'],['reportEngineType','Тип двигателя','text'],['reportDrive','Привод','text'],['reportGearbox','КПП','text'],['reportConfiguration','Комплектация','text'],['reportColor','Цвет','text'],['reportMileage','Пробег (не более)','text'],['reportVin','VIN','text'],['reportOther','Иное','text'],['reportCarPrice','Стоимость транспортного средства','text']]},
  {title:'Проверка', fields:[]}
];
let step=0;
let data={};
const status=document.querySelector('#status');
function notify(message){ status.textContent=message; }
function displayValue(key,value){const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value||''));return match&&['date','birthDate','passportDate'].includes(key)?`${match[3]}.${match[2]}.${match[1]}`:(value||'не заполнено');}
function focusStep(){ (fields.querySelector('input') || document.querySelector('#heading')).focus(); }
try { data=JSON.parse(localStorage.getItem('contract-draft') || '{}'); } catch { data={}; }
for(const key of ['passportSeries','passportCode','phone','managerPhone','payment']) {
 if(data[key])data[key]=contractInputFormats.formatValue(key,data[key]);
}
const form=document.querySelector('#form'), fields=document.querySelector('#fields');
const requiredByDocument={contract:['number','date','managerPhone','managerEmail','fullName','birthDate','phone','email','inn','passportSeries','passportNumber','passportDate','passportAuthority','passportCode','address'],consent:['fullName','passportSeries','passportNumber','passportDate','passportAuthority','passportCode','address']};
const fieldLabels=Object.fromEntries(stages.flatMap(stage=>stage.fields.map(([key,label])=>[key,label])));
const missingDialog=document.querySelector('#missing-dialog');
async function createDocument(kind){
 const button=document.querySelector(kind==='contract'?'#next':'#consent');button.disabled=true;
 try{const result=await (kind==='contract'?window.contractApp.saveContract(data):window.contractApp.saveConsent(data));if(result.error)notify(result.error);else if(result.ok)notify(kind==='contract'?'Договор сохранён. Проверьте все страницы и данные перед отправкой.':'Согласие сохранено. Проверьте заполнение перед печатью.')}catch(err){notify(`Не удалось создать документ: ${err.message}`)}finally{button.disabled=false}
}
let pendingDocument=null;
function requestDocument(kind){
 const missing=requiredByDocument[kind].filter(key=>!String(data[key]??'').trim());
 if(!missing.length){createDocument(kind);return}
 pendingDocument={kind,missing};
 const list=document.querySelector('#missing-list');list.replaceChildren();
 for(const key of missing){const item=document.createElement('li');const button=document.createElement('button');button.type='button';button.className='missing-field';button.textContent=fieldLabels[key]||key;button.onclick=()=>{pendingDocument=null;missingDialog.close();step=Math.max(0,stages.findIndex(stage=>stage.fields.some(([field])=>field===key)));render();fields.querySelector(`[name="${key}"]`)?.focus()};item.append(button);list.append(item)}
 missingDialog.showModal();
}
missingDialog.addEventListener('close',()=>{if(!pendingDocument)return;const pending=pendingDocument;pendingDocument=null;if(missingDialog.returnValue==='create')createDocument(pending.kind)});
function render(){
 document.querySelector('#heading').textContent=stages[step].title;
 const nav=document.querySelector('#steps'); nav.replaceChildren();
 stages.forEach((stage,i)=>{const b=document.createElement('button'); b.type='button'; b.textContent=`${i+1}. ${stage.title}`; b.setAttribute('aria-current', i===step?'step':'false'); b.onclick=()=>{step=i;render();focusStep()}; nav.append(b)});
 fields.replaceChildren();
 if(step===stages.length-1){
   stages.slice(0,-1).forEach(group=>{const section=document.createElement('section');const h=document.createElement('h3');h.textContent=group.title;section.append(h);group.fields.forEach(([key,label])=>{const row=document.createElement('p');row.textContent=label+': '+displayValue(key,data[key]);section.append(row)});fields.append(section)});
 }
 if(stages[step].title==='Автомобиль'){const hint=document.createElement('p');hint.className='hint';hint.textContent='Характеристики для приложения № 1. Если данных нет, этот шаг можно оставить пустым.';fields.append(hint)}
 if(stages[step].title==='Найденный автомобиль'){const hint=document.createElement('p');hint.className='hint';hint.textContent='Отдельные данные для таблицы найденного автомобиля в приложении № 2. Первая таблица договора не изменится.';fields.append(hint)}
 stages[step].fields.forEach(([key,label,type])=>{const wrapper=document.createElement('label'); wrapper.textContent=label; const input=document.createElement('input'); input.name=key; input.type=type; input.value=data[key]||''; input.autocomplete='off'; contractInputFormats.attach(input,key); input.addEventListener('input',()=>{data[key]=input.value;localStorage.setItem('contract-draft',JSON.stringify(data))}); wrapper.append(input); fields.append(wrapper)});
 document.querySelector('#back').hidden=step===0;
 document.querySelector('#next').textContent=step===stages.length-1?'Создать договор':'Далее';
}
form.addEventListener('submit',e=>{e.preventDefault(); if(step<stages.length-1){step++;render();focusStep();return} requestDocument('contract')});
document.querySelector('#back').onclick=()=>{step--;render();focusStep()}; render();

document.querySelector('#consent').onclick=()=>requestDocument('consent');

const newDialog=document.querySelector('#new-dialog');
document.querySelector('#new').onclick=()=>{newDialog.returnValue='cancel';newDialog.showModal()};
newDialog.addEventListener('close',()=>{
 if(newDialog.returnValue!=='new')return;
 data={managerPhone:data.managerPhone||'',managerEmail:data.managerEmail||''};
 localStorage.setItem('contract-draft',JSON.stringify(data));
 step=0;render();notify('Начат новый договор.');focusStep();
});
