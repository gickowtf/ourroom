/* OurRoom 0.1.3 — dependency-free Lovelace room card */
(() => {
  const VERSION = '0.1.3';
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
  function stateColor(item,s){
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
      const ico=(icon,color)=>'<ha-icon icon="'+esc(icon)+'"'+(iconColor(color)?' style="color:'+esc(iconColor(color))+'"':'')+'></ha-icon>';
      const sensors=shown.filter(x=>x.item.type==='sensor').map(({item})=>{
        const s=entity(h,item.entity);
        return '<span class="sensor" title="'+esc(title(h,item))+'">'+ico(item.icon||s?.attributes?.icon||'mdi:gauge',stateColor(item,s))+esc(sensorText(item,s))+'</span>';
      }).join('');
      const button=(name,icon,color,only,attrs)=>{
        const label=esc(name);
        return '<button class="action'+(only?' symbol':'')+'" aria-label="'+label+'" title="'+label+'" '+attrs+'>'+ico(icon,color)+(only?'':label)+'</button>';
      };
      const actions=shown.filter(x=>x.item.type==='action').map(({item,index})=>
        button(item.name||entity(h,item.entity)?.attributes?.friendly_name||item.entity||item.service||'Aktion',
          item.icon||'mdi:gesture-tap-button',item.icon_color,item.icon_only===true,
          'data-action="'+index+'"'+(!item.service?' disabled':''))).join('');
      const lightButton=c.lights.length?button(active?'Licht aus':'Licht an',active?'mdi:lightbulb-off':'mdi:lightbulb-on','',c.light_icon_only===true,'data-light'+(unknown&&!active?' disabled':'')):'';
      const rows=shown.filter(x=>['toggle','status','progress'].includes(x.item.type)).map(({item,index})=>{
        const s=entity(h,item.entity); const ok=available(s);const value=ok?(item.state_labels?.[s.state]??s.state):'Nicht verfügbar';
        const icon=item.icon||s?.attributes?.icon||({toggle:'mdi:toggle-switch-outline',status:'mdi:information-outline',progress:'mdi:timer-outline'}[item.type]);
        let control=item.type==='toggle'?'<button class="toggle" role="switch" aria-label="'+esc(title(h,item))+'" aria-checked="'+(s?.state==='on')+'" data-toggle="'+index+'" '+(!ok?'disabled':'')+'></button>':item.type==='progress'?'<span class="time" data-time="'+index+'">—</span>':'<span class="value">'+esc(value)+'</span>';
        return '<div><div class="row">'+ico(icon,stateColor(item,s))+'<div class="details"><div class="main">'+esc(title(h,item))+'</div>'+(item.description?'<div class="sub">'+esc(item.description)+'</div>':'')+'</div>'+control+'</div>'+(item.type==='progress'&&item.duration?'<div class="track"><div class="fill" data-fill="'+index+'"></div></div>':'')+'</div>';
      }).join('');
      this.shadowRoot.innerHTML='<style>'+css+'</style><ha-card class="'+(c.compact?'compact':'')+'"><div class="header"><div class="room-icon '+(active?'on':'')+'">'+ico(c.icon||'mdi:home-outline',c.icon_color)+'</div><div class="heading"><div class="name">'+esc(c.name||'Raum')+'</div>'+(c.lights.length?'<div class="sub">'+esc(count?count+' Licht'+(count===1?'':'er')+' an':unknown?'Lichtstatus unbekannt':'Licht aus')+'</div>':'')+'</div>'+(c.navigation_path?'<button class="link" data-nav aria-label="Raum öffnen">'+ico('mdi:chevron-right')+'</button>':'')+'</div>'+(sensors?'<div class="sensors">'+sensors+'</div>':'')+(lightButton||actions?'<div class="actions">'+lightButton+actions+'</div>':'')+(rows?'<div class="rows">'+rows+'</div>':'')+(this._error?'<div class="error" role="alert">'+esc(this._error)+'</div>':'')+'</ha-card>';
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
        picker.label='Icon';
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
    update(key,value,parent){
      if(parent){
        const n=Number(parent.dataset.index),items=[...this._config.items];
        if(key.startsWith('state_colors.')){
          const state=key.split('.')[1],colors={...items[n].state_colors};
          if(value)colors[state]=value;else delete colors[state];
          key='state_colors';value=colors;
        }
        items[n]={...items[n],[key]:value};this._config={...this._config,items};
      }else this._config={...this._config,[key]:value};
      this.emit();this.render();
      if(key==='state_colors'&&parent){
        const panel=this.shadowRoot.querySelector('[data-index="'+parent.dataset.index+'"] details');
        if(panel)panel.open=true;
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
        if(i.type==='action')return check('icon_only',i.icon_only,'Nur Symbol anzeigen');
        if(!['sensor','status','toggle','progress'].includes(i.type))return '';
        const contact=['window','door','opening','garage_door'].includes(entity(this._hass,i.entity)?.attributes?.device_class);
        return '<details><summary>Farben je Zustand</summary>'+
          colorField(i.state_colors?.on,'state_colors.on',contact?'Offen (on)':'Ein (on)','#dc2626')+
          colorField(i.state_colors?.off,'state_colors.off',contact?'Geschlossen (off)':'Aus (off)','#16a34a')+
          '<button type="button" data-contact-colors>Rot für on, Grün für off einsetzen</button></details>';
      };
      const iconField=value=>'<div data-icon-picker><label>Icon (MDI)<div class="icon-fallback"><ha-icon icon="'+esc(value||'mdi:help-circle-outline')+'"></ha-icon><input data-icon-manual list="ourroom-icons" value="'+esc(value||'')+'" placeholder="mdi:…"></div></label><div class="muted">MDI-Name eingeben oder Vorschlag auswählen</div></div>';
      let pickerIndex=0;
      const picker=(key,label,value='')=>{
        const id='picker-'+pickerIndex++;
        return '<div class="picker" data-picker="'+key+'"><label for="'+id+'">'+esc(label)+'</label><input id="'+id+'" class="entity-search" type="search" autocomplete="off" placeholder="Name oder Entitäts-ID suchen…" value="'+esc(value??'')+'" aria-describedby="'+id+'-status" aria-expanded="false"><div id="'+id+'-status" class="validation" aria-live="polite"></div><div class="results"></div></div>';
      };
      this.shadowRoot.innerHTML='<style>:host{display:block}label{display:grid;gap:4px;font-size:13px}input,select,textarea,button{box-sizing:border-box;font:inherit;color:var(--primary-text-color);background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:8px;padding:10px;width:100%}input[type=checkbox]{width:auto}button{cursor:pointer}section{display:grid;gap:10px;border:1px solid var(--divider-color);border-radius:10px;padding:12px;margin:9px 0}.line{display:flex;gap:6px;align-items:center}.line button{width:auto}.muted{color:var(--secondary-text-color);font-size:12px}.picker{display:grid;gap:4px}.validation{font-size:11px;min-height:14px;color:var(--secondary-text-color)}.validation[data-status=error],.chip[data-status=error]{color:var(--error-color,#db4437)}.validation[data-status=warning],.chip[data-status=warning]{color:var(--warning-color,#e4a11b)}.validation[data-status=ok]{color:var(--success-color,#169b62)}input[aria-invalid=true]{border-color:var(--error-color,#db4437)}.results{display:none;max-height:230px;overflow:auto;border:1px solid var(--divider-color);border-radius:8px}.picker.open .results{display:grid}.result{border:0;border-bottom:1px solid var(--divider-color);border-radius:0;text-align:left;display:grid;gap:3px;min-height:48px}.result:hover,.result:focus-visible{background:var(--secondary-background-color)}.result-name{font-weight:550;font-size:13px}.result-id,.empty{color:var(--secondary-text-color);font-size:11px;overflow-wrap:anywhere}.empty{padding:10px}.chips{display:flex;flex-wrap:wrap;gap:6px}.chip{display:flex;align-items:center;gap:5px;border:1px solid var(--divider-color);padding:3px 4px 3px 8px;border-radius:20px;font-size:12px;max-width:100%;overflow-wrap:anywhere}.chip button{border:0;width:30px;padding:5px;border-radius:50%}ha-icon-picker{display:block;width:100%}.icon-fallback{display:flex;align-items:center;gap:8px}.icon-fallback ha-icon{flex:none}.color-field{display:flex;align-items:end;gap:8px;flex-wrap:wrap}.color-field input[type=color]{height:40px;width:62px;padding:4px;cursor:pointer}.color-field button{width:auto}.color-field button:disabled{opacity:.5}.color-field .muted{align-self:center}</style><datalist id="ourroom-icons">'+commonIcons.map(i=>'<option value="mdi:'+i+'"></option>').join('')+'</datalist><section>'+field('name','Raumname',c.name)+iconField(c.icon)+colorField(c.icon_color)+field('navigation_path','Dashboard-Pfad (optional)',c.navigation_path)+'<div class="chips">'+list(c.lights).map(id=>'<span class="chip" data-light-chip="'+esc(id)+'"><span class="chip-label">'+esc(id)+'</span><button type="button" data-remove-light="'+esc(id)+'" aria-label="'+esc(id)+' entfernen">×</button></span>').join('')+'</div>'+picker('lights','Licht / Switch hinzufügen')+check('light_icon_only',c.light_icon_only,'Lichtbutton nur als Symbol')+'<label><span><input type="checkbox" data-key="compact" '+(c.compact?'checked':'')+'> Kompakt</span></label></section><strong>Elemente</strong>'+list(c.items).map((i,n)=>'<section data-index="'+n+'"><div class="line"><strong>'+esc(i.name||i.type)+'</strong><button data-move="-1">↑</button><button data-move="1">↓</button><button data-delete>Entfernen</button></div><label>Typ<select data-key="type">'+['sensor','action','toggle','status','progress'].map(t=>'<option '+(i.type===t?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'+field('name','Name',i.name)+picker('entity','Entität',i.entity)+iconField(i.icon)+colorField(i.icon_color)+options(i)+(i.type==='action'?field('service','Aktion (domain.service)',i.service):'')+(i.type==='progress'?field('remaining_attribute','Restzeit-Attribut (optional)',i.remaining_attribute)+field('duration','Gesamtdauer in Sekunden (optional)',i.duration)+'<label>Einheit der Restzeit<select data-key="unit">'+['seconds','minutes','hours'].map(v=>'<option '+((i.unit||'seconds')===v?'selected':'')+'>'+v+'</option>').join('')+'</select></label>':'')+(i.type==='sensor'?field('unit','Einheit (optional)',i.unit):'')+picker('visibility_entity','Nur anzeigen wenn Entität (optional)',i.visibility_entity)+field('visibility_state','… Zustand entspricht',i.visibility_state??'on')+'</section>').join('')+'<button data-add>+ Element hinzufügen</button><p class="muted">Erweiterte Aktionsdaten und Zustandsbezeichnungen sind im YAML-Editor konfigurierbar.</p>';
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
          const old=parent?this._config.items[Number(parent.dataset.index)]?.[k]||'':'';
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
