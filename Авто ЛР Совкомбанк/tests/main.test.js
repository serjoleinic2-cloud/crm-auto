'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

async function createApp(result) {
  const handlers = new Map();
  const identity = [];
  const saved = [];
  const calls = [];
  const dialogOptions = [];
  const owner = { isDestroyed: () => false, focus: () => calls.push('window-focus'), webContents: { focus: () => calls.push('contents-focus') } };
  class BrowserWindow {
    static fromWebContents(sender) { assert.equal(sender, 'test-renderer'); return owner; }
    constructor() { this.webContents = { setWindowOpenHandler() {} }; }
    loadFile() {}
  }
  const electron = {
    app: { setName: name=>identity.push(['name',name]),setPath:(key,value)=>identity.push([key,value]),getPath:()=>'/test-appdata',whenReady: () => {identity.push(['ready']);return Promise.resolve()}, on() {} }, BrowserWindow,
    session: { defaultSession: { webRequest: { onBeforeRequest() {} } } },
    ipcMain: { handle: (name, handler) => handlers.set(name, handler) },
    dialog: { showSaveDialog: async (parent, options) => {
      assert.equal(parent, owner);
      assert.ok(options.filters[0].extensions.length);
      calls.push('dialog');
      dialogOptions.push(options);
      if (result instanceof Error) throw result;
      return result;
    } }
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../main.js'), 'utf8'), {
    __dirname: path.join(__dirname, '..'),
    require: name => name === 'electron' ? electron : name === 'fs' ? {
      mkdirSync: (folder, options) => {assert.equal(options.recursive,true);identity.push(['mkdir',folder])},
      writeFileSync: (file, buffer, options) => saved.push({file, buffer, options})
    } : name.startsWith('./') ? require(path.join(__dirname, '..', name)) : require(name)
  });
  await Promise.resolve();
  return { handlers, saved, calls, dialogOptions, identity };
}
const fixture = {
  number:'TEST-001',date:'2026-10-28',managerPhone:'+7 112 299 33 88',managerEmail:'manager@example.invalid',
  fullName:'Тестов Тест Тестович',birthDate:'1990-01-15',phone:'+7 112 299 33 88',
  email:'test@example.invalid',inn:'000000000000',passportSeries:'00 00',passportNumber:'000000',
  passportDate:'2010-02-20',passportAuthority:'Тестовый отдел',passportCode:'222-333',
  address:'г. Тестовый, ул. Примерная, д. 1',body:'Седан',brand:'Тест',model:'Пример',
  carYear:'2024',engine:'2000',engineType:'Бензин',drive:'Передний',gearbox:'АКПП',
  configuration:'Тест',color:'Белый',payment:'1.950.000 р.'
};
for (const channel of ['contract:save', 'consent:save']) {
  test(`${channel}: parented dialog, real document, restored focus`, async () => {
    const app = await createApp({canceled:false,filePath:'test-output'});
    const result = await app.handlers.get(channel)({sender:'test-renderer'}, fixture);
    assert.equal(result.ok, true);
    assert.deepEqual(app.calls, ['dialog','window-focus','contents-focus']);
    assert.equal(app.saved.length, 1);
    assert.equal(app.saved[0].options.flag, 'wx');
    assert.ok(app.saved[0].buffer.length > 1000);
    if(channel === 'contract:save'){
      const xml=new (require('pizzip'))(app.saved[0].buffer).file('word/document.xml').asText();
      assert.ok(xml.replace(/<[^>]*>/g,'').includes('1.950.000 р.'));
      assert.ok(xml.replace(/<[^>]*>/g,'').includes('manager@example.invalid'));
    }
    assert.equal(app.saved[0].buffer.subarray(0,2).toString(), 'PK');
    assert.deepEqual(Array.from(app.dialogOptions[0].filters[0].extensions), ['docx']);
    assert.ok(app.dialogOptions[0].defaultPath.endsWith('.docx'));
    if(channel === 'contract:save') assert.equal(app.dialogOptions[0].defaultPath, '№TEST-001_Договор_Тестов_Тест_Тестович.docx');
  });
  test(`${channel}: cancel restores focus without writing`, async () => {
    const app = await createApp({canceled:true});
    const result = await app.handlers.get(channel)({sender:'test-renderer'}, fixture);
    assert.equal(result.cancelled, true);
    assert.deepEqual(app.calls, ['dialog','window-focus','contents-focus']);
    assert.equal(app.saved.length, 0);
  });
  test(`${channel}: dialog failure restores focus and reports the error`, async () => {
    const app = await createApp(new Error('Test dialog failure'));
    const result = await app.handlers.get(channel)({sender:'test-renderer'}, fixture);
    assert.equal(result.error, 'Test dialog failure');
    assert.deepEqual(app.calls, ['dialog','window-focus','contents-focus']);
    assert.equal(app.saved.length, 0);
  });
  test(`${channel}: invalid dates return an error without opening a dialog`, async () => {
    const app = await createApp({canceled:false,filePath:'unused'});
    const result = await app.handlers.get(channel)({sender:'test-renderer'}, {...fixture,date:'2026-02-30',passportDate:'2026-02-30'});
    assert.match(result.error, /неверная дата/);
    assert.equal(app.calls.length, 0);
    assert.equal(app.saved.length, 0);
  });
}

 test('Sovcombank has its own profile before Electron is ready and a distinct installer identity', async()=>{
  const instance=await createApp({canceled:true});
  assert.deepEqual(instance.identity,[['name','Авто ЛР Совкомбанк'],['mkdir',path.join('/test-appdata','AutoLR-Sovcombank')],['userData',path.join('/test-appdata','AutoLR-Sovcombank')],['ready']]);
  const pkg=require('../package.json');
  assert.equal(pkg.name,'auto-lr-sovcombank');
  assert.equal(pkg.build.appId,'ru.autolr.contracts.sovcombank');
  assert.equal(pkg.build.productName,'Авто ЛР Совкомбанк');
  assert.equal(pkg.build.executableName,'AutoLR-Sovcombank');
  const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  assert.ok(html.includes('версия '+pkg.version));
 });
