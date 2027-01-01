/* OurRoom 0.1.14 — dependency-free Lovelace room card */
(() => {
  const VERSION = '0.1.14';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const iconColor = value => typeof value==='string' && /^(?:#[0-9a-f]{3,4}|#[0-9a-f]{6}|#[0-9a-f]{8}|[a-z]+)$/i.test(value.trim()) ? value.trim() : '';
  const list = value => Array.isArray(value) ? value : [];
  const entity = (hass, id) => hass?.states?.[id];
  const available = s => !!s && !['unknown','unavailable'].includes(s.state);
  const title = (hass, item) => item.name || entity(hass,item.entity)?.attributes?.friendly_name || item.entity || 'Element';
  const format = seconds => {
    const n = Math.max(0,Math.ceil(seconds));
    return (n>=3600 ? Math.floor(n/3600)+':' : '') + String(Math.floor(n/60)%60).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
  };
  function seconds(value) {
    if (typeof value === 'number') return Number.isFinite(value) && value>=0 ? value : null;
    if (typeof value !== 'string' || !value.trim()) return null;
    if (/^\d+(?::\d{1,2}){1,2}$/.test(value)) return value.split(':').reduce((n,v)=>n*60+Number(v),0);
    const n = Number(value); return Number.isFinite(n)&&n>=0 ? n : null;
  }
  function remaining(s, item, now=Date.now()) {
    if (!available(s)) return null;
    const a=s.attributes||{};
    if (s.entity_id?.startsWith('timer.') || s.state==='active' && a.finishes_at) {
      if(s.state==='active' && a.finishes_at) {
        const end=Date.parse(a.finishes_at);
        if(Number.isFinite(end)) return Math.max(0,(end-now)/1000);
      }
      return seconds(a.remaining);
    }
    const value = item.remaining_attribute ? a[item.remaining_attribute] : s.state;
    const end = typeof value==='string' && /T\d{2}:\d{2}/.test(value) ? Date.parse(value) : NaN;
    if (Number.isFinite(end)) return Math.max(0,(end-now)/1000);
    const n=seconds(value);
    return n===null ? null : n*(item.unit==='minutes'?60:item.unit==='hours'?3600:1);
  }
  const operators={eq:'Ist gleich',ne:'Ist ungleich',lt:'Kleiner als',lte:'Kleiner oder gleich',gt:'Größer als',gte:'Größer oder gleich',between:'Zwischen (inkl.)',contains:'Enthält',missing:'Nicht verfügbar'};
  function numeric(value){
    const text=String(value??'').trim().replace(',','.');
    return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text)?Number(text):NaN;
  }
  function matches(rule,s){
    if(rule.op==='missing')return !available(s);
    if(!available(s)||!String(rule.value??'').trim())return false;
    const a=String(s.state),b=String(rule.value),x=numeric(a),y=numeric(b);
    const equal=Number.isFinite(x)&&Number.isFinite(y)?x===y:a===b;
    switch(rule.op){
      case 'eq':return equal;
      case 'ne':return !equal;
      case 'contains':return a.includes(b);
      case 'lt':return x<y;
      case 'lte':return x<=y;
      case 'gt':return x>y;
      case 'gte':return x>=y;
      case 'between':return x>=y&&x<=numeric(rule.max);
      default:return false;
    }
  }
  function conditionMatches(h,rule){
    if(!rule?.entity)return false;
    const source=entity(h,rule.entity);
    let sample=source;
    if(rule.attribute){
      const attrs=source?.attributes;
      const value=available(source)&&attrs&&Object.hasOwn(attrs,rule.attribute)?attrs[rule.attribute]:null;
      sample=value==null?undefined:{state:String(value)};
    }
    return matches({op:rule.op||'eq',value:rule.state??rule.value,max:rule.max},sample);
  }
  function actionColor(h,item){
    const checks=list(item.active_when);
    if(!checks.length)return stateColor(item,entity(h,item.entity));
    const test=rule=>conditionMatches(h,rule);
    const active=item.active_mode==='or'?checks.some(test):checks.every(test);
    return active?(iconColor(item.active_color)||'#ff9800'):
      (iconColor(item.inactive_color)||iconColor(item.icon_color)||'#808080');
  }
  function stateColor(item,s){
    for(const rule of list(item.color_rules)){
      if(rule&&iconColor(rule.color)&&matches(rule,s))return rule.color;
    }
    const key=s?.state??'unavailable';
    return iconColor(item.state_colors?.[key]) || item.icon_color;
  }
  function sensorText(item,s){
    if(!available(s))return '—';
    if(typeof item.state_labels?.[s.state]==='string')return item.state_labels[s.state];
    if(item.entity?.startsWith('binary_sensor.') && ['window','door','opening','garage_door'].includes(s.attributes?.device_class)){
      return s.state==='on'?'Offen':s.state==='off'?'Geschlossen':'—';
    }
    return (s.state+' '+(item.unit||s.attributes?.unit_of_measurement||'')).trim();
  }
  const comparisons={'<':'lt','<=':'lte','>':'gt','>=':'gte','!=':'ne','==':'eq','=':'eq'};
  function visibilityRule(item){
    const value=item.visibility_state??'on';
    const prefix=!item.visibility_op && String(value).match(/^\s*(<=|>=|!=|==|<|>|=)\s*(.+?)\s*$/);
    if(prefix)return {op:comparisons[prefix[1]],value:prefix[2]};
    return {op:item.visibility_op||'eq',value,max:item.visibility_max,literal:!item.visibility_op};
  }
  function visible(hass,item) {
    if (!item.visibility_entity) return true;
    const s=entity(hass,item.visibility_entity);
    const rule=visibilityRule(item);
    // Keep literal legacy states, including 'unknown' and 'unavailable'.
    if(rule.literal)
      return !!s && String(s.state)===String(rule.value);
    return matches(rule,s);
  }
  function normalize(config) {
    if(!config || typeof config!=='object') throw new Error('OurRoom: configuration required');
    for (const key of ['lights','items']) if (config[key]!==undefined && !Array.isArray(config[key])) throw new Error('OurRoom: '+key+' must be an array');
    for (const item of list(config.items)) if (!item || !['sensor','action','toggle','status','progress'].includes(item.type)) throw new Error('OurRoom: unsupported item type');
    return {...config,lights:list(config.lights).filter(id=>typeof id==='string'),items:list(config.items)};
  }
  function progressAction(item,key){
    const config=item[key];
    if(!config)return key==='tap_action'?'more-info':'none';
    if(config.action==='more-info')return 'more-info';
    if(key==='hold_action' && item.entity?.startsWith('timer.') &&
       config.action==='perform-action' && config.perform_action==='timer.cancel' &&
       (!config.target || config.target.entity_id===item.entity) && !config.confirmation)return 'timer.cancel';
    return 'none';
  }
  const percentSource=i=>i.unit==='percent'?i.entity:i.progress_entity;
  const hasBar=i=>!!percentSource(i)||!!seconds(i.duration);
  function percentage(s){
    if(!available(s))return null;
    const value=numeric(String(s.state).trim().replace(/%$/,''));
    return Number.isFinite(value)&&value>=0&&value<=100?value:null;
  }
  const inlineProgress=i=>i.type==='progress' && i.display==='inline';
  const barPosition=i=>i.progress_bar==='none'?'none':
    i.progress_bar==='bottom'||inlineProgress(i)?'bottom':'row';
  const uniformHeight=c=>c.compact?156:176;
  const minHeight=c=>c.min_height==='uniform'?uniformHeight(c):
    Number.isFinite(Number(c.min_height)) && Number(c.min_height)>0?Number(c.min_height):0;
  const bottomActions=c=>c.actions_align && c.actions_align!=='auto'?c.actions_align==='bottom':!!minHeight(c);
  const css = `
    :host{display:block;color:var(--primary-text-color);font-family:var(--paper-font-body1_-_font-family,inherit)}
    ha-card{padding:16px;border-radius:var(--ha-card-border-radius,16px);box-sizing:border-box;overflow:hidden}
    .compact{padding:12px}.header{display:flex;align-items:center;gap:12px;min-width:0}
    .room-icon{display:grid;place-items:center;width:42px;height:42px;border-radius:12px;background:var(--secondary-background-color);color:var(--secondary-text-color);flex:none}
    .room-icon.on{color:var(--warning-color,#eab308)}.heading{flex:1;min-width:0}
    .name{font-size:19px;font-weight:650}.sub,.label{color:var(--secondary-text-color);font-size:12px}
    .sensors{display:flex;flex-wrap:wrap;gap:8px 14px;margin-top:12px}.sensor{display:flex;align-items:center;gap:5px;font-size:13px;font-weight:600;min-height:26px}
    ha-icon,ha-state-icon{--mdc-icon-size:20px;flex-shrink:0}.room-icon ha-icon{--mdc-icon-size:27px}
    .actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
    button{font:inherit;color:inherit;cursor:pointer;border:none;background:none;min-height:44px;touch-action:manipulation;box-sizing:border-box}
    button:disabled{opacity:.45;cursor:default}button:focus-visible{outline:2px solid var(--primary-color);outline-offset:2px}
    .action.symbol{flex:1 0 44px;min-width:44px}.action{flex:1 0 112px;min-width:0;max-width:100%;overflow-wrap:anywhere;border:1px solid var(--divider-color);border-radius:11px;display:flex;justify-content:center;align-items:center;gap:7px;padding:8px;font-size:13px;font-weight:600}
    .action:hover,.link:hover{background:var(--secondary-background-color)}.link{border-radius:9px;min-width:44px}
    .rows{display:grid;gap:9px;margin-top:12px;border-top:1px solid var(--divider-color);padding-top:10px}
    .row{display:flex;align-items:center;gap:10px;min-width:0;min-height:38px}.row .details{flex:1;min-width:0}.row .main{font-weight:600;font-size:14px;overflow-wrap:anywhere}
    .row .value{font-size:13px;color:var(--secondary-text-color);text-align:right;overflow-wrap:anywhere}.time{font-variant-numeric:tabular-nums;font-weight:650}
    .toggle{width:44px;height:26px;min-height:26px;position:relative;background:var(--divider-color);border-radius:20px;flex:none}
    .toggle[aria-checked=true]{background:var(--primary-color)}.toggle:after{content:'';position:absolute;left:4px;top:4px;width:18px;height:18px;border-radius:50%;background:white;transition:transform .15s}
    .toggle[aria-checked=true]:after{transform:translateX(18px)}.track{height:5px;border-radius:5px;background:var(--divider-color);overflow:hidden;margin:5px 0 0 30px}
    .fill{height:100%;background:var(--primary-color);width:0}.error{font-size:12px;color:var(--error-color,#d32f2f);padding-top:8px}
    button.progress{display:block;width:100%;text-align:start;padding:2px 0;user-select:none;-webkit-touch-callout:none}
    button.progress:active{background:var(--secondary-background-color)}
    ha-card{position:relative;display:flex;flex-direction:column}
    .action-anchor{margin-top:auto}
    .edge-bars{position:absolute;bottom:0;left:0;right:0;display:flex;gap:3px;pointer-events:none}
    .edge-bars .track{flex:1;margin:0;height:4px}
    .edge-bars.stacked{flex-direction:column;gap:2px}
    .edge-bars.stacked .track{flex:none}
    .track .fill{background:var(--bar-color,var(--primary-color))}
    button.progress.sensor{display:flex;width:auto;padding:0;min-height:26px;white-space:nowrap}
    .compact .name{font-size:16px}.compact .sensors,.compact .actions,.compact .rows{margin-top:8px}.compact .rows{gap:4px}
  `;
  class OurRoom extends HTMLElement {
    constructor(){super();this.attachShadow({mode:'open'});this._signature='';this._error=''}
    setConfig(config){this._config=normalize(config);this._signature='';this.render()}
    set hass(hass){this._hass=hass;this.render()}
    connectedCallback(){this._interval=setInterval(()=>this.tick(),1000);this.render()}
    disconnectedCallback(){clearInterval(this._interval);this._stopPress?.()}
    getCardSize(){return 2+Math.ceil(list(this._config?.items).length/2)}
    getGridOptions(){return {columns:6,min_columns:4,rows:'auto'}}
    static getConfigElement(){return document.createElement('ourroom-editor')}
    static getStubConfig(){return {name:'Raum',icon:'mdi:home-outline',lights:[],items:[]}}
    render(){
      const c=this._config,h=this._hass;if(!c||!h)return;
      const ids=[...c.lights,...c.items.flatMap(i=>[i.entity,i.visibility_entity,i.progress_entity,...list(i.active_when).map(r=>r?.entity)])].filter(Boolean);
      const nativeIcons=!!customElements.get('ha-state-icon');
      const sig=JSON.stringify([nativeIcons,c,ids.map(id=>h.states[id]),this._error]);
      if(sig===this._signature){this.tick();return}
      this._signature=sig;
      const active=c.lights.some(id=>entity(h,id)?.state==='on');
      const count=c.lights.filter(id=>entity(h,id)?.state==='on').length;
      const unknown=c.lights.some(id=>!available(entity(h,id)));
      const shown=c.items.map((item,index)=>({item,index})).filter(({item})=>visible(h,item));
      const ico=(icon,color)=>'<ha-icon icon="'+esc(icon)+'"'+(iconColor(color)?' style="color:'+esc(iconColor(color))+'"':'')+'></ha-icon>';
      const autoIcons=[];
      const itemIcon=(item,fallback,color)=>{
        if(item.icon)return ico(item.icon,color);
        const state=entity(h,item.entity);
        if(!state)return ico(fallback,color);
        if(nativeIcons){
          const index=autoIcons.push(state)-1;
          const style=iconColor(color)?' style="color:'+esc(iconColor(color))+'"':'';
          return '<ha-state-icon data-auto-icon="'+index+'"'+style+'></ha-state-icon>';
        }
        const contact={
          window:['mdi:window-closed','mdi:window-open'],
          door:['mdi:door-closed','mdi:door-open'],
          garage_door:['mdi:garage','mdi:garage-open'],
          opening:['mdi:square','mdi:square-outline']
        }[state.attributes?.device_class];
        const symbol=Array.isArray(contact)?(state.state==='on'?contact[1]:state.state==='off'?contact[0]:'mdi:help-circle-outline'):null;
        return ico(state.attributes?.icon||symbol||fallback,color);
      };
      const progressWidget=(item,index,body,inline=false)=>{
        const interactive=item.entity && ['tap_action','hold_action'].some(k=>progressAction(item,k)!=='none');
        const tag=interactive?'button':'div';
        const attrs=interactive?' type="button" data-progress="'+index+'"':'';
        const label=inline?' title="'+esc(title(h,item))+'" aria-label="'+esc(title(h,item))+'"':'';
        return '<'+tag+' class="progress'+(inline?' sensor':'')+'"'+attrs+label+'>'+body+'</'+tag+'>';
      };
      const time=index=>'<span class="time" data-time="'+index+'">—</span>';
      const track=(index,color)=>'<div class="track"><div class="fill" data-fill="'+index+'"'+
        (color?' style="--bar-color:'+esc(color)+'"':'')+'></div></div>';
      const bottomItems=shown.filter(({item})=>item.type==='progress' && barPosition(item)==='bottom' && hasBar(item));
      const stacked=c.progress_bars==='stacked' && bottomItems.length>1;
      const edgeBars=bottomItems
        .map(({item,index})=>track(index,iconColor(stateColor(item,entity(h,item.entity))))).join('');
      const sensors=shown.filter(({item})=>item.type==='sensor'||inlineProgress(item)).map(({item,index})=>{
        const s=entity(h,item.entity);
        if(inlineProgress(item))return progressWidget(item,index,
          itemIcon(item,'mdi:timer-outline',stateColor(item,s))+time(index),true);
        const symbol=itemIcon(item,'mdi:gauge',stateColor(item,s));
        const text=sensorText(item,s);
        if(item.icon_only===true){
          const label=esc(title(h,item)+' – '+(available(s)?text:'Nicht verfügbar'));
          return '<span class="sensor" role="img" aria-label="'+label+'" title="'+label+'">'+symbol+'</span>';
        }
        return '<span class="sensor" title="'+esc(title(h,item))+'">'+symbol+esc(text)+'</span>';
      }).join('');
      const button=(name,icon,color,only,attrs,item)=>{
        const label=esc(name);
        return '<button class="action'+(only?' symbol':'')+'" aria-label="'+label+'" title="'+label+'" '+attrs+'>'+(item?itemIcon(item,icon,color):ico(icon,color))+(only?'':label)+'</button>';
      };
      const actions=shown.filter(x=>x.item.type==='action').map(({item,index})=>
        button(item.name||entity(h,item.entity)?.attributes?.friendly_name||item.entity||item.service||'Aktion',
          item.icon||'mdi:gesture-tap-button',actionColor(h,item),item.icon_only===true,
          'data-action="'+index+'"'+(!item.service?' disabled':''),item)).join('');
      const lightButton=c.lights.length && c.show_light_button!==false?button(active?'Licht aus':'Licht an',active?'mdi:lightbulb-off':'mdi:lightbulb-on','',c.light_icon_only===true,'data-light'+(unknown&&!active?' disabled':'')):'';
      const rows=shown.filter(x=>['toggle','status','progress'].includes(x.item.type)&&!inlineProgress(x.item)).map(({item,index})=>{
        const s=entity(h,item.entity); const ok=available(s);const value=ok?(item.state_labels?.[s.state]??s.state):'Nicht verfügbar';
        const icon=item.icon||s?.attributes?.icon||({toggle:'mdi:toggle-switch-outline',status:'mdi:information-outline',progress:'mdi:timer-outline'}[item.type]);
        let control=item.type==='toggle'?'<button class="toggle" role="switch" aria-label="'+esc(title(h,item))+'" aria-checked="'+(s?.state==='on')+'" data-toggle="'+index+'" '+(!ok?'disabled':'')+'></button>':item.type==='progress'?time(index):'<span class="value">'+esc(value)+'</span>';
        const body='<div class="row">'+itemIcon(item,icon,stateColor(item,s))+'<div class="details"><div class="main">'+esc(title(h,item))+'</div>'+(item.description?'<div class="sub">'+esc(item.description)+'</div>':'')+'</div>'+control+'</div>'+(item.type==='progress'&&barPosition(item)==='row'&&hasBar(item)?track(index,iconColor(stateColor(item,s))):'');
        if(item.type==='progress')return progressWidget(item,index,body);
        return '<div>'+body+'</div>';
      }).join('');
      this._stopPress?.();
      const actionsHTML=lightButton||actions?'<div class="actions">'+lightButton+actions+'</div>':'';
      const rowsHTML=rows?'<div class="rows">'+rows+'</div>':'';
      const height=minHeight(c);
      this.shadowRoot.innerHTML='<style>'+css+'</style><ha-card class="'+(c.compact?'compact':'')+'"'+
        (height?' style="min-height:'+height+'px"':'')+'>'+
        '<div class="header"><div class="room-icon '+(active?'on':'')+'">'+ico(c.icon||'mdi:home-outline',c.icon_color)+'</div><div class="heading"><div class="name">'+esc(c.name||'Raum')+'</div>'+(c.lights.length?'<div class="sub">'+esc(count?count+' Licht'+(count===1?'':'er')+' an':unknown?'Lichtstatus unbekannt':'Licht aus')+'</div>':'')+'</div>'+(c.navigation_path?'<button class="link" data-nav aria-label="Raum öffnen">'+ico('mdi:chevron-right')+'</button>':'')+'</div>'+
        (sensors?'<div class="sensors">'+sensors+'</div>':'')+
        (bottomActions(c)&&actionsHTML?rowsHTML+'<div class="action-anchor">'+actionsHTML+'</div>':actionsHTML+rowsHTML)+
        (this._error?'<div class="error" role="alert">'+esc(this._error)+'</div>':'')+
        (stacked&&bottomItems.length>2?'<div style="height:'+((bottomItems.length-2)*6)+'px"></div>':'')+
        (edgeBars?'<div class="edge-bars'+(stacked?' stacked':'')+'">'+edgeBars+'</div>':'')+'</ha-card>';
      for(const node of this.shadowRoot.querySelectorAll('ha-state-icon[data-auto-icon]')){
        node.hass=h;
        node.stateObj=autoIcons[Number(node.dataset.autoIcon)];
      }
      this.shadowRoot.querySelectorAll('button').forEach(b=>{
        if(b.dataset.progress!==undefined)this.bindProgress(b,c.items[Number(b.dataset.progress)]);
        else b.onclick=()=>this.run(b);
      });
      this.tick();
    }
    bindProgress(button,item){
      const hold=progressAction(item,'hold_action');
      let suppress=false;
      button.onclick=ev=>{
        ev.stopPropagation();
        if(suppress && ev.detail!==0)return;
        return this.runProgress(item,'tap_action');
      };
      if(hold==='none')return;
      button.oncontextmenu=ev=>ev.preventDefault();
      button.onpointerdown=ev=>{
        if(ev.button!==0||!ev.isPrimary)return;
        this._stopPress?.();
        suppress=false;
        const id=ev.pointerId;
        button.setPointerCapture(id);
        const stop=()=>{
          clearTimeout(timeout);
          button.onpointermove=button.onpointerup=button.onpointercancel=button.onlostpointercapture=null;
          this._stopPress=null;
        };
        const timeout=setTimeout(()=>{
          suppress=true;
          stop();
          this.runProgress(item,'hold_action');
        },600);
        this._stopPress=stop;
        button.onpointermove=e=>{
          if(e.pointerId===id && Math.hypot(e.clientX-ev.clientX,e.clientY-ev.clientY)>10){
            suppress=true;stop();
          }
        };
        button.onpointerup=button.onpointercancel=button.onlostpointercapture=e=>{
          if(e.pointerId===id){if(e.type!=='pointerup')suppress=true;stop()}
        };
      };
    }
    async runProgress(item,key){
      const action=progressAction(item,key);
      if(action==='more-info'){
        this.dispatchEvent(new CustomEvent('hass-more-info',{detail:{entityId:item.entity},bubbles:true,composed:true}));
      }else if(action==='timer.cancel' && ['active','paused'].includes(entity(this._hass,item.entity)?.state)){
        try{
          this._error='';
          await this._hass.callService('timer','cancel',{}, {entity_id:item.entity});
        }catch(e){this._error=e.message||String(e)}
        this._signature='';this.render();
      }
    }
    tick(){
      if(!this._config||!this._hass)return;
      for(const el of this.shadowRoot.querySelectorAll('[data-time]')){
        const i=this._config.items[Number(el.dataset.time)],h=this._hass;
        const source=percentSource(i);
        const pct=source?percentage(entity(h,source)):null;
        const direct=i.unit==='percent';
        const n=direct?null:remaining(entity(h,i.entity),i);
        el.textContent=direct?(pct===null?'—':pct+' %'):(n===null?'—':format(n));
        const fill=this.shadowRoot.querySelector('[data-fill="'+el.dataset.time+'"]');
        const duration=seconds(i.duration);
        const width=source?pct:duration&&n!==null?Math.min(100,Math.max(0,n/duration*100)):null;
        if(fill)fill.style.width=(width??0)+'%';
      }
    }
    async run(button){
      const h=this._hass,c=this._config;
      this._error='';
      try{
        if(button.hasAttribute('data-light')){
          const on=c.lights.some(id=>entity(h,id)?.state==='on');
          const groups={};for(const id of c.lights){const d=id.split('.')[0];if(['light','switch'].includes(d))(groups[d]||=[]).push(id)}
          await Promise.all(Object.entries(groups).map(([domain,ids])=>h.callService(domain,on?'turn_off':'turn_on',{}, {entity_id:ids})));
        }else if(button.hasAttribute('data-action')){
          const item=c.items[Number(button.dataset.action)]; const [domain,service]=String(item.service).split('.');
          if(!domain||!service)throw new Error('Ungültiger Dienst');
          await h.callService(domain,service,item.data||{},item.target||(item.entity?{entity_id:item.entity}:undefined));
        }else if(button.hasAttribute('data-toggle')){
          const item=c.items[Number(button.dataset.toggle)],domain=item.entity.split('.')[0];
          await h.callService(domain,entity(h,item.entity)?.state==='on'?'turn_off':'turn_on',{}, {entity_id:item.entity});
        }else if(button.hasAttribute('data-nav')){
          if(!/^\/(?!\/)/.test(c.navigation_path))throw new Error('Interner Dashboard-Pfad erforderlich');
          history.pushState(null,'',c.navigation_path);window.dispatchEvent(new Event('location-changed'));
        }
      }catch(e){this._error=e.message||String(e)}
      this._signature='';this.render();
    }
  }
  // The native picker is lazy-loaded by Home Assistant's own button editor.
  let iconPickerLoading;
  async function loadIconPicker(){
    if(customElements.get('ha-icon-picker'))return true;
    if(iconPickerLoading)return iconPickerLoading;
    if(typeof window.loadCardHelpers!=='function')return false;
    iconPickerLoading=(async()=>{
      try{
        const helpers=await window.loadCardHelpers();
        const card=await helpers.createCardElement({type:'button',name:'OurRoom',icon:'mdi:home-outline',tap_action:{action:'none'}});
        if(typeof card.constructor.getConfigElement==='function')await card.constructor.getConfigElement();
        return !!customElements.get('ha-icon-picker');
      }catch{return false;}
    })();
    const loaded=await iconPickerLoading;
    if(!loaded)iconPickerLoading=undefined;
    return loaded;
  }
  const commonIcons=['home-outline','countertop-outline','stairs','sofa','bed','desk','shower','garage','door','window-closed','lightbulb','lightbulb-off','lightbulb-on','ceiling-light','thermometer','water-percent','motion-sensor','motion-sensor-off','timer-outline','timer-off-outline','dishwasher','washing-machine','tumble-dryer','robot-vacuum','fan','radiator','air-conditioner','power-plug','television','speaker','battery','security','lock','check-circle','alert-circle','information-outline','gauge','weather-sunny','solar-power','flash','food','silverware-fork-knife','cooking','coffee','fridge','microwave','stove','water','wifi','server','clock-outline'];
  class OurRoomEditor extends HTMLElement {
    constructor(){super();this.attachShadow({mode:'open'});this._config={}}
    connectedCallback(){
      loadIconPicker().then(loaded=>{if(loaded&&this.isConnected)this.mountIconPickers()});
    }
    setConfig(config){
      const next=normalize(config);
      if(JSON.stringify(next)===JSON.stringify(this._config) && this.shadowRoot.firstChild)return;
      this._config=next;this.render();
    }
    set hass(hass){
      this._hass=hass;
      if(!this.shadowRoot.firstChild)this.render();
      else this.refreshPickers();
      for(const picker of this.shadowRoot.querySelectorAll('ha-icon-picker'))picker.hass=hass;
    }
    changeIcon(value,parent){
      const icon=typeof value==='string'?value.trim():'';
      const n=parent?Number(parent.dataset.index):null;
      const previous=n===null?this._config.icon:this._config.items[n]?.icon;
      if((previous||'')===icon)return;
      if(n===null)this._config={...this._config,icon};
      else{
        const items=[...this._config.items];if(!items[n])return;
        items[n]={...items[n],icon};this._config={...this._config,items};
      }
      // Avoid replacing the picker while its internal search is open.
      this.emit();
    }
    mountIconPickers(){
      if(!customElements.get('ha-icon-picker'))return;
      for(const holder of this.shadowRoot.querySelectorAll('[data-icon-picker]')){
        if(holder.querySelector('ha-icon-picker'))continue;
        const parent=holder.closest('[data-index]');
        const current=parent?this._config.items[Number(parent.dataset.index)]?.icon:this._config.icon;
        const picker=document.createElement('ha-icon-picker');
        picker.label=parent?'Icon (leer = automatisch)':'Icon';
        picker.value=current||'';
        picker.hass=this._hass;
        picker.addEventListener('value-changed',ev=>{
          ev.stopPropagation();
          this.changeIcon(ev.detail?.value,parent);
        });
        holder.replaceChildren(picker);
      }
    }
    entityStatus(id, lights=false){
      if(!id)return {kind:'empty',text:''};
      if(!this._hass?.states)return {kind:'pending',text:'Entitäten werden geladen…'};
      const s=entity(this._hass,id);
      if(!s)return {kind:'error',text:'Entität nicht gefunden'};
      if(lights&&!['light','switch'].includes(id.split('.')[0]))return {kind:'error',text:'Nur Licht- und Switch-Entitäten sind möglich'};
      if(!available(s))return {kind:'warning',text:'Entität vorhanden, aktuell nicht verfügbar'};
      return {kind:'ok',text:s.attributes?.friendly_name||id};
    }
    searchEntities(query='',lights=false){
      const terms=String(query).toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
      return Object.entries(this._hass?.states||{}).filter(([id,s])=>{
        if(lights&&(!['light','switch'].includes(id.split('.')[0])||list(this._config.lights).includes(id)))return false;
        const hay=(id+' '+(s.attributes?.friendly_name||'')).toLocaleLowerCase();
        return terms.every(t=>hay.includes(t));
      }).sort(([a,x],[b,y])=>{
        const q=String(query).toLocaleLowerCase().trim();
        if(a===q)return -1;if(b===q)return 1;
        return Number(available(y))-Number(available(x))||
          String(x.attributes?.friendly_name||a).localeCompare(String(y.attributes?.friendly_name||b));
      }).slice(0,30);
    }
    emit(){this.dispatchEvent(new CustomEvent('config-changed',{detail:{config:{...this._config}},bubbles:true,composed:true}))}
    roomLights(areaId,filter){
      const h=this._hass;
      if(!areaId)return [];
      return Object.keys(h?.states||{}).filter(id=>{
        if(!id.startsWith('light.'))return false;
        const entry=h.entities?.[id];
        const area=entry?.area_id||h.devices?.[entry?.device_id]?.area_id;
        const state=h.states[id].state;
        return area===areaId && ['on','off'].includes(state) && (filter==='all'||filter===state);
      }).sort().map(entity=>({entity,state:h.states[entity].state}));
    }
    bindRoomCapture(box,parent){
      const select=box.querySelector('[data-room]');
      const filter=box.querySelector('[data-light-filter]');
      const replace=box.querySelector('[data-replace]');
      const report=box.querySelector('[data-report]');
      const apply=box.querySelector('button');
      const read=()=>{
        const current=list(this._config.items[Number(parent.dataset.index)].active_when);
        const lights=this.roomLights(select.value,filter.value);
        const existing=new Set(current.map(r=>r.entity));
        const added=replace?.checked?lights:lights.filter(r=>!existing.has(r.entity));
        apply.disabled=!added.length;
        report.textContent=!select.value?'Bitte einen Bereich auswählen.':
          !lights.length?'Keine passenden verfügbaren Lichter.':
          !added.length?'Alle passenden Lichter sind bereits enthalten.':
          added.map(r=>r.entity+' ('+(r.state==='on'?'an':'aus')+')').join(', ');
        if(!added.length)return null;
        return replace?.checked?added:[...current,...added];
      };
      box.ontoggle=()=>{
        if(!box.open)return;
        const rooms=Object.values(this._hass?.areas||{}).sort((a,b)=>a.name.localeCompare(b.name));
        const selected=select.value;
        select.innerHTML='<option value="">Bereich auswählen</option>'+rooms.map(a=>
          '<option value="'+esc(a.area_id)+'">'+esc(a.name)+'</option>').join('');
        select.value=selected;
        read();
        if(!rooms.length)report.textContent='Keine Bereiche verfügbar. Bitte erneut öffnen.';
      };
      select.onchange=filter.onchange=read;
      if(replace)replace.onchange=read;
      apply.onclick=()=>{
        const rules=read();
        if(rules)this.update('active_when',rules,parent);
      };
    }
    writeCondition(parent,index,key,value,redraw=true){
      const n=Number(parent.dataset.index),items=[...this._config.items];
      const rules=[...list(items[n].active_when)];
      if(!rules[index])return;
      rules[index]={...rules[index],[key]:value};
      if(key==='state')delete rules[index].value;
      if(redraw)return this.update('active_when',rules,parent);
      items[n]={...items[n],active_when:rules};
      this._config={...this._config,items};this.emit();
    }
    update(key,value,parent){
      if(key==='height_mode'){
        key='min_height';
        value=value==='custom'?uniformHeight(this._config):value==='uniform'?'uniform':0;
      }else if(key==='min_height')value=Math.max(0,Number(value)||0);
      if(key.startsWith('check-'))return this.writeCondition(parent,Number(key.slice(6)),'entity',value);
      if(parent){
        const n=Number(parent.dataset.index),items=[...this._config.items];
        if(key==='tap_action'||key==='hold_action'){
          value=value==='timer.cancel'?{action:'perform-action',perform_action:value}:{action:value};
        }
        if(key==='visibility_op'||key==='visibility_state'){
          const rule=visibilityRule(items[n]);
          items[n]={...items[n],visibility_op:rule.op,visibility_state:rule.value};
        }
        if(key.startsWith('state_colors.')){
          const state=key.split('.')[1],colors={...items[n].state_colors};
          if(value)colors[state]=value;else delete colors[state];
          key='state_colors';value=colors;
        }
        items[n]={...items[n],[key]:value};this._config={...this._config,items};
      }else this._config={...this._config,[key]:value};
      this.emit();this.render();
      if(parent&&key.startsWith('active_')){
        const panel=this.shadowRoot.querySelector('[data-index="'+parent.dataset.index+'"] .conditions');
        if(panel)panel.open=true;
      }
      if(['state_colors','color_rules'].includes(key)&&parent){
        const panel=this.shadowRoot.querySelector('[data-index="'+parent.dataset.index+'"] details');
        if(panel)panel.open=true;
      }
    }
    async destinations(){
      const h=this._hass;
      const boards=new Map();
      for(const [key,p] of Object.entries(h?.panels||{})){
        if(p.component_name==='lovelace')boards.set(p.url_path||key,p.title||key);
      }
      try{
        const dashboards=await h.callWS({type:'lovelace/dashboards/list'});
        for(const d of list(dashboards))if(d.url_path&&(!d.require_admin||h.user?.is_admin))boards.set(d.url_path,d.title||d.url_path);
      }catch{/* Panel metadata remains available. */}
      if(!boards.has('lovelace'))boards.set('lovelace','Übersicht');
      const groups=await Promise.all([...boards].map(async([url,name])=>{
        const entries=[{name,path:'/'+url}];
        try{
          const config=await h.callWS({type:'lovelace/config',url_path:url==='lovelace'?null:url});
          list(config?.views).forEach((view,index)=>{
            if(view)entries.push({name:name+' › '+(view.title||view.path||('Ansicht '+(index+1))),path:'/'+url+'/'+(view.path||index)});
          });
        }catch{/* Individual dashboards may not expose views. */}
        return entries;
      }));
      return groups.flat();
    }
    serviceOptions(id,query){
      const preferred=id?.split('.')[0];
      const terms=query.trim().toLowerCase().split(/\s+/);
      const aliases={toggle:'Umschalten',turn_on:'Einschalten',turn_off:'Ausschalten',cancel:'Abbrechen',start:'Starten'};
      const rows=[];
      for(const [domain,services] of Object.entries(this._hass?.services||{})){
        for(const [key,info] of Object.entries(services||{})){
          const value=domain+'.'+key;
          const name=info?.name||aliases[key]||key;
          const text=[value,name,aliases[key]].join(' ').toLowerCase();
          if(terms.every(t=>text.includes(t)))rows.push({value,name,
            rank:value===query?0:domain===preferred?(key==='toggle'?1:2):3});
        }
      }
      return rows.sort((a,b)=>a.rank-b.rank||a.value.localeCompare(b.value)).slice(0,40);
    }
    bindServices(){
      for(const box of this.shadowRoot.querySelectorAll('[data-service-picker]')){
        const input=box.querySelector('input'),menu=box.querySelector('.results'),note=box.querySelector('.validation');
        const section=box.closest('[data-index]');
        const item=()=>this._config.items[Number(section.dataset.index)];
        const saved=()=>item().service||'';
        const close=()=>{box.classList.remove('open');input.setAttribute('aria-expanded','false')};
        const validate=()=>{
          const id=input.value.trim(),[domain,key]=id.split('.');
          const known=/^\w+\.\w+$/.test(id)&&!!this._hass?.services?.[domain]?.[key];
          note.textContent=!id?'Aktion auswählen':known?'':id===saved()?'Aktion derzeit nicht gefunden':'Bitte einen Treffer auswählen';
          note.dataset.status=known?'ok':'warning';
          return known;
        };
        const choose=value=>{
          input.value=value;close();
          if(!validate()&&value){input.value=saved();validate();return}
          if(value!==saved())this.update('service',value,section);
        };
        const show=()=>{
          const rows=this.serviceOptions(item().entity,input.value===saved()?'':input.value);
          box.classList.add('open');input.setAttribute('aria-expanded','true');
          menu.innerHTML=rows.map(r=>`<button type="button" class="result" data-id="${esc(r.value)}"><span class="result-name">${esc(r.name)}</span><span class="result-id">${esc(r.value)}</span></button>`).join('')||'<div class="empty">Keine passende Aktion</div>';
          for(const b of menu.querySelectorAll('button')){
            b.onmousedown=e=>e.preventDefault();
            b.onclick=()=>choose(b.dataset.id);
          }
        };
        input.onfocus=()=>{input.select();show()};
        input.oninput=()=>{validate();show()};
        box.onkeydown=e=>{
          if(e.key==='Escape'){input.value=saved();input.focus();close();validate();e.preventDefault()}
          if(e.key==='ArrowDown'||e.key==='ArrowUp'){
            e.preventDefault();
            if(!box.classList.contains('open'))show();
            const choices=[input,...menu.querySelectorAll('button')];
            choices[Math.max(0,Math.min(choices.length-1,choices.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)))].focus();
          }
          if(e.target===input&&e.key==='Enter'){
            e.preventDefault();
            if(!input.value||validate())choose(input.value.trim());
            else menu.querySelector('button')?.click();
          }
        };
        box.onfocusout=e=>{
          if(box.contains(e.relatedTarget))return;
          close();
          if(input.value!==saved())choose(input.value.trim());
        };
        validate();
      }
    }
    bindNavigation(){
      const box=this.shadowRoot.querySelector('.nav'),input=box.querySelector('input'),menu=box.querySelector('.results');
      const original=this._config.navigation_path||'';
      const choose=path=>{
        menu.hidden=true;
        if(path!==original)this.update('navigation_path',path);
      };
      const show=async()=>{
        menu.hidden=false;
        menu.textContent='Ansichten werden geladen …';
        const options=await (this._paths??=this.destinations());
        const query=input.value===original?'':input.value.trim().toLowerCase();
        const found=options.filter(d=>(d.name+' '+d.path).toLowerCase().includes(query));
        menu.innerHTML=found.map(d=>'<button type="button" class="result" data-path="'+esc(d.path)+'"><span class="result-name">'+esc(d.name)+'</span><span class="result-id">'+esc(d.path)+'</span></button>').join('')||'<span class="empty">Kein Treffer. Eigener Pfad mit / möglich.</span>';
        for(const b of menu.querySelectorAll('button')){
          b.onmousedown=e=>e.preventDefault();
          b.onclick=()=>choose(b.dataset.path);
        }
      };
      input.onfocus=show;
      input.oninput=show;
      input.onkeydown=e=>{
        if(e.key==='Escape'){input.value=original;menu.hidden=true}
        if(e.key==='ArrowDown'){e.preventDefault();menu.querySelector('button')?.focus()}
        if(e.key==='Enter'){e.preventDefault();if(!input.value||input.value.startsWith('/'))input.blur();else menu.querySelector('button')?.click()}
      };
      box.onfocusout=e=>{
        if(box.contains(e.relatedTarget))return;
        menu.hidden=true;
        const path=input.value.trim();
        if(!path||/^\/(?![\/\\])/.test(path))choose(path);
        else input.value=original;
      };
    }
    bindRules(){
      for(const section of this.shadowRoot.querySelectorAll('[data-index]')){
        const current=()=>this._config.items[Number(section.dataset.index)];
        const save=rules=>this.update('color_rules',rules,section);
        const add=section.querySelector('[data-add-rule]');
        if(!add)continue;
        add.onclick=()=>save([...list(current().color_rules),{op:Number.isFinite(numeric(entity(this._hass,current().entity)?.state))?'gt':'eq',value:'',color:'#dc2626'}]);
        for(const row of section.querySelectorAll('[data-rule]')){
          const k=Number(row.dataset.rule);
          row.querySelector('[data-del-rule]').onclick=()=>save(list(current().color_rules).filter((_,j)=>j!==k));
          for(const el of row.querySelectorAll('[data-part]')){
            const change=()=>{
              const items=[...this._config.items],n=Number(section.dataset.index);
              const rules=[...items[n].color_rules];
              rules[k]={...rules[k],[el.dataset.part]:el.value};
              if(el.dataset.part==='op')return save(rules);
              items[n]={...items[n],color_rules:rules};
              this._config={...this._config,items};this.emit();
            };
            if(el.tagName==='SELECT')el.onchange=change;
            else el.oninput=change;
          }
        }
      }
    }
    refreshPickers(){
      for(const picker of this.shadowRoot.querySelectorAll('[data-picker]')){
        const input=picker.querySelector('input');
        this.showValidation(picker,input.value);
        if(picker.classList.contains('open'))this.showResults(picker);
      }
      for(const chip of this.shadowRoot.querySelectorAll('[data-light-chip]')){
        const s=this.entityStatus(chip.dataset.lightChip,true);
        chip.dataset.status=s.kind;chip.title=s.text;
        const label=chip.querySelector('.chip-label');
        if(label)label.textContent=(entity(this._hass,chip.dataset.lightChip)?.attributes?.friendly_name||chip.dataset.lightChip)+(s.kind==='error'?' · nicht gefunden':s.kind==='warning'?' · nicht verfügbar':'');
      }
    }
    showValidation(picker,id){
      const input=picker.querySelector('input'), note=picker.querySelector('.validation');
      const s=this.entityStatus(id,picker.dataset.picker==='lights');
      note.dataset.status=s.kind;note.textContent=s.text;
      input.setAttribute('aria-invalid',String(s.kind==='error'));
    }
    showResults(picker){
      const input=picker.querySelector('input'), results=picker.querySelector('.results');
      const rows=this.searchEntities(input.value,picker.dataset.picker==='lights');
      // When the chosen ID is already in the field, offer a full list on focus.
      const current=this.entityStatus(input.value,picker.dataset.picker==='lights');
      const options=picker.dataset.initial==='true' && ['ok','warning'].includes(current.kind)?this.searchEntities('',picker.dataset.picker==='lights'):rows;
      const resultSignature=JSON.stringify(options.map(([id,s])=>[id,s.attributes?.friendly_name,available(s)]));
      if(results.dataset.signature===resultSignature)return;
      results.dataset.signature=resultSignature;
      results.innerHTML=options.length?options.map(([id,s])=>'<button type="button" class="result" data-id="'+esc(id)+'"><span class="result-name">'+esc(s.attributes?.friendly_name||id)+'</span><span class="result-id">'+esc(id)+(available(s)?'':' · nicht verfügbar')+'</span></button>').join(''):'<div class="empty">Keine passenden Entitäten</div>';
      results.querySelectorAll('button').forEach(button=>{
        button.onpointerdown=e=>e.preventDefault();
        button.onclick=()=>this.selectEntity(picker,button.dataset.id);
      });
    }
    selectEntity(picker,id){
      const key=picker.dataset.picker, input=picker.querySelector('input'),s=this.entityStatus(id,key==='lights');
      if(!['ok','warning'].includes(s.kind) && !(id===''&&key!=='lights')){
        this.showValidation(picker,id);return false;
      }
      picker.classList.remove('open');
      if(key==='lights'){
        if(!list(this._config.lights).includes(id))this.update('lights',[...list(this._config.lights),id]);
        else{input.value='';this.showValidation(picker,'')}
      }else this.update(key,id,picker.closest('[data-index]'));
      return true;
    }
    render(){
      const c=this._config;
      const field=(key,label,value)=>'<label>'+esc(label)+'<input data-key="'+key+'" value="'+esc(value??'')+'"></label>';
      const colorField=(value,key='icon_color',label='Iconfarbe',fallback='#eab308')=>
        '<div class="color-field"><label>'+label+'<input type="color" data-key="'+key+'" value="'+esc(/^#[0-9a-f]{6}$/i.test(value||'')?value:fallback)+'"></label><span class="muted">'+(iconColor(value)?esc(value):'Standardfarbe')+'</span><button type="button" data-reset-color="'+key+'" '+(!iconColor(value)?'disabled':'')+'>Zurücksetzen</button></div>';
      const check=(key,value,label)=>'<label><span><input type="checkbox" data-key="'+key+'" '+(value===true?'checked':'')+'> '+label+'</span></label>';
      const options=i=>{
        const actionOptions=['sensor','action'].includes(i.type)?check('icon_only',i.icon_only,'Nur Symbol anzeigen'):'';
        if(i.type==='action'&&list(i.active_when).length)return actionOptions;
        if(i.type==='action'&&!i.entity)return actionOptions;
        const binary=/^(binary_sensor|input_boolean|light|switch|fan)\./.test(i.entity||'');
        const state=entity(this._hass,i.entity);
        const contact=['window','door','opening','garage_door'].includes(state?.attributes?.device_class);
        const preset=binary?colorField(i.state_colors?.on,'state_colors.on',contact?'Offen (on)':'Ein (on)','#dc2626')+
          colorField(i.state_colors?.off,'state_colors.off',contact?'Geschlossen (off)':'Aus (off)','#16a34a')+
          '<button type="button" data-contact-colors>Rot für on, Grün für off einsetzen</button>':'';
        const rules=list(i.color_rules).map((r,k)=>`
          <div class="rule" data-rule="${k}">
            <select aria-label="Vergleich" data-part="op">${Object.entries(operators).map(([v,t])=>'<option value="'+v+'" '+(r.op===v?'selected':'')+'>'+t+'</option>').join('')}</select>
            ${r.op==='missing'?'':'<input aria-label="Wert" data-part="value" placeholder="Wert" value="'+esc(r.value)+'">'}
            ${r.op==='between'?'<input aria-label="Bis" data-part="max" placeholder="Bis" value="'+esc(r.max)+'">':''}
            <input aria-label="Regelfarbe" type="color" data-part="color" value="${esc(r.color)}">
            <button type="button" data-del-rule aria-label="Regel löschen">×</button>
          </div>`).join('');
        return actionOptions+'<details><summary>Farbregeln</summary>'+preset+
          '<p class="muted">Erste passende Regel gilt. Aktuell '+esc(state?.state??'—')+' '+esc(state?.attributes?.unit_of_measurement)+'</p>'+
          rules+'<button type="button" data-add-rule>+ Farbregel hinzufügen</button></details>';
      };
      const serviceField=value=>`
        <div class="picker" data-service-picker>
          <label>Aktion
            <input type="search" autocomplete="off" placeholder="Aktion suchen, z. B. umschalten" value="${esc(value)}">
          </label>
          <div class="results"></div>
          <span class="validation" aria-live="polite"></span>
        </div>`;
      const iconField=value=>'<div data-icon-picker><label>Icon (MDI)<div class="icon-fallback"><ha-icon icon="'+esc(value||'mdi:help-circle-outline')+'"></ha-icon><input data-icon-manual list="ourroom-icons" value="'+esc(value||'')+'" placeholder="mdi:…"></div></label><div class="muted">MDI-Name eingeben oder Vorschlag auswählen</div></div>';
      let pickerIndex=0;
      const picker=(key,label,value='')=>{
        const id='picker-'+pickerIndex++;
        return '<div class="picker" data-picker="'+key+'"><label for="'+id+'">'+esc(label)+'</label><input id="'+id+'" class="entity-search" type="search" autocomplete="off" placeholder="Name oder Entitäts-ID suchen…" value="'+esc(value??'')+'" aria-describedby="'+id+'-status" aria-expanded="false"><div id="'+id+'-status" class="validation" aria-live="polite"></div><div class="results"></div></div>';
      };
      const select=(key,label,value,choices)=>'<label>'+label+'<select data-key="'+key+'">'+
        Object.entries(choices).map(([v,t])=>'<option value="'+v+'" '+(value===v?'selected':'')+'>'+t+'</option>').join('')+'</select></label>';
      const mode=c.min_height==='uniform'?'uniform':minHeight(c)?'custom':'auto';
      const layout=select('height_mode','Kartenhöhe',mode,{auto:'Dynamisch',uniform:'Einheitlich ('+uniformHeight(c)+' px)',custom:'Benutzerdefiniert'})+
        (mode==='custom'?'<label>Mindesthöhe in Pixeln<input type="number" min="0" data-key="min_height" value="'+minHeight(c)+'"></label>':'')+
        select('actions_align','Aktionsbuttons',c.actions_align||'auto',{auto:'Automatisch',bottom:'Am unteren Rand',normal:'Unter den Sensoren'})+
        select('progress_bars','Mehrere Balken am Kartenrand',c.progress_bars||'split',{split:'Nebeneinander',stacked:'Untereinander'});
      const progressLayout=i=>select('display','Fortschrittsanzeige',inlineProgress(i)?'inline':'row',{row:'Eigene Zeile',inline:'In der Sensorzeile'})+
        select('progress_bar','Fortschrittsbalken',i.progress_bar||'auto',{auto:'Automatisch',bottom:'Am unteren Kartenrand',none:'Ausblenden'})+
        select('unit','Anzeigewert',i.unit||'seconds',{seconds:'Restzeit in Sekunden',minutes:'Restzeit in Minuten',hours:'Restzeit in Stunden',percent:'Fortschritt in Prozent'})+
        (i.unit==='percent'?'<span class="muted">Die Entität liefert den Fortschritt von 0 bis 100.</span>':
          field('remaining_attribute','Restzeit-Attribut (optional)',i.remaining_attribute)+
          picker('progress_entity','Separater Prozentsensor für den Balken (optional)',i.progress_entity)+
          (i.progress_entity?'':field('duration','Gesamtdauer in Sekunden (optional)',i.duration)));
      const gestures=i=>['tap_action','hold_action'].map(key=>{
        const choices={none:'Keine Aktion','more-info':'Mehr Informationen'};
        if(key==='hold_action' && i.entity?.startsWith('timer.'))choices['timer.cancel']='Timer abbrechen';
        return '<label>'+(key==='tap_action'?'Tippen':'Gedrückt halten')+'<select data-key="'+key+'">'+
          Object.entries(choices).map(([v,t])=>'<option value="'+v+'" '+(progressAction(i,key)===v?'selected':'')+'>'+t+'</option>').join('')+'</select></label>';
      }).join('');
      const visibility=i=>{
        const source=picker('visibility_entity','Nur anzeigen, wenn … (optionale Entität)',i.visibility_entity);
        if(!i.visibility_entity)return source;
        const rule=visibilityRule(i);
        return source+'<label>Vergleich<select data-key="visibility_op">'+
          Object.entries(operators).map(([v,t])=>'<option value="'+v+'" '+(rule.op===v?'selected':'')+'>'+t+'</option>').join('')+
          '</select></label>'+
          (rule.op==='missing'?'':field('visibility_state',rule.op==='between'?'Von einschließlich':'Wert',rule.value))+
          (rule.op==='between'?field('visibility_max','Bis einschließlich',rule.max):'');
      };
      const conditions=i=>{
        const rules=list(i.active_when);
        const rows=rules.map((r,k)=>{
          const attrs=Object.keys(entity(this._hass,r.entity)?.attributes||{});
          const op=r.op||'eq';
          return `<section data-check="${k}">
            ${picker('check-'+k,'Entität für die Anzeige',r.entity)}
            <label>Attribut<select data-condition="attribute">
              <option value="">Zustand der Entität</option>
              ${[...new Set([...attrs,r.attribute].filter(Boolean))].map(a=>'<option '+(a===r.attribute?'selected':'')+' value="'+esc(a)+'">'+esc(a)+'</option>').join('')}
            </select></label>
            <label>Vergleich<select data-condition="op">
              ${Object.entries(operators).map(([v,t])=>'<option value="'+v+'" '+(op===v?'selected':'')+'>'+t+'</option>').join('')}
            </select></label>
            ${op==='missing'?'':'<label>Wert<input data-condition="state" value="'+esc(r.state??r.value)+'"></label>'}
            ${op==='between'?'<label>Bis einschließlich<input data-condition="max" value="'+esc(r.max)+'"></label>':''}
            <button type="button" data-remove-check>Bedingung entfernen</button>
          </section>`;
        }).join('');
        return `<details class="conditions"><summary>Eigene Statuslogik (${rules.length})</summary>
          <p class="muted">Nur die Iconfarbe hängt von diesen Bedingungen ab. Das Schaltziel bleibt gleich.</p>
          <details data-capture><summary>Aktuellen Raumzustand übernehmen</summary>
            <label>Bereich<select data-room></select></label>
            <label>Lichter<select data-light-filter>
              <option value="on">Nur eingeschaltete Lichter</option>
              <option value="off">Nur ausgeschaltete Lichter</option>
              <option value="all">Alle Lichter</option>
            </select></label>
            <p class="muted">Nur verfügbare Lichter. Der Zustand wird beim Übernehmen einmalig erfasst.</p>
            ${rules.length?'<p>Vorhandene Bedingungen bleiben erhalten. Nur neue Lichter werden ergänzt.</p><label><input type="checkbox" data-replace> Alle bisherigen Bedingungen ersetzen</label>':''}
            <p data-report aria-live="polite" style="overflow-wrap:anywhere"></p>
            <button type="button" disabled>Als Bedingungen übernehmen</button>
          </details>
          ${rules.length?`<label>Aktiv, wenn<select data-key="active_mode">
            <option value="and">Alle Bedingungen erfüllt sind (UND)</option>
            <option value="or" ${i.active_mode==='or'?'selected':''}>Mindestens eine erfüllt ist (ODER)</option>
          </select></label>
          ${colorField(i.active_color||'#ff9800','active_color','Aktiv','#ff9800')}
          ${colorField(i.inactive_color||i.icon_color||'#808080','inactive_color','Inaktiv','#808080')}`:''}
          ${rows}<button type="button" data-add-check>+ Bedingung hinzufügen</button></details>`;
      };
      this.shadowRoot.innerHTML='<style>:host{display:block}label{display:grid;gap:4px;font-size:13px}input,select,textarea,button{box-sizing:border-box;font:inherit;color:var(--primary-text-color);background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:8px;padding:10px;width:100%}input[type=checkbox]{width:auto}button{cursor:pointer}section{display:grid;gap:10px;border:1px solid var(--divider-color);border-radius:10px;padding:12px;margin:9px 0}.line{display:flex;gap:6px;align-items:center}.line button{width:auto}.muted{color:var(--secondary-text-color);font-size:12px}.picker{display:grid;gap:4px}.validation{font-size:11px;min-height:14px;color:var(--secondary-text-color)}.validation[data-status=error],.chip[data-status=error]{color:var(--error-color,#db4437)}.validation[data-status=warning],.chip[data-status=warning]{color:var(--warning-color,#e4a11b)}.validation[data-status=ok]{color:var(--success-color,#169b62)}input[aria-invalid=true]{border-color:var(--error-color,#db4437)}.results{display:none;max-height:230px;overflow:auto;border:1px solid var(--divider-color);border-radius:8px}.picker.open .results{display:grid}.result{border:0;border-bottom:1px solid var(--divider-color);border-radius:0;text-align:left;display:grid;gap:3px;min-height:48px}.result:hover,.result:focus-visible{background:var(--secondary-background-color)}.result-name{font-weight:550;font-size:13px}.result-id,.empty{color:var(--secondary-text-color);font-size:11px;overflow-wrap:anywhere}.empty{padding:10px}.chips{display:flex;flex-wrap:wrap;gap:6px}.chip{display:flex;align-items:center;gap:5px;border:1px solid var(--divider-color);padding:3px 4px 3px 8px;border-radius:20px;font-size:12px;max-width:100%;overflow-wrap:anywhere}.chip button{border:0;width:30px;padding:5px;border-radius:50%}ha-icon-picker{display:block;width:100%}.icon-fallback{display:flex;align-items:center;gap:8px}.icon-fallback ha-icon{flex:none}.nav .results:not([hidden]){display:grid}.rule{display:flex;gap:5px;margin:8px 0;align-items:center;flex-wrap:wrap}.rule select{flex:2 1 124px}.rule input{flex:1 1 56px;min-width:0}.rule input[type=color]{height:40px;padding:3px;flex:0 0 42px}.rule button{width:38px}summary{cursor:pointer}.color-field{display:flex;align-items:end;gap:8px;flex-wrap:wrap}.color-field input[type=color]{height:40px;width:62px;padding:4px;cursor:pointer}.color-field button{width:auto}.color-field button:disabled{opacity:.5}.color-field .muted{align-self:center}</style><datalist id="ourroom-icons">'+commonIcons.map(i=>'<option value="mdi:'+i+'"></option>').join('')+'</datalist><section>'+field('name','Raumname',c.name)+iconField(c.icon)+colorField(c.icon_color)+('<div class="nav"><label>Dashboard-Pfad (optional)<input type="search" autocomplete="off" placeholder="Dashboard, Ansicht oder Pfad" value="'+esc(c.navigation_path)+'"></label><div class="results" hidden></div></div>')+'<div class="chips">'+list(c.lights).map(id=>'<span class="chip" data-light-chip="'+esc(id)+'"><span class="chip-label">'+esc(id)+'</span><button type="button" data-remove-light="'+esc(id)+'" aria-label="'+esc(id)+' entfernen">×</button></span>').join('')+'</div>'+picker('lights','Licht / Switch hinzufügen')+check('show_light_button',c.show_light_button!==false,'Lichtbutton anzeigen')+(c.show_light_button!==false?check('light_icon_only',c.light_icon_only,'Lichtbutton nur als Symbol'):'')+'<label><span><input type="checkbox" data-key="compact" '+(c.compact?'checked':'')+'> Kompakt</span></label>'+layout+'</section><strong>Elemente</strong>'+list(c.items).map((i,n)=>'<section data-index="'+n+'"><div class="line"><strong>'+esc(i.name||i.type)+'</strong><button data-move="-1">↑</button><button data-move="1">↓</button><button data-delete>Entfernen</button></div><label>Typ<select data-key="type">'+['sensor','action','toggle','status','progress'].map(t=>'<option '+(i.type===t?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'+field('name','Name',i.name)+picker('entity','Entität',i.entity)+iconField(i.icon)+(i.entity?'<button type="button" data-auto-reset>Entitätsicon verwenden</button>':'')+colorField(i.icon_color)+options(i)+(i.type==='action'?serviceField(i.service)+conditions(i):'')+(i.type==='progress'?progressLayout(i)+gestures(i):'')+(i.type==='sensor'?field('unit','Einheit (optional)',i.unit):'')+visibility(i)+'</section>').join('')+'<button data-add>+ Element hinzufügen</button><p class="muted">Erweiterte Aktionsdaten und Zustandsbezeichnungen sind im YAML-Editor konfigurierbar.</p>';
      for(const area of this.shadowRoot.querySelectorAll('.conditions')){
        const parent=area.closest('[data-index]');
        this.bindRoomCapture(area.querySelector('[data-capture]'),parent);
        const rules=()=>list(this._config.items[Number(parent.dataset.index)].active_when);
        area.querySelector('[data-add-check]').onclick=()=>this.update('active_when',[...rules(),{entity:'',op:'eq',state:'on'}],parent);
        for(const row of area.querySelectorAll('[data-check]')){
          const k=Number(row.dataset.check);
          row.querySelector('[data-remove-check]').onclick=()=>this.update('active_when',rules().filter((_,j)=>j!==k),parent);
          for(const input of row.querySelectorAll('[data-condition]')){
            const redraw=input.tagName==='SELECT';
            input[redraw?'onchange':'oninput']=()=>this.writeCondition(parent,k,input.dataset.condition,input.value,redraw);
          }
        }
      }
      this.shadowRoot.querySelectorAll('[data-auto-reset]').forEach(b=>b.onclick=()=>{
        this.update('icon','',b.closest('[data-index]'));
      });
      this.bindRules();this.bindNavigation();this.bindServices();
      this.refreshPickers();
      for(const input of this.shadowRoot.querySelectorAll('[data-icon-manual]')){
        input.onchange=()=>{
          this.changeIcon(input.value,input.closest('[data-index]'));
          input.closest('[data-icon-picker]').querySelector('ha-icon')?.setAttribute('icon',input.value||'mdi:help-circle-outline');
        };
      }
      this.mountIconPickers();
      for(const widget of this.shadowRoot.querySelectorAll('[data-picker]')){
        const input=widget.querySelector('input');
        input.onfocus=()=>{widget.dataset.initial='true';widget.classList.add('open');input.setAttribute('aria-expanded','true');this.showResults(widget)};
        input.oninput=()=>{widget.dataset.initial='false';widget.classList.add('open');input.setAttribute('aria-expanded','true');this.showValidation(widget,input.value);this.showResults(widget)};
        input.onkeydown=e=>{
          if(e.key==='Escape'){widget.classList.remove('open');input.setAttribute('aria-expanded','false');e.preventDefault()}
          if(e.key==='ArrowDown'){widget.querySelector('.result')?.focus();e.preventDefault()}
          if(e.key==='Enter'){e.preventDefault();this.selectEntity(widget,input.value.trim())}
        };
        widget.onfocusout=e=>{
          if(e.relatedTarget&&widget.contains(e.relatedTarget))return;
          widget.classList.remove('open');input.setAttribute('aria-expanded','false');
          // Commit exact existing IDs, or an intentional clear. Invalid drafts
          // remain visibly marked but never replace the last saved value.
          const k=widget.dataset.picker, parent=widget.closest('[data-index]');
          const current=parent?this._config.items[Number(parent.dataset.index)]:null;
          const old=(k.startsWith('check-')?current?.active_when?.[Number(k.slice(6))]?.entity:current?.[k])||'';
          if(k!=='lights'&&input.value.trim()!==old)this.selectEntity(widget,input.value.trim());
          else this.showValidation(widget,input.value);
        };
      }
      this.shadowRoot.querySelectorAll('[data-contact-colors]').forEach(b=>b.onclick=()=>{
        const parent=b.closest('[data-index]'),item=this._config.items[Number(parent.dataset.index)];
        this.update('state_colors',{...item.state_colors,on:'#dc2626',off:'#16a34a'},parent);
      });
      this.shadowRoot.querySelectorAll('[data-reset-color]').forEach(b=>b.onclick=()=>this.update(b.dataset.resetColor,'',b.closest('[data-index]')));
      this.shadowRoot.querySelectorAll('[data-remove-light]').forEach(b=>b.onclick=()=>this.update('lights',list(c.lights).filter(id=>id!==b.dataset.removeLight)));
      this.shadowRoot.querySelectorAll('[data-key]').forEach(el=>el.onchange=()=>this.update(el.dataset.key,el.type==='checkbox'?el.checked:el.value,el.closest('[data-index]')));
      this.shadowRoot.querySelector('[data-add]').onclick=()=>this.update('items',[...list(this._config.items),{type:'sensor',name:''}]);
      this.shadowRoot.querySelectorAll('[data-delete],[data-move]').forEach(b=>b.onclick=()=>{const n=Number(b.closest('[data-index]').dataset.index),items=[...this._config.items];if(b.hasAttribute('data-delete'))items.splice(n,1);else{const to=n+Number(b.dataset.move);if(to<0||to>=items.length)return;[items[n],items[to]]=[items[to],items[n]]}this.update('items',items)});
    }
  }
  if(!customElements.get('ourroom-card'))customElements.define('ourroom-card',OurRoom);
  if(!customElements.get('ourroom-editor'))customElements.define('ourroom-editor',OurRoomEditor);
  window.customCards=window.customCards||[];
  if(!window.customCards.some(c=>c.type==='ourroom-card'))window.customCards.push({type:'ourroom-card',name:'OurRoom',description:'Modulare Raumübersicht mit Sensoren, Aktionen und Timern',preview:true});
  console.info('OurRoom '+VERSION);
})();
