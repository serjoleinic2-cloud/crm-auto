'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const PizZip=require('pizzip');
const {buildConsent}=require('../consent');
const {buildContract}=require('../contract');
const {contractFilename}=require('../document-filenames');
const {fixture,longFixture}=require('./fixtures');
const consentTemplate=path.join(__dirname,'../templates/consent.docx');
const contractTemplate=path.join(__dirname,'../templates/contract.docx');
function documentXml(buffer){return new PizZip(buffer).file('word/document.xml').asText()}
function plain(xml){return xml.replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>')}

test('contract filename reorders surname-first input and keeps number',()=>{
 assert.equal(contractFilename({...fixture,number:'123'}),'№123_Договор_Испытательный_Тест_Макетович.docx');
 assert.equal(contractFilename({...fixture,number:'№ 123'}),'№123_Договор_Испытательный_Тест_Макетович.docx');
 assert.equal(contractFilename({...fixture,fullName:'Испытательный Тест'}),'№TEST-001_Договор_Испытательный_Тест.docx');
});
test('contract filename strips forbidden Windows characters and limits length',()=>{
 const name=contractFilename({...longFixture,number:'№12/3:*?<>|"\\\u0001',fullName:longFixture.fullName+' А'.repeat(300)});
 assert.ok(name.startsWith('№123_Договор_'));
 assert.ok(name.endsWith('.docx'));
 assert.ok(name.length<=185);
 assert.doesNotMatch(name,/[<>:"/\\|?*\x00-\x1f]/);
});
for(const data of [fixture,longFixture]){
 test(`consent is an editable Word document and fills only top fields (${data.number})`,()=>{
  const buffer=buildConsent(consentTemplate,data),xml=documentXml(buffer),text=plain(xml);
  assert.equal(buffer.subarray(0,2).toString(),'PK');
  assert.ok(text.includes(data.fullName));assert.ok(text.includes(data.address));assert.ok(text.includes(data.passportAuthority));
  assert.ok(text.includes('00 00 000000'));assert.ok(text.includes('20.02.2010'));
  assert.equal(text.split(data.fullName).length-1,1);
  const footer=text.slice(text.indexOf('Подпись субъекта (представителя субъекта)'));
  assert.doesNotMatch(footer,/2026|Испытательный|00 00|000000/);
  assert.ok(footer.includes('________ г.'));assert.ok(footer.includes('полностью, подпись'));
  assert.ok(text.includes('Выражаю ______________________ на трансграничную передачу моих персональных данных.'));
  assert.ok(text.includes('(согласие/несогласие)'));
  assert.doesNotMatch(xml,/<w:drawing|<w:pict|<w:documentProtection/);
  assert.doesNotMatch(text,/\{(?:fullName|address|passport)/);
 });
 test(`new company contract fills the client and uses only Alfa details (${data.number})`,()=>{
  const xml=documentXml(buildContract(contractTemplate,data)),text=plain(xml);
  for(const value of [data.fullName,data.address,data.payment,data.managerEmail,'ЛР Автомобили','Хоменко Евгения Андреевича','9701264713','770101001','1237700758690','40702810201890004900'])assert.ok(text.includes(value),value);
  assert.doesNotMatch(text,/Авто ЛР|Смолин|7733484161|40702810904220000088|НДС 5%|undefined/);
  assert.equal((text.match(/НДС 7%/g)||[]).length,2);
  assert.ok(text.includes('Платеж осуществлен в размере _____________, согласно пункту 1.12 Приложения № 1.'));
  assert.equal((text.match(new RegExp(data.fullName.split(/\s+/).slice(1).map(n=>n[0]+'.').join('').replace(/\./g,'\\.')+' '+data.fullName.split(/\s+/)[0]+' /','g'))||[]).length,3);
  assert.equal((xml.match(/<w:pageBreakBefore\b/g)||[]).length,2);
  assert.doesNotMatch(xml,/<w:br w:type="page"/);
 });
}
test('generation never reuses a previous client or autofills a signature',()=>{
 const previous={...fixture,fullName:'Первый-Синтетический Тест Старый',address:'Старый-Адрес-Синтетический'};
 buildConsent(consentTemplate,previous);buildContract(contractTemplate,previous);
 for(const buffer of [buildConsent(consentTemplate,longFixture),buildContract(contractTemplate,longFixture)]){
  const zip=new PizZip(buffer);
  for(const file of Object.keys(zip.files).filter(name=>name.endsWith('.xml'))){
   assert.doesNotMatch(zip.file(file).asText(),/Первый-Синтетический|Старый-Адрес-Синтетический/);
  }
 }
});
test('vehicle details can be left blank and the contract still generates',()=>{
 const data={...fixture};
 for(const key of ['body','brand','model','carYear','engine','engineType','drive','gearbox','configuration','color','mileage','payment','other'])data[key]='';
 const xml=documentXml(buildContract(contractTemplate,data));
 const text=plain(xml);
 for(const key of ['body','brand','model','carYear','engine','engineType','drive','gearbox','configuration','color','mileage','payment','other'])assert.doesNotMatch(text,new RegExp(`\\{${key}\\}`));
 assert.ok(text.includes(data.fullName));
});
test('consent validates dates and required fields',()=>{
 assert.throws(()=>buildConsent(consentTemplate,{}),/Заполните/);
 assert.throws(()=>buildConsent(consentTemplate,{...fixture,passportDate:'2026-02-30'}),/неверная дата/);
});

test('gearbox value remains inside its table cell',()=>{
 const xml=documentXml(buildContract(contractTemplate,{...fixture,gearbox:'Вариатор'}));
 const paragraph=xml.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g).find(p=>p.includes('Вариатор'));
 assert.ok(paragraph);assert.match(paragraph,/<w:ind[^>]*w:left="0"/);
 assert.doesNotMatch(paragraph,/<w:ind[^>]*w:left="-/);
});
test('principal passport details keep punctuation and collapse accidental extra spaces',()=>{
 const data={...fixture,fullName:'  Испытательный   Тест   Макетович  ',
  passportAuthority:' Тестовое   отделение   МВД ',address:'г.  Тестовый,   ул. Примерная, д. 1 '};
 const text=plain(documentXml(buildContract(contractTemplate,data)));
 assert.ok(text.includes('Испытательный Тест Макетович, 15.01.1990 года рождения, паспорт 00 00 000000, выдан Тестовое отделение МВД, дата выдачи 20.02.2010, код подразделения: 000-000, зарегистрированный (ая) по адресу: г. Тестовый, ул. Примерная, д. 1'));
});

test('manager email is editable and never reuses a previous manager email',()=>{
 const first=plain(documentXml(buildContract(contractTemplate,{...fixture,managerEmail:'first@example.invalid'})));
 const second=plain(documentXml(buildContract(contractTemplate,{...fixture,managerEmail:'second@example.invalid'})));
 assert.ok(first.includes('first@example.invalid'));
 assert.ok(second.includes('second@example.invalid'));
 assert.ok(!second.includes('first@example.invalid'));
 assert.throws(()=>buildContract(contractTemplate,{...fixture,managerEmail:''}),/почту менеджера/);
});
