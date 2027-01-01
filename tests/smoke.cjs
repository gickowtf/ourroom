const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const classes = new Map();
class Element {
  attachShadow() { this.shadowRoot = {innerHTML:'',querySelectorAll:()=>[],querySelector:()=>null}; }
}
const context={HTMLElement:Element,customElements:{get:n=>classes.get(n),define:(n,c)=>classes.set(n,c)},window:{},console,Date,setInterval,clearInterval};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../ourroom.js'),'utf8'),context);
const Card=classes.get('ourroom-card');
assert.ok(Card);assert.ok(classes.get('ourroom-editor'));
const calls=[];
const states={
 'light.kitchen':{entity_id:'light.kitchen',state:'on',attributes:{}},
 'switch.kitchen':{entity_id:'switch.kitchen',state:'off',attributes:{}},
 'timer.pause':{entity_id:'timer.pause',state:'idle',attributes:{}},
 'sensor.temp':{entity_id:'sensor.temp',state:'21.4',attributes:{unit_of_measurement:'°C'}},
 'sensor.dishwasher':{entity_id:'sensor.dishwasher',state:'12',attributes:{}},
 'input_boolean.motion':{entity_id:'input_boolean.motion',state:'on',attributes:{}},
};
const Editor=classes.get('ourroom-editor'), editor=new Editor();
editor._hass={states:{...states,
  'sensor.kitchen_humidity':{state:'unavailable',attributes:{friendly_name:'Küche Luftfeuchtigkeit'}},
  'sensor.kitchen_temp':{state:'21',attributes:{friendly_name:'Küche Temperatur'}},
}};
editor._config={lights:['light.kitchen'],items:[]};
assert.equal(editor.entityStatus('sensor.not_found').kind,'error');
assert.equal(editor.entityStatus('sensor.kitchen_humidity').kind,'warning');
assert.equal(editor.entityStatus('sensor.kitchen_temp').kind,'ok');
assert.equal(editor.entityStatus('sensor.kitchen_temp',true).kind,'error');
assert.equal(editor.searchEntities('küche temperatur')[0][0],'sensor.kitchen_temp');
assert.equal(editor.searchEntities('kitchen humidity')[0][0],'sensor.kitchen_humidity');
assert.equal(editor.searchEntities('',true).length,1);
assert.equal(editor.searchEntities('',true)[0][0],'switch.kitchen');
const mockPicker={dataset:{picker:'entity'},querySelector:()=>({}),classList:{remove:()=>{}},closest:()=>null};
const updates=[];
editor.showValidation=()=>{};
editor.update=(...args)=>updates.push(args);
assert.equal(editor.selectEntity(mockPicker,'sensor.not_found'),false);
assert.equal(updates.length,0);
assert.equal(editor.selectEntity(mockPicker,'sensor.kitchen_humidity'),true);
assert.equal(updates[0][1],'sensor.kitchen_humidity');
const iconEditor=new Editor();
iconEditor._config={icon:'mdi:home',items:[{type:'sensor',icon:'mdi:gauge'}]};
let emitted=0;
iconEditor.emit=()=>emitted++;
iconEditor.changeIcon('mdi:stairs',null);
assert.equal(iconEditor._config.icon,'mdi:stairs');
iconEditor.changeIcon('mdi:thermometer',{dataset:{index:'0'}});
assert.equal(iconEditor._config.items[0].icon,'mdi:thermometer');
iconEditor.changeIcon('mdi:thermometer',{dataset:{index:'0'}});
assert.equal(emitted,2);
iconEditor.changeIcon(undefined,{dataset:{index:'0'}});
assert.equal(iconEditor._config.items[0].icon,'');
const rootHolder={querySelector:()=>null,closest:()=>null,replaceChildren(picker){this.picker=picker}};
const itemHolder={querySelector:()=>null,closest:()=>({dataset:{index:'0'}}),replaceChildren(picker){this.picker=picker}};
context.document={createElement:()=>({addEventListener(type,fn){this[type]=fn}})};
classes.set('ha-icon-picker',class {});
iconEditor.shadowRoot.querySelectorAll=()=>[rootHolder,itemHolder];
iconEditor.mountIconPickers();
assert.equal(rootHolder.picker.value,'mdi:stairs');
assert.equal(itemHolder.picker.value,'');
rootHolder.picker['value-changed']({detail:{value:'mdi:home-outline'},stopPropagation(){}});
assert.equal(iconEditor._config.icon,'mdi:home-outline');
const demo=new Card();
const contact={entity_id:'binary_sensor.window',state:'on',attributes:{device_class:'window'}};
demo.setConfig({lights:['light.kitchen'],light_icon_only:true,items:[
  {type:'sensor',entity:contact.entity_id,state_colors:{on:'#dc2626',off:'#16a34a'}},
  {type:'action',name:'Pause',icon_only:true,service:'script.turn_on'},
  {type:'action',name:'Details',icon_only:true,service:'script.turn_on'}
]});
const refresh=()=>{demo.hass={states:{...states,[contact.entity_id]:contact}};return demo.shadowRoot.innerHTML};
assert.match(refresh(),/color:#dc2626.*Offen/);
assert.equal(refresh().match(/class="action symbol"/g).length,3);
assert.match(refresh(),/aria-label="Pause"/);
assert.doesNotMatch(refresh(),/>Pause</);
contact.state='off';
assert.match(refresh(),/color:#16a34a.*Geschlossen/);
contact.state='unavailable';
assert.doesNotMatch(refresh(),/Geschlossen|color:#16a34a/);
assert.match(refresh(),/mdi:help-circle-outline/);
for(const kind of ['window','door']){
  contact.attributes.device_class=kind;
  contact.state='on';
  assert.ok(refresh().includes('mdi:'+kind+'-open'));
  contact.state='off';
  assert.ok(refresh().includes('mdi:'+kind+'-closed'));
}
classes.set('ha-state-icon',class {});
const autoCard=new Card();
autoCard.setConfig({items:['sensor','status','action','toggle','progress'].map(type=>({
  type,entity:contact.entity_id,state_colors:{on:'red',off:'green'}
})).concat([{type:'sensor',entity:contact.entity_id,icon:'mdi:star'}])});
const nodes=Array.from({length:5},(_,i)=>({dataset:{autoIcon:String(i)}}));
autoCard.shadowRoot.querySelectorAll=q=>q.startsWith('ha-state-icon')?nodes:[];
for(const state of ['on','off','unavailable']){
 const next={...contact,state};
 const ha={states:{[contact.entity_id]:next}};
 autoCard.hass=ha;
 assert.equal(autoCard.shadowRoot.innerHTML.match(/<ha-state-icon /g).length,5);
 assert.ok(autoCard.shadowRoot.innerHTML.includes('icon="mdi:star"'));
 for(const node of nodes){assert.equal(node.stateObj,next);assert.equal(node.hass,ha)}
 if(state==='on')assert.match(autoCard.shadowRoot.innerHTML,/data-auto-icon="0" style="color:red"/);
 if(state==='off')assert.match(autoCard.shadowRoot.innerHTML,/data-auto-icon="0" style="color:green"/);
}
classes.delete('ha-state-icon');
{
 const capture=new Editor();
 const h=capture._hass={areas:{office:{area_id:'office',name:'Büro & Co'}},
  devices:{desk:{area_id:'office'}},entities:{},states:{}};
 for(const [id,state,area_id] of [['desk','on',null],['extra','off','office'],['missing','unknown','office'],['lost','unavailable','office'],['other','on','hall']]){
   h.entities['light.'+id]={area_id,device_id:'desk'};
   h.states['light.'+id]={state};
 }
 h.entities['switch.desk']={area_id:'office'};
 h.states['switch.desk']={state:'on'};
 const ids=mode=>Array.from(capture.roomLights('office',mode),x=>x.entity);
 assert.deepEqual(ids('on'),['light.desk']);
 assert.deepEqual(ids('off'),['light.extra']);
 assert.deepEqual(ids('all'),['light.desk','light.extra']);
 const old=[{entity:'sensor.temp',op:'gt',state:'20'},{entity:'light.extra',state:'on'}];
 capture._config={items:[{type:'action',entity:'scene.office',active_when:old}]};
 let emits=0;
 capture.emit=()=>emits++;
 capture.render=()=>{};
 const room={value:''},mode={value:'all'},replace={},report={},button={};
 const elements={'[data-room]':room,'[data-light-filter]':mode,'[data-replace]':replace,'[data-report]':report,button};
 const box={open:true,querySelector:k=>elements[k]};
 capture.bindRoomCapture(box,{dataset:{index:0}});
 box.ontoggle();
 assert.match(room.innerHTML,/Büro &amp; Co/);
 assert.ok(button.disabled);
 room.value='office';room.onchange();
 assert.match(report.textContent,/light.desk/);
 button.onclick();
 const item=()=>capture._config.items[0];
 assert.equal(item().active_when.length,3);
 assert.equal(item().active_when[1].state,'on');
 button.onclick();
 assert.equal(emits,1);
 replace.checked=true;mode.value='off';mode.onchange();
 h.states['light.extra'].state='unavailable';
 button.onclick();
 assert.equal(emits,1);
 mode.value='on';mode.onchange();button.onclick();
 assert.equal(emits,2);
 assert.equal(item().entity,'scene.office');
 assert.equal(JSON.stringify(item().active_when),'[{"entity":"light.desk","state":"on"}]');
}
{
 const v=new Card(),id='sensor.humidity';
 const base={type:'sensor',name:'Badfeuchte',entity:id,visibility_entity:id,visibility_state:'<= 60'};
 const show=(state,extra={})=>{
   v.setConfig({items:[{...base,...extra}]});
   v.hass={states:{[id]:{entity_id:id,state,attributes:{unit_of_measurement:'%'}}}};
   return v.shadowRoot.innerHTML.includes('title="Badfeuchte"');
 };
 for(const state of ['9','59.9','60','60.0'])assert.ok(show(state),state);
 for(const state of ['60.1','100','unknown','unavailable','abc'])assert.ok(!show(state),state);
 for(const [op,state,result] of [['eq','60.0',true],['ne','61',true],['lt','60',false],['lte','60',true],['gt','60',false],['gte','60',true],['between','70',true],['between','71',false],['contains','160',true],['missing','unknown',true],['missing','60',false]])
   assert.equal(show(state,{visibility_op:op,visibility_state:'60',visibility_max:70}),result,op);
 assert.ok(show('61',{visibility_state:'>60,5'}));
 assert.ok(show('unavailable',{visibility_state:'unavailable'}));
 assert.ok(show('on',{visibility_state:undefined}));
 assert.ok(show('85',{visibility_entity:''}));
 const ed=new Editor();
 ed._config={items:[base]}; ed._hass={states};
 ed.shadowRoot.querySelector=()=>({}); ed.bindNavigation=()=>{}; ed.emit=()=>{};
 ed.render();
 assert.match(ed.shadowRoot.innerHTML,/value="lte" selected>Kleiner oder gleich/);
 assert.match(ed.shadowRoot.innerHTML,/data-key="visibility_state" value="60"/);
 const parent={dataset:{index:0}};
 ed.update('visibility_state','65',parent);
 assert.equal(ed._config.items[0].visibility_op,'lte');
 ed.update('visibility_op','between',parent);
 assert.match(ed.shadowRoot.innerHTML,/data-key="visibility_max"/);
 ed.update('visibility_op','missing',parent);
 assert.doesNotMatch(ed.shadowRoot.innerHTML,/data-key="visibility_state"/);
}
{
 let pending;
 context.setTimeout=(fn,ms)=>{assert.equal(ms,600);pending=fn;return 1};
 context.clearTimeout=()=>{pending=null};
 context.CustomEvent=class {constructor(type,options){this.type=type;Object.assign(this,options)}};
 const events=[],services=[],timer=new Card(),key='timer.pause';
 const item={type:'progress',entity:key,duration:480,hold_action:{action:'perform-action',perform_action:'timer.cancel',target:{entity_id:key}}};
 timer.dispatchEvent=e=>events.push(e);
 const b={dataset:{progress:'0'},setPointerCapture(){}};
 timer.shadowRoot.querySelectorAll=q=>q==='button'?[b]:[];
 timer.setConfig({items:[item]});
 timer.hass={states:{[key]:{state:'active',attributes:{}}},callService:async(...a)=>services.push(a)};
 assert.match(timer.shadowRoot.innerHTML,/data-progress="0"/);
 const down={button:0,isPrimary:true,pointerId:3,clientX:42,clientY:45};
 const click={detail:1,stopPropagation(){}};
 b.onpointerdown(down);b.onpointerup({...down,type:'pointerup'});b.onclick(click);
 assert.equal(pending,null);
 assert.equal(events[0].type,'hass-more-info');
 assert.equal(events[0].detail.entityId,key);
 assert.ok(events[0].bubbles && events[0].composed);
 b.onpointerdown(down);b.onpointermove({...down,clientY:75});b.onclick(click);
 assert.equal(pending,null);
 b.onpointerdown(down);b.onpointercancel({...down,type:'pointercancel'});b.onclick(click);
 assert.equal(pending,null);
 assert.equal(services.length,0);
 b.onpointerdown(down);pending();b.onclick(click);
 assert.equal(events.length,1);
 assert.equal(JSON.stringify(services),JSON.stringify([['timer','cancel',{}, {entity_id:key}]]));
 b.onpointerdown(down);timer.disconnectedCallback();assert.equal(pending,null);
 const ed=new Editor();
 ed._config={items:[{type:'progress',entity:key}]};ed._hass={states};
 ed.shadowRoot.querySelector=()=>({}); ed.bindNavigation=()=>{};ed.emit=()=>{};
 ed.render();
 assert.match(ed.shadowRoot.innerHTML,/value="more-info" selected/);
 ed.update('hold_action','timer.cancel',{dataset:{index:0}});
 assert.equal(ed._config.items[0].hold_action.perform_action,'timer.cancel');
 assert.match(ed.shadowRoot.innerHTML,/value="timer.cancel" selected/);
}
{
 const room=new Card();
 const timer={type:'progress',entity:'timer.pause',duration:480,display:'inline',visibility_entity:'timer.pause',visibility_state:'active',icon_color:'#ff9800'};
 const config={compact:true,min_height:'uniform',lights:['switch.kitchen'],light_icon_only:true,items:[timer]};
 const html=()=>room.shadowRoot.innerHTML;
 room.setConfig(config);
 room.hass={states};
 assert.match(html(),/min-height:156px/);
 assert.match(html(),/class="action-anchor"/);
 assert.doesNotMatch(html(),/data-time="0"|class="edge-bars"/);
 room.hass={states:{...states,'timer.pause':{entity_id:'timer.pause',state:'active',attributes:{remaining:'00:04:00'}}}};
 assert.match(html(),/class="sensors".*data-progress="0".*data-time="0".*class="action-anchor".*class="edge-bars".*data-fill="0".*--bar-color:#ff9800/);
 assert.doesNotMatch(html(),/class="rows"/);
 assert.match(html(),/min-height:156px/);
 room.setConfig({...config,min_height:192,items:[timer,{...timer,display:'row',progress_bar:'bottom'}]});
 assert.match(html(),/min-height:192px/);
 assert.match(html(),/class="rows".*class="action-anchor".*class="edge-bars".*data-fill="0".*data-fill="1"/);
 room.setConfig({...config,compact:false,items:[{...timer,progress_bar:'none'}]});
 assert.match(html(),/min-height:176px/);
 assert.doesNotMatch(html(),/data-fill="0"/);
 const ed=new Editor();
 ed._config=config;ed._hass={states};
 ed.shadowRoot.querySelector=()=>({});ed.bindNavigation=()=>{};ed.emit=()=>{};
 ed.render();
 assert.match(ed.shadowRoot.innerHTML,/value="uniform" selected/);
 assert.match(ed.shadowRoot.innerHTML,/value="inline" selected/);
 ed.update('height_mode','custom');
 assert.match(ed.shadowRoot.innerHTML,/data-key="min_height"/);
 ed.update('min_height','183');
 assert.equal(ed._config.min_height,183);
 ed.update('height_mode','auto');
 assert.equal(ed._config.min_height,0);
}
{
 const room=new Card();
 const items=['a','b'].map(id=>({type:'progress',unit:'percent',display:'inline',entity:'sensor.'+id,
   visibility_entity:'sensor.status_'+id,visibility_state:'running',icon_color:id==='a'?'blue':'purple'}));
 const values={'sensor.a':{state:'37.5'},'sensor.b':{state:'81'},'sensor.status_a':{state:'running'},'sensor.status_b':{state:'running'}};
 const labels=[{dataset:{time:'0'}},{dataset:{time:'1'}}],fills=[{style:{}},{style:{}}];
 room.shadowRoot.querySelectorAll=q=>q==='[data-time]'?labels:[];
 room.shadowRoot.querySelector=q=>fills[Number(q.match(/\d+/)[0])];
 room.setConfig({progress_bars:'stacked',items});
 room.hass={states:values};
 assert.match(room.shadowRoot.innerHTML,/class="edge-bars stacked".*data-fill="0".*blue.*data-fill="1".*purple/);
 assert.equal(labels[0].textContent,'37.5 %');
 assert.equal(fills[1].style.width,'81%');
 values['sensor.status_a'].state='finish';
 labels.shift();
 room.hass={states:values};
 assert.doesNotMatch(room.shadowRoot.innerHTML,/class="edge-bars stacked"|data-fill="0"/);
 assert.match(room.shadowRoot.innerHTML,/class="edge-bars".*data-fill="1".*purple/);
 for(const [v,expected] of [['0','0 %'],['100','100 %'],['50,5 %','50.5 %'],['unknown','—'],['-1','—'],['101','—']]){
   values['sensor.b'].state=v;room.hass={states:values};
   assert.equal(labels[0].textContent,expected);
   if(expected==='—')assert.equal(fills[1].style.width,'0%');
 }
 labels[0].dataset.time='0';
 room.setConfig({items:[{type:'progress',entity:'sensor.b',progress_entity:'sensor.a',unit:'minutes'}]});
 values['sensor.b'].state='5';room.hass={states:values};
 assert.equal(labels[0].textContent,'05:00');
 assert.equal(fills[0].style.width,'37.5%');
 values['sensor.a'].state='42';room.hass={states:values};
 assert.equal(fills[0].style.width,'42%');
 const ed=new Editor();
 ed._config={items};ed._hass={states:values};
 ed.shadowRoot.querySelector=()=>({});ed.bindNavigation=()=>{};ed.emit=()=>{};
 ed.render();
 assert.match(ed.shadowRoot.innerHTML,/data-key="progress_bars"/);
 assert.match(ed.shadowRoot.innerHTML,/value="percent" selected/);
 ed.update('unit','minutes',{dataset:{index:0}});
 assert.match(ed.shadowRoot.innerHTML,/data-picker="progress_entity"/);
}
{
 const room=new Card(),lights=['light.a','light.b','light.c'];
 const config={lights,show_light_button:false,items:[{type:'action',entity:'timer.pause',service:'timer.start',name:'7 Minuten Licht'}]};
 room.setConfig(config);
 for(const count of [3,1,0]){
   room.hass={states:Object.fromEntries(lights.map((id,i)=>[id,{state:i<count?'on':'off',attributes:{}}]))};
   const html=room.shadowRoot.innerHTML;
   assert.ok(html.includes(['Licht aus','1 Licht an','','3 Lichter an'][count]));
   assert.equal(html.includes('class="room-icon on"'),count>0);
   assert.doesNotMatch(html,/data-light/);
   assert.match(html,/data-action="0"/);
 }
 room.setConfig({...config,items:[]});
 assert.doesNotMatch(room.shadowRoot.innerHTML,/class="actions"/);
 room.setConfig({lights});
 assert.match(room.shadowRoot.innerHTML,/data-light/);
 const ed=new Editor();
 ed._config={lights,items:[],light_icon_only:true};ed._hass={states};
 ed.shadowRoot.querySelector=()=>({});ed.bindNavigation=()=>{};ed.emit=()=>{};
 ed.render();
 assert.match(ed.shadowRoot.innerHTML,/data-key="show_light_button" checked/);
 ed.update('show_light_button',false);
 assert.doesNotMatch(ed.shadowRoot.innerHTML,/data-key="light_icon_only"/);
 ed.update('show_light_button',true);
 assert.match(ed.shadowRoot.innerHTML,/data-key="light_icon_only" checked/);
}
const symbols=new Card();
symbols.setConfig({items:[
  {type:'sensor',name:'Fenster',entity:'binary_sensor.window',icon_only:true,state_colors:{on:'red',off:'green'}},
  {type:'sensor',entity:'sensor.temp'}
]});
for(const [state,icon,text,color] of [['on','window-open','Offen','red'],['off','window-closed','Geschlossen','green'],['unavailable','help-circle-outline','Nicht verfügbar',null]]){
  symbols.hass={states:{...states,'binary_sensor.window':{entity_id:'binary_sensor.window',state,attributes:{device_class:'window'}}}};
  const html=symbols.shadowRoot.innerHTML;
  assert.ok(html.includes('aria-label="Fenster – '+text+'"'));
  assert.ok(html.includes('mdi:'+icon));
  assert.ok(!html.includes('</ha-icon>'+text));
  if(color)assert.ok(html.includes('style="color:'+color+'"'));
  assert.ok(html.includes('21.4 °C'));
}
const colors=new Editor();
colors._config={items:[{state_colors:{off:'green'}}]};
colors.emit=()=>{};colors.render=()=>{};
colors.update('state_colors.on','red',{dataset:{index:0}});
assert.equal(colors._config.items[0].state_colors.on,'red');
colors.update('state_colors.on','',{dataset:{index:0}});
assert.equal(colors._config.items[0].state_colors.on,undefined);
assert.equal(colors._config.items[0].state_colors.off,'green');
const card=new Card();
card.setConfig({name:'<Kitchen>',icon_color:'#123abc',lights:['light.kitchen','switch.kitchen'],items:[
 {type:'sensor',entity:'sensor.temp',icon_color:'orange'},
 {type:'action',name:'Pause',service:'script.turn_on',entity:'script.pause'},
 {type:'toggle',entity:'input_boolean.motion'},
 {type:'progress',name:'Timer',entity:'timer.pause',visibility_entity:'timer.pause',visibility_state:'active',duration:420},
 {type:'progress',name:'Dishwasher',entity:'sensor.dishwasher',unit:'minutes',duration:3600},
 {type:'status',name:'Missing',entity:'sensor.missing',icon_color:'red;display:none'},
]});
card.hass={states,callService:async(...args)=>calls.push(args)};
assert.match(card.shadowRoot.innerHTML,/&lt;Kitchen&gt;/);
assert.match(card.shadowRoot.innerHTML,/21.4 °C/);
assert.match(card.shadowRoot.innerHTML,/style="color:#123abc"/);
assert.match(card.shadowRoot.innerHTML,/style="color:orange"/);
assert.doesNotMatch(card.shadowRoot.innerHTML,/style="color:red;display:none"/);
assert.match(card.shadowRoot.innerHTML,/Licht aus/);
assert.doesNotMatch(card.shadowRoot.innerHTML,/data-time="3"/);
assert.match(card.shadowRoot.innerHTML,/Nicht verfügbar/);
const button=(key,value='')=>({hasAttribute:name=>name===key,dataset:{[key.replace('data-','')]:value}});
module.exports = (async()=>{
 const sceneCard=new Card(),sceneCalls=[];
 const sceneAction={type:'action',entity:'scene.standard',service:'scene.turn_on',icon:'mdi:sofa',
   active_color:'#123abc',inactive_color:'#654321',active_when:[
     {entity:'light.main',state:'on'},
     {entity:'light.indirect',attribute:'brightness',op:'between',value:100,max:150}
   ]};
 const room={ 'light.main':{state:'on'},'light.indirect':{state:'on',attributes:{brightness:100}},
   'light.table':{state:'off'},'scene.standard':{state:'2026-01-01'} };
 sceneCard.setConfig({items:[sceneAction]});
 const checkScene=()=>{
   sceneCard.hass={states:room,callService:async(...a)=>sceneCalls.push(a)};
   return sceneCard.shadowRoot.innerHTML.includes('mdi:sofa" style="color:#123abc"');
 };
 assert.ok(checkScene());
 room['light.table'].state='on';
 assert.ok(checkScene());
 room['light.indirect'].attributes.brightness=151;
 assert.ok(!checkScene());
 room['light.indirect'].attributes.brightness=150;
 assert.ok(checkScene());
 delete room['light.indirect'].attributes.brightness;
 assert.ok(!checkScene());
 sceneCard.setConfig({items:[{...sceneAction,active_mode:'or'}]});
 assert.ok(checkScene());
 room['light.main'].state='unavailable';
 assert.ok(!checkScene());
 await sceneCard.run(button('data-action','0'));
 assert.deepEqual(JSON.parse(JSON.stringify(sceneCalls)),[['scene','turn_on',{},{entity_id:'scene.standard'}]]);
 const sceneUI=new Editor();
 sceneUI._config={items:[sceneAction]};
 sceneUI._hass={states:room};sceneUI.shadowRoot.querySelector=()=>({});sceneUI.bindNavigation=()=>{};
 sceneUI.emit=()=>{};sceneUI.render();
 assert.match(sceneUI.shadowRoot.innerHTML,/Eigene Statuslogik .2./);
 assert.match(sceneUI.shadowRoot.innerHTML,/data-picker="check-1"/);
 sceneUI.update('check-1','light.table',{dataset:{index:0}});
 assert.equal(sceneUI._config.items[0].active_when[1].entity,'light.table');
 assert.equal(sceneUI._config.items[0].entity,'scene.standard');

 const dining=new Card(),serviceCalls=[];
 const lamp='light.dining_table';
 const lampItem={type:'action',name:'',entity:lamp,icon_only:true,icon:'mdi:ceiling-light',
   service:'light.toggle',state_colors:{on:'#ffb300',off:'#808080'}};
 const updateLamp=state=>{dining.hass={states:{...states,[lamp]:{state,attributes:{friendly_name:'Esstisch'}}},
   callService:async(...args)=>serviceCalls.push(args)};return dining.shadowRoot.innerHTML};
 dining.setConfig({lights:['light.kitchen'],items:[lampItem]});
 assert.match(updateLamp('off'),/mdi:ceiling-light" style="color:#808080"/);
 await dining.run(button('data-action','0'));
 assert.deepEqual(JSON.parse(JSON.stringify(serviceCalls)),[['light','toggle',{},{entity_id:lamp}]]);
 assert.match(updateLamp('on'),/mdi:ceiling-light" style="color:#ffb300"/);
 assert.doesNotMatch(updateLamp('unavailable'),/color:#ffb300|color:#808080/);
 const pickerEditor=new Editor();
 pickerEditor._hass={states,services:{switch:{toggle:{}},light:{turn_on:{},toggle:{name:'Toggle'}},script:{kitchen:{name:'Küchenpause'}}}};
 assert.equal(pickerEditor.serviceOptions(lamp,'')[0].value,'light.toggle');
 assert.equal(pickerEditor.serviceOptions(lamp,'Umschalten')[0].value,'light.toggle');
 assert.equal(pickerEditor.serviceOptions(lamp,'küchenpause')[0].value,'script.kitchen');
 assert.equal(pickerEditor.serviceOptions(lamp,'light.turn_on').length,1);
 pickerEditor._config={items:[lampItem]};
 pickerEditor.shadowRoot.querySelector=()=>({});
 pickerEditor.bindNavigation=()=>{};
 pickerEditor.render();
 assert.match(pickerEditor.shadowRoot.innerHTML,/data-service-picker/);
 assert.match(pickerEditor.shadowRoot.innerHTML,/Ein .on./);
 assert.match(pickerEditor.shadowRoot.innerHTML,/Nur Symbol anzeigen/);

 const paths=new Editor();
 paths._hass={panels:{lovelace:{component_name:'lovelace',title:'Home'}},callWS:async q=>{
   if(q.type==='lovelace/dashboards/list')return [{url_path:'tablet-home',title:'Tablet'}];
   if(q.url_path===null)throw Error('no views');
   return {views:[{title:'Küche'},{title:'Flur',path:'stairs'}]};
 }};
 const links=await paths.destinations();
 assert.ok(links.some(d=>d.path==='/tablet-home/0'&&d.name.includes('Küche')));
 assert.ok(links.some(d=>d.path==='/tablet-home/stairs'));
 assert.ok(links.some(d=>d.path==='/lovelace'));
 const sample=new Card();
 const paint=(state,op,value,max)=>{
   sample.setConfig({items:[{type:'sensor',entity:'sensor.temp',color_rules:[{op,value,max,color:'#123456'}]}]});
   sample.hass={states:{'sensor.temp':{state,attributes:{}}}};
   return sample.shadowRoot.innerHTML.includes('color:#123456');
 };
 assert.ok(paint('22.4','between','20,5',22.4));
 assert.ok(paint('-1','lt',0));
 assert.ok(paint('22','lte',22));
 assert.ok(paint('22','gte',22));
 assert.ok(!paint('22','gt',22));
 assert.ok(!paint('22','gt',''));
 assert.ok(paint('running','eq','running'));
 assert.ok(paint('active','ne','idle'));
 assert.ok(paint('running','contains','run'));
 assert.ok(paint('unknown','missing'));
 assert.ok(!paint('unavailable','ne','idle'));
 assert.ok(!paint('unavailable','lt',10));
 const ui=new Editor();
 ui._config={items:[{type:'sensor',entity:'sensor.temp'}]};
 ui._hass={states};
 ui.shadowRoot.querySelector=()=>({});
 ui.bindNavigation=()=>{};
 ui.render();
 assert.ok(ui.shadowRoot.innerHTML.includes('Farbregel hinzufügen'));
 assert.ok(ui.shadowRoot.innerHTML.includes('Nur Symbol anzeigen'));
 assert.ok(!ui.shadowRoot.innerHTML.includes('Ein (on)'));
 ui._config.items[0].entity='binary_sensor.contact';
 ui.render();
 assert.ok(ui.shadowRoot.innerHTML.includes('Ein (on)'));
 await card.run(button('data-light'));
 assert.deepEqual(JSON.parse(JSON.stringify(calls.slice(0,2))),[['light','turn_off',{}, {entity_id:['light.kitchen']}],['switch','turn_off',{}, {entity_id:['switch.kitchen']}]]);
 await card.run(button('data-action','1'));
 assert.equal(calls[2][1],'turn_on');
 assert.equal(calls[2][3].entity_id,'script.pause');
 await card.run(button('data-toggle','2'));
 assert.equal(calls[3][0],'input_boolean');
 assert.equal(calls[3][1],'turn_off');
 states['timer.pause']={entity_id:'timer.pause',state:'active',attributes:{finishes_at:new Date(Date.now()+65000).toISOString()}};
 card.hass={states,callService:async(...args)=>calls.push(args)};
 assert.match(card.shadowRoot.innerHTML,/data-time="3"/);
 const time=[{dataset:{time:'3'}},{dataset:{time:'4'}}];
 const bar={style:{}};
 card.shadowRoot.querySelectorAll=()=>time;
 card.shadowRoot.querySelector=()=>bar;
 card.tick();
 assert.ok(['01:05','01:04'].includes(time[0].textContent));
 assert.equal(time[1].textContent,'12:00');
 assert.equal(bar.style.width,'20%');
 states['timer.pause']={entity_id:'timer.pause',state:'idle',attributes:{}};
 card.shadowRoot.querySelectorAll=()=>[];
 card.hass={states};
 assert.doesNotMatch(card.shadowRoot.innerHTML,/data-time="3"/);
 assert.throws(()=>card.setConfig({items:[{type:'invalid'}]}),/unsupported item/);
 console.log('OurRoom smoke tests passed.');
 return 'OurRoom smoke tests passed.';
})();
