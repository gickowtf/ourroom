/* OurRoom 0.1.0 — dependency-free Lovelace room card */
(() => {
  const VERSION = '0.1.0';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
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
  function visible(hass,item) {
    if (!item.visibility_entity) return true;
    const s=entity(hass,item.visibility_entity);
    return !!s && String(s.state)===String(item.visibility_state??'on');
  }
  function normalize(config) {
    if(!config || typeof config!=='object') throw new Error('OurRoom: configuration required');
    for (const key of ['lights','items']) if (config[key]!==undefined && !Array.isArray(config[key])) throw new Error('OurRoom: '+key+' must be an array');
    for (const item of list(config.items)) if (!item || !['sensor','action','toggle','status','progress'].includes(item.type)) throw new Error('OurRoom: unsupported item type');
    return {...config,lights:list(config.lights).filter(id=>typeof id==='string'),items:list(config.items)};
  }
  const css = `
    :host{display:block;color:var(--primary-text-color);font-family:var(--paper-font-body1_-_font-family,inherit)}
    ha-card{padding:16px;border-radius:var(--ha-card-border-radius,16px);box-sizing:border-box;overflow:hidden}
    .compact{padding:12px}.header{display:flex;align-items:center;gap:12px;min-width:0}
    .room-icon{display:grid;place-items:center;width:42px;height:42px;border-radius:12px;background:var(--secondary-background-color);color:var(--secondary-text-color);flex:none}
    .room-icon.on{color:var(--warning-color,#eab308)}.heading{flex:1;min-width:0}
    .name{font-size:19px;font-weight:650}.sub,.label{color:var(--secondary-text-color);font-size:12px}
    .sensors{display:flex;flex-wrap:wrap;gap:8px 14px;margin-top:12px}.sensor{display:flex;align-items:center;gap:5px;font-size:13px;font-weight:600;min-height:26px}
    ha-icon{--mdc-icon-size:20px;flex-shrink:0}.room-icon ha-icon{--mdc-icon-size:27px}
    .actions{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,112px),1fr));gap:8px;margin-top:12px}
    button{font:inherit;color:inherit;cursor:pointer;border:none;background:none;min-height:44px;touch-action:manipulation;box-sizing:border-box}
    button:disabled{opacity:.45;cursor:default}button:focus-visible{outline:2px solid var(--primary-color);outline-offset:2px}
    .action{border:1px solid var(--divider-color);border-radius:11px;display:flex;justify-content:center;align-items:center;gap:7px;padding:8px;font-size:13px;font-weight:600}
    .action:hover,.link:hover{background:var(--secondary-background-color)}.link{border-radius:9px;min-width:44px}
    .rows{display:grid;gap:9px;margin-top:12px;border-top:1px solid var(--divider-color);padding-top:10px}
    .row{display:flex;align-items:center;gap:10px;min-width:0;min-height:38px}.row .details{flex:1;min-width:0}.row .main{font-weight:600;font-size:14px;overflow-wrap:anywhere}
    .row .value{font-size:13px;color:var(--secondary-text-color);text-align:right;overflow-wrap:anywhere}.time{font-variant-numeric:tabular-nums;font-weight:650}
    .toggle{width:44px;height:26px;min-height:26px;position:relative;background:var(--divider-color);border-radius:20px;flex:none}
    .toggle[aria-checked=true]{background:var(--primary-color)}.toggle:after{content:'';position:absolute;left:4px;top:4px;width:18px;height:18px;border-radius:50%;background:white;transition:transform .15s}
    .toggle[aria-checked=true]:after{transform:translateX(18px)}.track{height:5px;border-radius:5px;background:var(--divider-color);overflow:hidden;margin:5px 0 0 30px}
    .fill{height:100%;background:var(--primary-color);width:0}.error{font-size:12px;color:var(--error-color,#d32f2f);padding-top:8px}
    .compact .name{font-size:16px}.compact .sensors,.compact .actions,.compact .rows{margin-top:8px}.compact .rows{gap:4px}
  `;
  class OurRoom extends HTMLElement {
    constructor(){super();this.attachShadow({mode:'open'});this._signature='';this._error=''}
    setConfig(config){this._config=normalize(config);this._signature='';this.render()}
    set hass(hass){this._hass=hass;this.render()}
    connectedCallback(){this._interval=setInterval(()=>this.tick(),1000);this.render()}
    disconnectedCallback(){clearInterval(this._interval)}
    getCardSize(){return 2+Math.ceil(list(this._config?.items).length/2)}
    getGridOptions(){return {columns:6,min_columns:4,rows:'auto'}}
    static getConfigElement(){return document.createElement('ourroom-editor')}
    static getStubConfig(){return {name:'Raum',icon:'mdi:home-outline',lights:[],items:[]}}
    render(){
      const c=this._config,h=this._hass;if(!c||!h)return;
      const ids=[...c.lights,...c.items.flatMap(i=>[i.entity,i.visibility_entity])].filter(Boolean);
      const sig=JSON.stringify([c,ids.map(id=>h.states[id]),this._error]);
      if(sig===this._signature){this.tick();return}
      this._signature=sig;
      const active=c.lights.some(id=>entity(h,id)?.state==='on');
      const count=c.lights.filter(id=>entity(h,id)?.state==='on').length;
      const unknown=c.lights.some(id=>!available(entity(h,id)));
      const shown=c.items.map((item,index)=>({item,index})).filter(({item})=>visible(h,item));
      const ico=(icon)=>'<ha-icon icon="'+esc(icon)+'"></ha-icon>';
      const sensors=shown.filter(x=>x.item.type==='sensor').map(({item})=>{
        const s=entity(h,item.entity);
        return '<span class="sensor" title="'+esc(title(h,item))+'">'+ico(item.icon||s?.attributes?.icon||'mdi:gauge')+esc(available(s)?s.state+' '+(item.unit||s.attributes?.unit_of_measurement||''):'—')+'</span>';
      }).join('');
      const actions=shown.filter(x=>x.item.type==='action').map(({item,index})=>'<button class="action" data-action="'+index+'" '+(!item.service?'disabled':'')+'>'+ico(item.icon||'mdi:gesture-tap-button')+esc(title(h,item))+'</button>').join('');
      const lightButton=c.lights.length?'<button class="action" data-light '+(unknown&&!active?'disabled':'')+'>'+ico(active?'mdi:lightbulb-off':'mdi:lightbulb-on')+(active?'Licht aus':'Licht an')+'</button>':'';
      const rows=shown.filter(x=>['toggle','status','progress'].includes(x.item.type)).map(({item,index})=>{
        const s=entity(h,item.entity); const ok=available(s);const value=ok?(item.state_labels?.[s.state]??s.state):'Nicht verfügbar';
        const icon=item.icon||s?.attributes?.icon||({toggle:'mdi:toggle-switch-outline',status:'mdi:information-outline',progress:'mdi:timer-outline'}[item.type]);
        let control=item.type==='toggle'?'<button class="toggle" role="switch" aria-label="'+esc(title(h,item))+'" aria-checked="'+(s?.state==='on')+'" data-toggle="'+index+'" '+(!ok?'disabled':'')+'></button>':item.type==='progress'?'<span class="time" data-time="'+index+'">—</span>':'<span class="value">'+esc(value)+'</span>';
        return '<div><div class="row">'+ico(icon)+'<div class="details"><div class="main">'+esc(title(h,item))+'</div>'+(item.description?'<div class="sub">'+esc(item.description)+'</div>':'')+'</div>'+control+'</div>'+(item.type==='progress'&&item.duration?'<div class="track"><div class="fill" data-fill="'+index+'"></div></div>':'')+'</div>';
      }).join('');
      this.shadowRoot.innerHTML='<style>'+css+'</style><ha-card class="'+(c.compact?'compact':'')+'"><div class="header"><div class="room-icon '+(active?'on':'')+'">'+ico(c.icon||'mdi:home-outline')+'</div><div class="heading"><div class="name">'+esc(c.name||'Raum')+'</div>'+(c.lights.length?'<div class="sub">'+esc(count?count+' Licht'+(count===1?'':'er')+' an':unknown?'Lichtstatus unbekannt':'Licht aus')+'</div>':'')+'</div>'+(c.navigation_path?'<button class="link" data-nav aria-label="Raum öffnen">'+ico('mdi:chevron-right')+'</button>':'')+'</div>'+(sensors?'<div class="sensors">'+sensors+'</div>':'')+(lightButton||actions?'<div class="actions">'+lightButton+actions+'</div>':'')+(rows?'<div class="rows">'+rows+'</div>':'')+(this._error?'<div class="error" role="alert">'+esc(this._error)+'</div>':'')+'</ha-card>';
      this.shadowRoot.querySelectorAll('button').forEach(b=>b.onclick=()=>this.run(b));
      this.tick();
    }
    tick(){
      if(!this._config||!this._hass)return;
      for(const el of this.shadowRoot.querySelectorAll('[data-time]')){
        const i=this._config.items[Number(el.dataset.time)],s=entity(this._hass,i.entity), n=remaining(s,i);
        el.textContent=n===null?'—':format(n);
        const fill=this.shadowRoot.querySelector('[data-fill="'+el.dataset.time+'"]');
        const duration=seconds(i.duration);
        if(fill)fill.style.width=duration&&n!==null?Math.min(100,Math.max(0,n/duration*100))+'%':'0%';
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
  class OurRoomEditor extends HTMLElement {
    constructor(){super();this.attachShadow({mode:'open'});this._config={}}
    setConfig(config){this._config=normalize(config);this.render()}
    set hass(hass){this._hass=hass;if(!this.shadowRoot.firstChild)this.render();else this.updateOptions()}
    updateOptions(){
      const options=this.shadowRoot.querySelector('#entities');if(!options)return;
      const ids=Object.keys(this._hass?.states||{}).sort();
      const sig=ids.join(',');
      if(this._optionSig===sig&&options.children.length)return;
      this._optionSig=sig;options.innerHTML=ids.map(id=>'<option value="'+esc(id)+'"></option>').join('');
    }
    emit(){this.dispatchEvent(new CustomEvent('config-changed',{detail:{config:{...this._config}},bubbles:true,composed:true}))}
    render(){
      const c=this._config;
      const field=(key,label,value,entityField=false)=>'<label>'+esc(label)+'<input data-key="'+key+'" value="'+esc(value??'')+'" '+(entityField?'list="entities"':'')+'></label>';
      this.shadowRoot.innerHTML='<style>:host{display:block}label{display:grid;gap:4px;font-size:13px}input,select,textarea,button{box-sizing:border-box;font:inherit;color:var(--primary-text-color);background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:6px;padding:9px;width:100%}input[type=checkbox]{width:auto}button{cursor:pointer}section{display:grid;gap:8px;border:1px solid var(--divider-color);border-radius:8px;padding:10px;margin:9px 0}.line{display:flex;gap:6px}.line button{width:auto}.muted{color:var(--secondary-text-color);font-size:12px}</style><datalist id="entities"></datalist><section>'+field('name','Raumname',c.name)+field('icon','Icon',c.icon)+field('navigation_path','Dashboard-Pfad (optional)',c.navigation_path)+field('lights','Lichter / Switches (Komma-getrennt)',list(c.lights).join(', '))+'<label><span><input type="checkbox" data-key="compact" '+(c.compact?'checked':'')+'> Kompakt</span></label></section><strong>Elemente</strong>'+list(c.items).map((i,n)=>'<section data-index="'+n+'"><div class="line"><strong>'+esc(i.name||i.type)+'</strong><button data-move="-1">↑</button><button data-move="1">↓</button><button data-delete>Entfernen</button></div><label>Typ<select data-key="type">'+['sensor','action','toggle','status','progress'].map(t=>'<option '+(i.type===t?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'+field('name','Name',i.name)+field('entity','Entität',i.entity,true)+field('icon','Icon',i.icon)+ (i.type==='action'?field('service','Aktion (domain.service)',i.service):'')+(i.type==='progress'?field('remaining_attribute','Restzeit-Attribut (optional)',i.remaining_attribute)+field('duration','Gesamtdauer in Sekunden (optional)',i.duration)+ '<label>Einheit der Restzeit<select data-key="unit">'+['seconds','minutes','hours'].map(v=>'<option '+((i.unit||'seconds')===v?'selected':'')+'>'+v+'</option>').join('')+'</select></label>':'')+(i.type==='sensor'?field('unit','Einheit (optional)',i.unit):'')+field('visibility_entity','Nur anzeigen wenn Entität (optional)',i.visibility_entity,true)+field('visibility_state','… Zustand entspricht',i.visibility_state??'on')+'</section>').join('')+'<button data-add>+ Element hinzufügen</button><p class="muted">Erweiterte Aktionsdaten und Zustandsbezeichnungen sind im YAML-Editor konfigurierbar.</p>';
      this.updateOptions();
      this.shadowRoot.querySelectorAll('[data-key]').forEach(el=>el.onchange=()=>{
        const k=el.dataset.key,parent=el.closest('[data-index]'),value=el.type==='checkbox'?el.checked:el.value;
        if(parent){const n=Number(parent.dataset.index);const items=[...this._config.items];items[n]={...items[n],[k]:value};this._config={...this._config,items};}
        else this._config={...this._config,[k]:k==='lights'?value.split(',').map(s=>s.trim()).filter(Boolean):value};
        this.emit();this.render();
      });
      this.shadowRoot.querySelector('[data-add]').onclick=()=>{this._config={...this._config,items:[...list(this._config.items),{type:'sensor',name:''}]};this.emit();this.render()};
      this.shadowRoot.querySelectorAll('[data-delete],[data-move]').forEach(b=>b.onclick=()=>{const n=Number(b.closest('[data-index]').dataset.index),items=[...this._config.items];if(b.hasAttribute('data-delete'))items.splice(n,1);else{const to=n+Number(b.dataset.move);if(to<0||to>=items.length)return;[items[n],items[to]]=[items[to],items[n]]}this._config={...this._config,items};this.emit();this.render()});
    }
  }
  if(!customElements.get('ourroom-card'))customElements.define('ourroom-card',OurRoom);
  if(!customElements.get('ourroom-editor'))customElements.define('ourroom-editor',OurRoomEditor);
  window.customCards=window.customCards||[];
  if(!window.customCards.some(c=>c.type==='ourroom-card'))window.customCards.push({type:'ourroom-card',name:'OurRoom',description:'Modulare Raumübersicht mit Sensoren, Aktionen und Timern',preview:true});
  console.info('OurRoom '+VERSION);
})();
