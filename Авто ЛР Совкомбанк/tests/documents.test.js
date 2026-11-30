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
 test(`contract template still fills the introduced client (${data.number})`,()=>{
  const xml=documentXml(buildContract(contractTemplate,data));const text=plain(xml);
  assert.ok(text.includes(data.fullName));assert.ok(text.includes(data.address));assert.ok(text.includes(data.payment));
  assert.ok(text.includes(data.phone.replace(/^(\+7)\s+/, '$1\u00a0')),'the client phone keeps the +7 prefix with the first digit group');
  assert.match(text,/паспорт .+?, выдан .+?, дата выдачи/);
  assert.match(text,/НДС 5%/);assert.doesNotMatch(text,/НДС не облагается/);
  assert.doesNotMatch(text,/переписку с только с/);
  assert.match(text,/Принципал ведет переписку только с одного адреса электронной почты:/);
  assert.match(text,/Агент ведет переписку только с одного адреса электронной почты:/);
  const introParagraph=xml.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g).find(p=>p.includes('Устава'));
  assert.ok(introParagraph,'the agent introduction paragraph is present');
  assert.ok(plain(introParagraph).includes(`с одной стороны, и\u00a0${data.fullName}`),
   'the conjunction stays with the client surname at the beginning of a wrapped line');
  const detailsParagraph=xml.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g)
   .find(p=>!p.includes('Устава')&&plain(p).includes(data.address));
  assert.ok(detailsParagraph,'the principal details block is present');
  const docParagraphs=xml.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g);
  const detailsIndex=docParagraphs.indexOf(detailsParagraph);
  assert.equal(plain(docParagraphs[detailsIndex+1]),'',
   'an explicit blank line separates passport and address from the INN');
  assert.ok(plain(docParagraphs[detailsIndex+2]).includes(`ИНН/ ${data.inn}`));
  const datedHeadings=xml.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g)
   .filter(p=>plain(p).includes(`№ ${data.number} от`));
  assert.equal(datedHeadings.length,2,'both appendix headings include the contract number and date');
  for(const headingXml of datedHeadings){
   const heading=plain(headingXml);
   assert.ok(heading.includes(`№ ${data.number} от «${data.date.slice(8,10)}» ${['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'][Number(data.date.slice(5,7))-1]} ${data.date.slice(0,4)} г.`),
    'the date inside guillemets has no extra spaces');
   assert.match(headingXml,/<w:jc w:val="left"\/>/,'the dated heading starts with the appendix title instead of shifting right');
   assert.match(headingXml,/<w:ind[^>]*w:left="6372"/,'the contract number starts at the same left edge as the appendix title');
  }
  const appendixTitles=xml.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g).filter(p=>plain(p).startsWith('Приложение № '));
  assert.equal(appendixTitles.length,2,'both appendix title lines are present');
  for(const titleXml of appendixTitles){
   assert.match(titleXml,/<w:jc w:val="left"\/>/,'appendix title spaces are not stretched');
   const titleRuns=titleXml.match(/<w:r(?:\s[^>]*)?>[\s\S]*?<\/w:r>/g).filter(run=>/<w:t/.test(run));
   assert.equal(titleRuns.length,1,'each appendix title uses one text run');
   assert.match(titleRuns[0],/<w:t xml:space="preserve">Приложение № [12]<\/w:t>/,'the appendix title has one regular space before the number');
   const titleIndex=docParagraphs.indexOf(titleXml);
   for(const blockParagraph of docParagraphs.slice(titleIndex,titleIndex+5)){
    assert.match(blockParagraph,/<w:ind w:left="6372" w:right="0" w:firstLine="0"\/>/,'appendix header lines share the contract-number left edge');
    assert.match(blockParagraph,/<w:jc w:val="left"\/>/,'appendix header lines use the same left alignment');
   }
  }
  assert.doesNotMatch(datedHeadings.join(' '),/«\s+\d{2}\s+»/);
  const reportIntro=xml.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g)
   .filter(p=>plain(p).includes('составил настоящий Отчет о нижеследующем:'));
  assert.equal(reportIntro.length,1,'the appendix report introduction stays in one paragraph');
  assert.ok(new RegExp(`с одной стороны, и(?: |\\u00a0)${data.fullName}`).test(plain(reportIntro[0])),
   'the report introduction does not force the client name into a new paragraph');
  const names=data.fullName.trim().split(/\s+/);
  const shortName=names[0]+' '+names.slice(1).map(n=>n[0].toUpperCase()+'.').join('');
  assert.ok(text.includes(`${shortName} /`),'the principal signature keeps a space before the slash');
  const paymentParagraph=xml.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g).find(p=>p.replace(/<[^>]*>/g,'').startsWith('1.12 ')) ;assert.match(paymentParagraph,/<w:jc w:val="left"\/>/);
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
test('documents can be generated with omitted client fields but reject invalid dates',()=>{
 assert.equal(buildConsent(consentTemplate,{}).subarray(0,2).toString(),'PK');
 assert.equal(buildContract(contractTemplate,{}).subarray(0,2).toString(),'PK');
 assert.throws(()=>buildConsent(consentTemplate,{...fixture,passportDate:'2026-02-30'}),/неверная дата/);
 assert.throws(()=>buildContract(contractTemplate,{...fixture,date:'2026-02-30'}),/неверная дата/);
});

test('gearbox value remains inside its table cell',()=>{
 const xml=documentXml(buildContract(contractTemplate,{...fixture,gearbox:'Вариатор'}));
 const paragraph=xml.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g).find(p=>p.includes('Вариатор'));
 assert.ok(paragraph);assert.match(paragraph,/<w:ind w:left="0" w:right="0" w:firstLine="0"\/>/);
 assert.doesNotMatch(paragraph,/<w:ind[^>]*w:left="-/);
});
test('principal passport details keep punctuation and collapse accidental extra spaces',()=>{
 const data={...fixture,fullName:'  Испытательный   Тест   Макетович  ',
  passportAuthority:' Тестовое   отделение   МВД ',address:'г.  Тестовый,   ул. Примерная, д. 1 '};
 const text=plain(documentXml(buildContract(contractTemplate,data)));
 assert.ok(text.includes('Испытательный Тест Макетович, 15.01.1990 года рождения, паспорт 00 00 000000, выдан Тестовое отделение МВД, дата выдачи 20.02.2010, код подразделения: 000-000, зарегистрированный (ая) по адресу: г. Тестовый, ул. Примерная, д. 1'));
});

test('company details stay inside their own table column and appendices start on new pages',()=>{
 const xml=documentXml(buildContract(contractTemplate,fixture));
 const firstTable=xml.match(/<w:tbl[ >][\s\S]*?<\/w:tbl>/)[0];
 assert.ok(plain(firstTable).includes('ООО «Авто ЛР»'));
 for(const indent of firstTable.match(/<w:ind\b[^>]*>/g)||[]){
  const left=Number((indent.match(/w:left="(-?\d+)"/)||[])[1]||0);
  assert.ok(Math.abs(left)<1000,'company-table paragraphs cannot inherit appendix-header indent');
 }
 const headings=(xml.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g)||[]).filter(p=>plain(p).startsWith('Приложение № '));
 assert.equal(headings.length,2);
 for(const heading of headings)assert.match(heading,/<w:pageBreakBefore\s*\/>/);
});

test('Sovcombank contract uses the supplied bank details and preserves Smolin and VAT',()=>{
 const text=plain(documentXml(buildContract(contractTemplate,fixture)));
 for(const value of ['40702810412010869749','7733484161 / 773301001','Филиале "Корпоративный" ПАО "Совкомбанк" (г. Москва)','30101810445250000360','БИК 044525360','Смолина Бориса Анатольевича','НДС 5%'])assert.ok(text.includes(value),value);
 assert.doesNotMatch(text,/40702810904220000088|30101810200000000593|044525593|АЛЬФА-БАНК|НДС 7%/);
});
