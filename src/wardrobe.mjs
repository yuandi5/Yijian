import {body,bodyError,cats,bags,fitsLayer,genders,measures,poses,colors,fields,garment,initial,wear,empty,selected,validate,round,dimensions,id} from './data.mjs'
import {icon} from './icons.mjs'
import {art,dressForm} from './illustrations.mjs'
import {scenes,studios,fits,tucks,finishes,groupNames,groupFor,roleNames,isPhoto,coverRequest,outfitRequest,recommendRequest,recommended,visionRequest,recognized} from './requests.mjs'
const $=s=>document.querySelector(s),main=$('main'),nav=$('nav'),modal=$('#modal'),api=window.Closet,ai=window.Ai
const copy=o=>JSON.parse(JSON.stringify(o))
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const accessible={close:'关闭',off:'移除单品',palette:'按颜色筛选',wear:'加入试衣',services:'AI 服务',heart:'收藏',dismissTask:'关闭'}
const btn=(a,label='',ic='',style='')=>`<button data-go="${a}" class="${style}" aria-label="${esc(label||accessible[a.split(':')[0]]||a)}">${icon(ic)}${esc(label)}</button>`
const pill=(a,label,active)=>btn(a,label,'',active?'pill active':'pill')
const seq=(list,key,value)=>list.map((n,i)=>pill(key+':'+i,n,value===i)).join('')
const input=(key,value='',hint='',number=false)=>`<input data-field="${key}" value="${esc(value)}" placeholder="${esc(hint)}" ${number?'inputmode="decimal"':''} maxlength="${key==='url'?800:180}" autocomplete="off">`
const field=(label,...a)=>'<label>'+label+input(...a)+'</label>'
const value=k=>$('[data-field="'+k+'"]').value.trim()
const img=file=>isPhoto(file)?'<img src="'+file+'" alt="">':''
const plate=g=>'<div class="plate">'+art(g)+'</div>'
const row=(go,label,ic,info='')=>`<button class="menu" data-go="${go}">${icon(ic)}<strong>${esc(label)}</strong><small>${esc(info)}</small>${icon('ChevronRight',16)}</button>`
const badge=(ic,txt)=>`<span class="badge">${icon(ic,14)} ${esc(txt)}</span>`
const labels=['衣橱','画廊','智能试衣','模特','我的']
const navIcons=['Shirt','Images','Sparkles','UserRound','Settings']
const protocols={openai:'OpenAI · 图片接口',chat:'OpenAI · 聊天生图',gemini:'Gemini · 原生接口'}
const layerNames=['内搭','叠穿上衣','外套','下装','鞋子','包饰','帽子','手表','项链']
let selection=null
let db,page=0,bag=false,cat=-1,filter='',search='',fav=false,editing,profile,record='',pickSlot,style='',timer,askCallback,job,service,models=[],review,focus=0,compare=-1,previewId,rank=0
const settings=()=>JSON.parse(ai.settings())
const serviceFor=role=>{const c=settings();return c.list.find(p=>p.id===c.routes[groupFor(role)])}
const find=id=>db.items.find(g=>g.id===id)
const selectedNow=()=>selected(db,db.look).filter(Boolean)
const save=()=>{if(!api.save(JSON.stringify(db)))throw Error('保存失败，请检查剩余空间')}
const toast=window.toast=msg=>{
 const el=$('#toast');el.textContent=msg;el.className='on';clearTimeout(timer);timer=setTimeout(()=>el.className='',3000)
}
function close(){modal.hidden=true;modal.innerHTML='';style='';editing=null;service=null;render()}
function sheet(name,title,html,action='',full=false){
 style=name;modal.hidden=false
 modal.innerHTML=`<article class="${full?'full':''}"><header>${btn('close','','X','round')}<h2>${esc(title)}</h2><div class="space"></div>${action}</header><div class="scroll content">${html}</div></article>`
}
function pop(html,cancel='返回'){
 $('#popup')?.remove()
 const box=document.createElement('div');box.id='popup'
 box.innerHTML='<div class="scroll">'+html+(cancel?btn('popClose',cancel,'','soft wide'):'')+'</div>'
 document.body.append(box)
}
function ask(title,msg,ok,cb,extra=''){
 askCallback=cb
 pop(`<h2>${esc(title)}</h2><p>${esc(msg)}</p>${extra}${btn('confirm',ok,'','primary wide')}`,'取消')
}
function modalRefresh(fn){
 const y=$('.content').scrollTop
 fn();$('.content').scrollTop=y
}
function goto(n){
 selection=null
 $('#toast').className=''
 page=n;cat=-1;bag=false;search=filter='';fav=false;compare=-1;rank=0
 if(page===3)profile=copy(db.body)
 close();main.scrollTop=0
}
const dock=$('#dock'),tabs=$('.destinations'),tools=$('.selectionTools')
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)')
const compact=matchMedia('(max-height: 500px)')
const slider=document.createElement('span')
slider.className='indicator'
slider.setAttribute('aria-hidden','true')
tabs.innerHTML=labels.map((label,i)=>btn('nav:'+i,label,navIcons[i])).join('')
tabs.prepend(slider)
const destinations=Array.from(tabs.querySelectorAll('button'))
let currentPage=-1
function updateNav(){
 const selecting=!!selection
 nav.classList.toggle('selecting',selecting)
 tabs.hidden=selecting
 tools.hidden=!selecting
 tools.innerHTML=selecting?selectionTools():''
 if(currentPage===page)return
 const delta=page-currentPage
 slider.style.transform=`translateX(${page*100}%)`
 destinations.forEach((button,i)=>{
  if(page===i)button.setAttribute('aria-current','page')
  else button.removeAttribute('aria-current')
 })
 if(currentPage>=0&&!reduceMotion.matches){
  main.getAnimations().forEach(a=>a.cancel())
  main.animate([{opacity:.72,transform:`translateX(${Math.sign(delta)*12}px)`},{opacity:1,transform:'none'}],
   {duration:190,easing:'cubic-bezier(.2,.7,.3,1)'})
  slider.classList.remove('moving')
  void slider.offsetWidth
  slider.classList.add('moving')
 }
 currentPage=page
}
// Keep the last item reachable even when a queue message wraps to two lines.
const syncDock=()=>{
 const action=$('.generate')
 if(action){
  if(compact.matches&&action.parentNode!==main)main.append(action)
  if(!compact.matches&&action.parentNode!==dock)dock.prepend(action)
 }
}
compact.addEventListener('change',syncDock)
new ResizeObserver(([entry])=>{
 document.body.style.setProperty('--dock-height',Math.ceil(entry.contentRect.height)+'px')
}).observe(dock)
function render(){
 updateNav()
 $('#dock .generate')?.remove()
 const y=main.scrollTop
 main.innerHTML=[closet,gallery,fitting,modelPage,mine][page]()
 syncDock()
 main.scrollTop=y
 showTask()
}
function heading(title,actions=''){
 return `<div class="heading"><h1 class="space">${esc(title)}</h1>${actions}</div>`
}
const blank=(title,action='')=>`<div class="blank"><h2>${title}</h2>${action}</div>`
function visibleItems(){
 return db.items.filter(g=>g.bag===bag&&(cat<0||g.cat===cat)&&(!filter||g.color===filter)&&[g.name,cats[g.cat],g.bagType,...g.sizes.map(s=>s.name)].join(' ').toLowerCase().includes(search.toLowerCase()))
}
function selectionTools(){
 const all=selection.size===visibleItems().length
 return btn('endSelect','取消')+btn('allSelect',all?'取消全选':'全选')+
 `<button class="erase" data-go="bulkDelete" ${selection.size?'':'disabled'}>${icon('Trash2')}删除${selection.size?'（'+selection.size+'）':''}</button>`
}
function closet(){
 const acts=btn('bag',bag?'衣橱':'购物袋',bag?'ArrowLeft':'ShoppingBag','quiet')+btn('new',bag?'添加待购':'添加','Plus','primary')
 if(selection)return heading('选择单品')+'<div id="items">'+cards()+'</div>'
 return heading(bag?'购物袋':'我的衣橱',acts)+
 `<div class="search">${icon('Search',18)}${input('search',search,'搜索名称、品类或尺码')}${btn('palette','','SlidersHorizontal',filter?'marked':'')}</div>
 <div class="row scrollx tabs">${pill('cat:-1','全部',cat<0)}${seq(cats,'cat',cat)}</div>
 <div id="items">${cards()}</div>`
}
function cards(){
 const list=visibleItems()
 if(!list.length)return cat>=0||filter||search?blank('没有匹配的单品',btn('resetSearch','清除筛选','','soft')):blank(bag?'购物袋为空':'衣橱为空')
 return `<div class="catalog">${list.map(g=>{
 const checked=selection?.has(g.id),wearing=db.look.parts.some(p=>p?.id===g.id)
 return `<div class="card">
 <button data-go="${selection?'toggle':'edit'}:${g.id}" ${selection?'aria-pressed="'+checked+'"':''}>${plate(g)}<strong>${esc(g.name)}</strong><small>${g.cat===6?g.bagType||bags[0]:cats[g.cat]} · ${esc(g.sizes[g.size].name)}${bag&&g.price?' · ¥'+esc(g.price):''}</small>
 ${selection?'<span class="tick">'+(checked?icon('Check'):'')+'</span>':''}</button>
 ${selection?'':btn('wear:'+g.id,'',wearing?'Check':'Plus','mini')}
 </div>`}).join('')}</div>`
}
function toggleItem(key){
 if(!selection)return
 if(selection.has(key))selection.delete(key)
 else selection.add(key)
 render()
}
function deleteSelected(){
 if(!selection?.size)return
 const ids=[...selection]
 ask('删除这 '+ids.length+' 件单品？',ids.map(id=>find(id).name).join('、'),'删除',()=>removeItems(ids))
}
function gallery(){
 const looks=db.looks.map((l,i)=>({...l,index:i})).filter(l=>!fav||l.favorite)
 const results=db.looks.filter(l=>l.photo).length
 const tools=results>1?btn('compareMode',compare===-1?'对比':'退出对比','Columns2','soft'):''
 return heading('穿搭画廊',tools)+
 `<div class="row">${pill('fav:0','全部',!fav)}${pill('fav:1','收藏',fav)}</div>`+
 (compare!==-1?'<p>请选择'+(compare===-2?'第一':'第二')+'张效果图</p>':'')+
 (looks.length?`<div class="gallery">${looks.map(l=>`<div class="look"><button data-go="detail:${l.index}"><div class="cover ${compare===l.index?'selected':''}">${img(l.photo)||selected(db,l).filter(Boolean).slice(0,4).map(plate).join('')||icon('Shirt')}</div><strong>${esc(l.name)}</strong><small>${l.photo?'AI 上身图':'手动搭配'} · ${esc(l.scene||'日常')}</small></button>${btn('heart:'+l.index,'','Heart','mini '+(l.favorite?'hearted':''))}</div>`).join('')}</div>`:blank(fav?'暂无收藏':'暂无穿搭',fav?'':btn('nav:2','去试衣','Sparkles','primary')))
}
function lineup(l,edit=false){
 return selected(db,l).map((g,i)=>!g?'':`<div class="line">${plate(g)}<div class="space"><strong>${esc(g.name)}</strong>
 <small>${i<2&&!(l.parts[0]&&l.parts[1])?'上衣':layerNames[i]} · ${esc(g.sizes[g.size].name)}${g.bag?' · 待购':''}${g.cover||g.images.slice(0,4).some(Boolean)?'':' · 仅文字'}</small></div>
 ${edit?btn('swap:'+i,'换一件','RefreshCw','quiet')+btn('off:'+i,'','X','round'):''}</div>`).join('')
}
function detail(i){
 focus=i
 const l=db.looks[i]
 sheet('detail',l.name,`${l.photo?'<button class="heroimage" data-go="zoom">'+img(l.photo)+'</button>':''}
 ${l.reason?'<p>'+esc(l.reason)+'</p>':''}
 <div class="row">${btn('use','沿用搭配','Shirt','primary')}${l.photo?btn('export','导出图片','Download','soft'):''}</div>
 <h3>搭配单品</h3>${lineup(l)}<p>${esc([l.notes,l.tryonNote].filter(Boolean).join("\n"))}</p>${btn('delLook','删除穿搭','Trash2','wide danger')}`,btn('heart:'+i,'','Heart','round '+(l.favorite?'hearted':'')),true)
}
function fitting(){
 const l=db.look,items=selectedNow(),ref=db.body.reference,ready=serviceFor('image')
 const hero=previewId&&!results.length&&db.looks.find(v=>v.photo===previewId)
 return heading('智能试衣',btn('services','','Settings2','round'))+
 (hero?`<button class="heroimage" data-go="result">${img(hero.photo)}<span>查看试衣图</span></button>`:'')+
 `<button class="profile" data-go="nav:3"><div>${img(ref)||dressForm}</div><div class="space"><strong>${ref?'我的参考模特':'无五官展示模特'}</strong><small>${genders[db.body.gender??0]} · ${db.body.height} cm　${db.body.weight} kg${ref?'':' · '+finishes[db.body.material]}</small></div>${icon('ChevronRight',17)}</button>
 <h3>场合</h3><div class="row wrap">${seq(scenes,'scene',scenes.indexOf(l.scene||scenes[0]))}</div>
 ${input('note',l.note,'穿搭偏好（选填）')}
 <div class="between"><h3>${esc(l.title||'搭配单品')}</h3>${btn('recommend','帮我搭一套','Sparkles','quiet')}</div>
 ${l.reason?'<p>'+esc(l.reason)+'</p>':''}
 <div class="panel">${lineup(l,true)}${btn('addTo','添加单品','Plus','dashed wide')}</div>
 <div class="row options">${btn('dress','穿法与尺码','Layers','quiet')}${btn('saveLook','存到画廊','Bookmark','quiet')}${items.length?btn('clear','清空','','quiet'):''}</div>
 <div class="generate">${btn(ready?'generate':'services',ready?'生成试衣图':'配置 AI 服务','Sparkles','primary wide')}</div>`
}
function chooseItems(layer=-1){
 const all=db.items.filter(g=>layer<0||fitsLayer(g.cat,layer))
 sheet('choose',layer<0?'选择试穿单品':'替换'+layerNames[layer],`<div class="catalog">${all.map(g=>`<div class="card"><button data-go="select:${g.id}"><div class="plate ${db.look.parts.some(p=>p?.id===g.id)?'selected':''}">${art(g)}</div><strong>${esc(g.name)}</strong><small>${g.bag?'购物袋':cats[g.cat]}</small></button></div>`).join('')}</div><br>${btn('new','录入新单品','Plus','soft wide')}`,btn('close','完成','','primary'))
 rank=layer
}
function dress(){
 const l=db.look
 sheet('dress','穿法与尺码',selected(db,l).map((g,i)=>!g?'':`<div class="line">${plate(g)}<div class="space"><strong>${esc(g.name)}</strong><div class="row scrollx">${g.sizes.map((s,j)=>pill('variant:'+i+':'+j,s.name,j===g.size)).join('')}</div></div></div>`).join('')+
 (l.parts[0]&&l.parts[1]?btn('reverseTops','互换上衣内外顺序','RefreshCw','soft wide'):'')+
 '<h3>上衣下摆</h3><div class="row">'+seq(tucks,'tuck',l.tuck)+'</div>'+
 '<h3>外套</h3><div class="row">'+seq(['闭合','敞开'],'open',+l.open)+'</div>'+
 '<h3>模特姿势</h3><div class="row">'+seq(poses,'poseSet',l.pose)+'</div><br>'+btn('close','完成','','primary wide'))
}
function modelPage(){
 const p=profile
 return heading('模特形象')+
 `<div class="modelBanner"><div>${img(p.reference)||dressForm}</div><div class="space"><h2>${p.reference?'参考模特':'默认展示模特'}</h2>${btn('reference',p.reference?'更换图片':'上传参考图','ImagePlus','primary')}${p.reference?btn('noRef','移除','','quiet'):''}</div></div>
 <div class="between"><h3>性别</h3><div class="row gender">${seq(genders,'gender',p.gender??0)}</div></div>
 ${p.reference?'':'<h3>材质</h3><div class="row wrap">'+seq(finishes,'material',p.material)+'</div>'}
 <h3>拍摄环境</h3><div class="row wrap">${seq(studios,'studio',p.studio||0)}</div>
 <div class="between"><h3>身材档案</h3><span class="row">${seq(['直身型','曲线型'],'shape',p.shape)}</span></div>
 <div class="grid">${field('身高 cm','p.height',p.height,'150～200',true)}${field('体重 kg','p.weight',p.weight,'',true)}</div>
 <input type="range" min="150" max="200" value="${p.height||175}" data-field="height">
 <div id="warning"></div>
 <div class="between"><h3>身体尺寸（cm）</h3>${btn('auto','恢复估算','RotateCcw','quiet')}</div>

 <div class="grid">${Object.entries(measures).map(([k,v])=>field(v,'p.'+k,p[k],'估算 '+body({...p})[k],true)).join('')}</div><br>${btn('saveBody','保存模特','Check','primary wide')}`
}
function mine(){
 const cfg=settings(),pending=Object.keys(groupNames).filter(k=>!cfg.routes[k]).map(k=>groupNames[k]).join('、')
 return heading('我的')+
 `<button class="account" data-go="services"><span>${icon('Sparkles',25)}</span><div class="space"><h2>AI 服务</h2><small>${cfg.error?'配置读取失败':pending?('待配置 · '+pending):esc([...new Set(cfg.list.filter(v=>v.id===cfg.routes[v.role]).map(v=>v.name))].join('、'))}</small></div>${icon('ArrowRight')}</button>
 <h3>本机数据</h3><div class="panel">${row('backup','导出备份','Upload')}${row('restore','从备份恢复','Download')}</div>
`
}

const groupIcons={image:'Images',vision:'ScanText'}
const groupHints={image:'生成写实试衣效果图和单品白底图',vision:'识别衣物、提取尺码和推荐穿搭'}
function services(){
 const c=settings()
 service=null
 sheet('services','AI 服务',`
 ${c.error?'<p>读取服务配置失败，请检查设备空间后重试。</p>':''}
 ${Object.entries(groupNames).map(([role,label])=>{
  const current=c.list.find(p=>p.id===c.routes[role])
  const saved=current||c.list.find(p=>p.role===role)
  return `<button class="serviceRow" data-go="provider:${role}:${saved?.id||''}"><span>${icon(groupIcons[role])}</span><div class="space"><strong>${label}</strong><small>${groupHints[role]}</small>${current?'<small class="activeModel">'+esc(current.name+' · '+current[role])+'</small>':''}</div><small class="${current?'enabled':''}">${current?'':saved?'未启用':'去配置'}</small>${icon('ChevronRight')}</button>`
 }).join('')}
 `,'',true)
}
function provider(role,id0){
 const c=settings(),list=c.list.filter(p=>p.role===role),image=role==='image'
 service=copy(list.find(p=>p.id===id0)||{id:id(),role,type:image?'openai':'chat',quality:'',url:'',name:''})
 models=[]
 const p=service
 const options=image?protocols:{[p.type==='openai'?'openai':'chat']:'OpenAI · 聊天接口',gemini:protocols.gemini}
 sheet('provider',groupNames[role],`
 ${list.length?`<label>切换配置<select id="profileChoice">${list.map(v=>`<option value="${v.id}" ${p.id===v.id?'selected':''}>${esc(v.name+' / '+(v[role]||'未填模型'))}${c.routes[role]===v.id?' · 使用中':''}</option>`).join('')}<option value="" ${!id0?'selected':''}>＋ 新增配置</option></select></label>`:''}
 ${field('服务名称（选填）','serviceName',p.name,'留空使用域名')}
 <label>接口协议<select id="protocol">${Object.entries(options).map(([k,v])=>`<option value="${k}" ${k===p.type?'selected':''}>${v}</option>`).join('')}</select></label>
 ${field('API 地址','url',p.url,'https://…')}

 <label>API Key<input id="secret" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" maxlength="4096" placeholder="${id0&&!p.needsKey?'留空保留，换地址或协议需重填':''}"></label>
 ${btn('test','保存并获取模型','RefreshCw','soft wide')}
 <small id="status"></small>
 <label>模型 ID<div class="row">${input(role,p[role],image?'支持参考图生图':'支持图片识别和文字问答')}${btn('models:'+role,'选择','','soft')}</div></label>
  <label id="qualityBox">图片接口画质<select id="quality">${['','auto','low','medium','high'].map((k,i)=>`<option value="${k}" ${k===p.quality?'selected':''}>${i?['','自动','低','中','高'][i]:'跟随服务商默认值'}</option>`).join('')}</select></label>
 <br>${btn('saveService','保存并启用','Check','primary wide')}
 ${c.routes[role]===p.id?btn('disable','停用这组服务','','soft wide'):''}
 <div id="deleteProvider">${id0?btn('deleteProvider','删除此配置及密钥','Trash2','danger wide'):''}</div>`,'',true)
 hint()
}
function hint(){
 const k=$('#protocol').value,image=service.role==='image'
 $('#qualityBox').hidden=!image||k!=='openai'
}
function change(data,key=''){
 const err=ai.change(JSON.stringify(data),key)
 if(err){toast(err);return false}
 return true
}
function saveService(test){
 const p={op:'save',id:service.id,name:value('serviceName'),url:value('url'),type:$('#protocol').value,quality:$('#quality').value}
 p.role=service.role
 p[p.role]=value(p.role)
 if(!test&&!p[p.role])return toast('请填写模型 ID')
 if(!change(p,$('#secret').value))return
 $('#secret').value='';$('#secret').placeholder='留空保留密钥'
 $('#deleteProvider').innerHTML=btn('deleteProvider','删除此配置及密钥','Trash2','danger wide')
 if(test){
  $('#status').textContent='配置已保存，正在读取模型列表…'
  send({role:'list',id:p.id},r=>{
   models=r.models
   $('#status').textContent=models.length?'已获取模型列表':'没有可选模型'
  })
 }else{services();}
}
function confirmAi(req,done,look){
 const p=serviceFor(req.role)
 if(!p){
  if(editing)return toast('请先保存单品，再到「我的 → AI 服务」设置'+groupNames[groupFor(req.role)])
  return services()
 }
 const info=req.cover?'上传单品参考图，生成白底封面。':req.role==='image'?'上传所示参考图、身材及所选单品信息。':req.role!=='stylist'?'上传下方所选照片。':'发送已有单品的名称、编号、颜色、品类、版型和你的要求，不包含图片。'
 const pics=req.files.map((f,i)=>`<div class="miniRef">${img(f)}<small>${esc(req.labels[i])}</small></div>`).join('')
 if(req.role==='vision')return ask('确认单品识别','','确认发送',()=>send({...req,id:p.id},done),'<div class="row scrollx identify">'+pics+'</div>')
 const note=look?`<label>试衣备注（选填）<textarea id="tryonNote" rows="3" maxlength="600" >${esc(look.tryonNote)}</textarea></label>`:''
 ask('确认'+roleNames[req.role],p.name+' · '+p[groupFor(req.role)]+'\n'+p.url+'\n'+info+'可能计费。',req.cover?'保存并生成白底图':look?'生成试衣图':'确认发送',()=>{
  if(look){db.look.tryonNote=look.tryonNote;save()}
  if(groupFor(req.role)==='image')done({...req,id:p.id,approved:p})
  else send({...req,id:p.id},done)
 },'<div class="row scrollx">'+pics+'</div>'+note+'<details><summary>查看发送的文字</summary><p id="requestPreview">'+esc(req.prompt)+'</p></details>')
 if(look)$('#popup [data-go=confirm]').classList.add('tryonAction')
 if(look)$('#tryonNote').addEventListener('input',e=>{
  look.tryonNote=e.target.value.trim()
  req.prompt=outfitRequest(db,look).prompt
  $('#requestPreview').textContent=req.prompt
 })
}
function send(req,done){
 if(job||!ai.request(JSON.stringify(req)))return toast('已有任务进行中')
 job={req,done}
 pop('<div class="loading"></div><h2>'+({list:'正在获取模型',vision:'正在识别照片',chart:'正在识别尺码表',stylist:'正在搭配'}[req.role])+'</h2>'+btn('cancelAi','停止等待','','soft wide'),'')
}
window.aiResult=raw=>{
 if(!job)return
 const {req,done}=job;job=null;$('#popup')?.remove()
 try{
  const r=JSON.parse(raw)
  if(r.error){
   if(req.role==='list')$('#status').textContent='配置已保存。'+r.error
   return pop('<h2>请求未完成</h2><p>'+esc(r.error)+'</p>')
  }
  done(r)
 }catch(e){console.error(e.message);toast('未能读取有效结果，原有数据已保留')}
}
const taskBar=$('#task')
let tasks=[],results=[],pollTimer
const taskName=t=>t.role==='image'?'试衣图':'白底图'
const taskTitle=t=>t.context.name||find(t.context.item)?.name||taskName(t)
function queueRows(){
 const rows=tasks.map(t=>{
  const busy=!!t.started
  const action=busy?btn('stopTask:'+t.id,'停止等待','','quiet'):btn('dequeue:'+t.id,'取消排队','','quiet')
  return `<div class="line"><div class="space"><strong>${esc(taskTitle(t))}</strong><small>${taskName(t)} · ${busy?'生成中':'排队中'}</small></div>${action}</div>`
 })
 for(const t of results){
  rows.push(`<div class="line"><div class="space"><strong>${esc(taskTitle(t))}</strong><small>${taskName(t)} · ${t.error?'生成失败':'已生成'}</small></div>${btn('openTask:'+t.id,t.error?'详情':'查看','','quiet')}</div>`)
 }
 return rows.join('')
}
function showTask(){
 const active=tasks[0],finished=results[0],multiple=tasks.length+results.length>1
 taskBar.hidden=!active&&!finished
 const queue=btn('queue','查看队列','','quiet')
 const stamp=tasks.map(t=>t.id+!!t.started).concat(results.map(t=>t.id)).join(',')
 if(style==='queue'&&modal.dataset.stamp!==stamp){
  modal.dataset.stamp=stamp
  if(taskBar.hidden)return close()
  $('.content').innerHTML=queueRows()
 }
 if(taskBar.dataset.stamp!==stamp){
  taskBar.dataset.stamp=stamp
  if(active){
   const pending=tasks.length-1
   taskBar.innerHTML=`<strong class="space">正在生成${taskName(active)}${pending?' · '+pending+' 项排队':''}</strong><time></time>${multiple?queue:btn('stopTask','停止等待','','quiet')}`
  }else if(finished){
   const label=multiple?(results.every(t=>t.error)?'生成失败':results.some(t=>t.error)?'部分任务未完成':'图片已生成'):finished.error?'生成失败':taskName(finished)+'已生成'
   taskBar.innerHTML=`<strong class="space">${label}</strong>${multiple?queue:btn('openTask',finished.error?'详情':'查看','','quiet')}${btn('dismissTask','','X','quiet')}`
  }else taskBar.innerHTML=''
 }
 if(active){
  const sec=Math.max(0,Math.floor((Date.now()-(active.started||Date.now()))/1000))
  taskBar.querySelector('time').textContent=Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0')
 }
}
function collectImage(task){
 const {role,context,result}=task,photo=result.photo
 let entry={id:task.id,context,role,photo}
 if(result.error||!isPhoto(photo)){
  if(result.error?.startsWith('已停止等待'))entry=null
  else entry.error=result.error||'生成失败'
 }else if(role==='image'){
  if(!db.looks.some(l=>l.photo===photo)){
   context.parts=empty().parts.map((_,i)=>{
    const p=context.parts[i],g=p&&find(p.id)
    return g&&fitsLayer(g.cat,i)&&g.sizes[p.size]?p:null
   })
   db.looks.unshift({...context,photo})
   if(compare>=0)compare++
  }
  previewId=photo
 }else{
  const g=find(context.item)
  if(g&&g.cat===context.cat&&g.images.slice(0,4).find(isPhoto)===context.source){
   g.cover=photo;g.recognized=true
  }else entry=null
 }
 if(entry&&!entry.error&&!api.saveWithCleanup(JSON.stringify(db)))return false
 api.imageRead(task.id)
 if(entry){
  results=results.filter(r=>r.id!==entry.id&&(!context.item||r.context.item!==context.item||r.error||entry.error))
  results.unshift(entry)
 }
 return true
}
function pollImage(){
 clearTimeout(pollTimer)
 if(document.hidden)return
 const all=JSON.parse(api.imageStatus())
 tasks=all.filter(t=>!t.result)
 let deferred=false
 for(const t of all.filter(t=>t.result)){
  if(job||$('#popup')||(!modal.hidden&&style!=='queue')||selection){deferred=true;break}
  if(!collectImage(t)){
   toast('图片暂未保存，请检查剩余空间')
   pollTimer=setTimeout(pollImage,5000);return
  }
  if(page===0&&t.role==='cover')$('#items').innerHTML=cards()
  if(page===1||page===2&&document.activeElement.tagName!=='INPUT')render()
 }
 showTask()
 if(tasks.length||deferred)pollTimer=setTimeout(pollImage,700)
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)pollImage()})
function startImage(req,context){
 const err=api.startImage(JSON.stringify(req),JSON.stringify(context))
 if(err)return toast(err)
 if(!tasks.length)results=results.filter(t=>t.error)
 pollImage()
}
function generate(){
 const l=copy(db.look)
 confirmAi(outfitRequest(db,l),req=>{
  const name=l.title||(l.scene||scenes[0])+' · '+new Date().toLocaleDateString('zh-CN')
  startImage(req,{...l,name,notes:[l.note,poses[l.pose],tucks[l.tuck],l.open?'外套敞开':'外套闭合'].filter(Boolean).join(' · ')})
 },l)
}
function makeCover(provider=null){
 const g=editing,req=coverRequest(g)
 const submit=job=>{
  if(storeItem(false,true))startImage(job,{item:g.id,name:g.name,cat:g.cat,source:req.files[0]})
 }
 if(provider)submit({...req,id:provider.id,approved:provider})
 else confirmAi(req,submit)
}
function recognize(chart){
 const g=editing
 confirmAi(visionRequest(g,chart),r=>{
  const v=recognized(r.text,g.cat,chart),target=!chart&&serviceFor('cover')
  review={chart,value:v,target}
  const result=chart?img(g.images[4])+v.map(s=>'<p>'+esc(s.name)+'　'+Object.entries(s.values).map(([k,v])=>k+' '+v).join('　')+'</p>').join('')+'<small>单位 cm。</small>':
   '<p>'+esc(v.name)+' · '+cats[v.cat]+(v.cat>=7?'':' · '+(v.bagType||fits[v.fit]))+' <i class="reviewColor" style="background:'+v.color+'"></i></p>'
  let controls=btn('accept','应用结果','Check','primary wide')
  if(target){
   const p=target,req=coverRequest({...g,...v})
   controls=`<p>生成白底图将上传以下照片和单品信息，可能另行计费。\n${esc(p.name)} · ${esc(p.image)}\n${esc(p.url)}</p><div class="miniRef">${img(req.files[0])}</div><details><summary>查看发送的文字</summary><p>${esc(req.prompt)}</p></details>`+
    btn('accept','保存并生成白底图','Sparkles','primary wide')+btn('acceptOnly','仅应用识别信息','','quiet wide')
  }
  pop('<h2>核对识别结果</h2>'+result+controls)
 })
}
function applyReview(generateCover=true){
 const g=editing,v=review.value
 if(review.chart){
  const blank=g.sizes.length===1&&!Object.keys(g.sizes[0].values).length&&!record
  if(blank){g.sizes=[];g.size=0}
  for(const s of v){
   const old=g.sizes.find(t=>t.name===s.name)
   if(old){old.values={...s.values,...old.values};old.source='ocr'}
   else g.sizes.push(s)
  }
 }else{changeKind(v.cat);Object.assign(g,v);g.recognized=true}
 $('#popup').remove();modalRefresh(editor)
 if(generateCover&&review.target)makeCover(review.target)
}
function changeKind(i){
 const g=editing
 if(g.cat!==i&&g.sizes.length===1){
  const s=g.sizes[0]
  if(['M','EU 42','均码'].includes(s.name))s.name=i>=6?'均码':i===5?'EU 42':'M'
 }
 if(g.cat!==i)delete g.cover
 if(i===6)g.bagType??=bags[0]
 else delete g.bagType
 g.cat=i
 for(const s of g.sizes)for(const k in s.values)if(!(k in fields[i]))delete s.values[k]
}
function editor(){
 const g=editing,v=g.sizes[g.size],title=record?'编辑单品':g.bag?'添加待购':'添加单品'
 const photo=(slot,name)=>`<button class="pic" data-go="picture:${slot}">${img(g.images[slot])||icon('Camera')}${name}</button>`
 const sizing=Object.keys(fields[g.cat]).map(k=>field(k,'d.'+k,v.values[k],'',true)).join('')
 const palette=colors.map(c=>`<button data-go="color:${c}" class="swatch ${g.color===c?'picked':''}" style="background:${c}"></button>`).join('')
 sheet('editor',title,`
 <div class="row pics">${['正面','背面','侧面','细节'].map((v,i)=>photo(i,v)).join('')}</div>

 ${g.images.slice(0,4).some(Boolean)?`<div class="row photoTools">${btn('vision','识别单品','Sparkles','soft')}${btn('makeCover',g.cover?'重新生成白底图':'生成白底图','Images','soft')}</div>`:''}
 ${g.cover?`<div class="productRow"><button data-go="showCover">${img(g.cover)}</button><div><strong>衣橱预览图</strong></div></div>`:''}
 ${field('单品名称','name',g.name)}
 <h3>品类</h3><div class="row wrap kinds">${seq(cats,'kind',g.cat)}</div>
 ${g.cat===6?'<h3>包型</h3><div class="row wrap">'+seq(bags,'bagType',Math.max(0,bags.indexOf(g.bagType)))+'</div>':g.cat>=5?'':'<h3>版型</h3><div class="row wrap">'+seq(fits,'fit',g.fit)+'</div>'}
 <h3>主色</h3><div class="row wrap">${palette}<input type="color" data-field="color" value="${g.color}"></div>
 <div class="between"><h3>尺码与尺寸（cm）</h3>${btn('chart','上传尺码表','ScanText','quiet')}</div>
 ${g.images[4]?'<button data-go="readChart" class="chart">'+img(g.images[4])+'识别尺码表</button>':''}
 <div class="row wrap">${g.sizes.map((s,i)=>pill('size:'+i,s.name||'未命名',i===g.size)).join('')}${btn('newSize','加尺码','Plus','soft')}</div>
 ${field(g.cat===5?'鞋码与体系':'当前尺码','sizeName',v.name)}
 <p>${v.source==='ocr'?'请核对识别尺寸':''}</p><div class="grid">${sizing}</div>
 ${g.bag||g.url||g.price?'<h3>购买信息</h3>'+field('价格 ¥','price',g.price,'',true)+field('商品链接','url',g.url,'https://')+btn('visit','打开商品链接','ArrowUpRight','soft'):''}
 <br>${g.bag?btn('buy','已购买，转入衣橱','PackageCheck','soft wide'):''}
 ${record?btn('delete','删除单品','Trash2','danger wide'):''}`,btn('saveItem','保存','','primary'),true)
}

function saveDeletion(next){
 if(!api.saveWithCleanup(JSON.stringify(next)))return toast('删除失败，原记录已保留')
 results=results.filter(r=>!r.photo||next.items.some(g=>g.cover===r.photo)||next.looks.some(l=>l.photo===r.photo))
 db=next;selection=null;previewId=null;compare=-1;close()
}
function deleteItem(item){
 ask('删除「'+item.name+'」？','','删除',()=>removeItems([item.id]))
}
function deleteLook(look){
 ask('删除「'+look.name+'」？','','删除',()=>saveDeletion({...db,looks:db.looks.filter(l=>l!==look)}))
}
function removeItems(ids){
 const next=copy(db)
 next.items=next.items.filter(g=>!ids.includes(g.id))
 for(const l of [next.look,...next.looks])l.parts=l.parts.map(p=>p&&ids.includes(p.id)?null:p)
 saveDeletion(next)
}
function storeItem(buy=false,asCover=false){
 const g=editing
 if(!g.name.trim())g.name=cats[g.cat]+' '+(db.items.length+1)
 const names=g.sizes.map(s=>s.name.trim())
 if(names.some(s=>!s)||new Set(names).size!==names.length)return toast('请为每个尺码填写不同的名称')
 for(const s of g.sizes)if(Object.values(s.values).some(n=>!Number.isFinite(n)||n<=0||n>300))return toast('尺寸须大于 0 且不超过 300 cm')
 if(g.price&&!(+g.price>=0&&Number.isFinite(+g.price)))return toast('请检查价格')
 if(buy)g.bag=false
 if(record){
  const old=find(record)
  for(const l of [db.look,...db.looks])l.parts=l.parts.map((p,n)=>p?.id===record&&!fitsLayer(g.cat,n)?null:p)
  db.items[db.items.indexOf(old)]=g
 }else db.items.unshift(g)
 cat=-1;filter=search=''
 if(page===2)wear(db.look,g,g.size,rank>=0&&fitsLayer(g.cat,rank)?rank:-1)
 previewId=null
 if(record){
  if(!api.saveWithCleanup(JSON.stringify(db)))return toast('保存失败，请检查剩余空间')
 }else save()
 close();if(!asCover&&buy)toast('已转入衣橱')
 return true
}
function pick(slot,cam){pickSlot=slot;api.pick(cam)}
window.photoResult=photo=>{
 if(!isPhoto(photo))return
 if(pickSlot===5){profile.reference=photo;render();return}
 if(!editing)return
 while(editing.images.length<=pickSlot)editing.images.push('')
 const source=editing.images.slice(0,4).find(isPhoto)
 editing.images[pickSlot]=photo
 if(source!==editing.images.slice(0,4).find(isPhoto))delete editing.cover
 modalRefresh(editor)
 if(pickSlot===4&&serviceFor('chart'))recognize(true)
}
window.nativeError=toast
window.cancelPick=()=>{}
window.restoreReview=raw=>{
 try{
  const next=JSON.parse(raw)
  if(validate(next)){
   ask('恢复衣橱','将恢复 '+next.items.length+' 件单品、'+next.looks.length+' 套穿搭及模特档案，覆盖当前内容。','确认恢复',()=>api.confirmRestore())
   return
  }
 }catch{}
 toast('备份结构无效，未更改衣橱')
}
window.restored=()=>api.restart()
window.back=()=>{
 if(job)return toast('请等待完成或停止等待')
 if($('#popup'))$('#popup').remove()
 else if(style==='provider')services()
 else if(!modal.hidden)close()
 else if(selection){selection=null;render()}
 else if(bag||page!==0)goto(0)
 else api.exit()
}
function filterModels(){
 const q=value('modelQuery').toLowerCase()
 $('#modelList').innerHTML=models.map((n,i)=>n.toLowerCase().includes(q)?btn('modelId:'+i,n,'','modelId'):'').join('')
}
document.addEventListener('change',e=>{
 const el=e.target
 if(el.id==='protocol')hint()
 if(el.id==='profileChoice')provider(service.role,el.value)
})
document.addEventListener('input',e=>{
 const [k,key]=e.target.dataset.field?.split('.')||[]
 const val=e.target.value,n=round(Number(val))
 if(k==='modelQuery')return filterModels()
 if(k==='note'){db.look.note=val;previewId=null;save();return}
 if(k==='search'){search=val;$('#items').innerHTML=cards();return}
 if(k==='p'||k==='height'){
  if(k==='height'){$('[data-field="p.height"]').value=n;profile.height=n}
  else{
   if(val==='')delete profile[key];else profile[key]=n
   if(key==='height')$('[data-field="height"]').value=n
  }
  $('#warning').textContent=bodyError(profile)
  if(!bodyError(profile)){
   const auto=body({height:profile.height,weight:profile.weight,shape:profile.shape})
   for(const k in measures)$('[data-field="p.'+k+'"]').placeholder='估算 '+auto[k]
  }
 }
 if(!editing)return
 const g=editing,v=g.sizes[g.size]
 if(['name','price','url'].includes(k))g[k]=val
 if(k==='sizeName')v.name=val
 if(k==='d'){if(val==='')delete v.values[key];else v.values[key]=n}
 if(k==='color')g.color=val
})
function act(button){
 const [key,a,b]=button.dataset.go.split(':'),i=+a,l=db.look,g=editing
 const changeLook=()=>{previewId=null;delete l.title;delete l.reason;save()}
 switch(key){
 case 'queue':
  sheet('queue','生成队列',queueRows());delete modal.dataset.stamp;return showTask()
 case 'dequeue':api.dequeueImage(a);return pollImage()
 case 'stopTask':{
  const id=a||tasks[0]?.id
  if(id)return ask('停止等待？','服务商仍可能计费。','停止等待',()=>{api.stopImage(id);pollImage()})
  return
 }
 case 'dismissTask':results=[];showTask();if(page===2)render();return
 case 'openTask':{
  const result=a?results.find(t=>t.id===a):results[0]
  if(!result)return
  results=results.filter(t=>t!==result)
  if(style==='queue')close()
  else showTask()
  if(result.error)return pop('<h2>生成失败</h2><p>'+esc(result.error)+'</p>')
  const index=db.looks.findIndex(l=>l.photo===result.photo)
  return index>=0?detail(index):pop(img(result.photo))
 }
 case 'confirm':$('#popup').remove();return askCallback()
 case 'popClose':return $('#popup').remove()
 case 'close':return style==='provider'?services():close()
 case 'toggle':return toggleItem(a)
 case 'allSelect':selection=selection.size===visibleItems().length?new Set():new Set(visibleItems().map(g=>g.id));break
 case 'endSelect':selection=null;break
 case 'bulkDelete':return deleteSelected()
 case 'resetSearch':cat=-1;filter=search='';break
 case 'nav':
  if(nav.contains(button)){
   if(page===i&&!bag){main.scrollTo({top:0,behavior:reduceMotion.matches?'auto':'smooth'});return}
   api.tabFeedback()
  }
  return goto(i)
 case 'bag':bag=page!==0||!bag;page=0;cat=-1;filter=search='';main.scrollTop=0;break
 case 'cat':{const pos=$('.tabs').scrollLeft;cat=i;render();$('.tabs').scrollLeft=pos;return}
 case 'palette':return sheet('palette','按颜色筛选','<div class="row wrap">'+pill('filter','全部',!filter)+[...new Set(db.items.filter(v=>v.bag===bag).map(v=>v.color))].map(c=>'<button data-go="filter:'+c+'" class="swatch '+(c===filter?'picked':'')+'" style="background:'+c+'"></button>').join('')+'</div>')
 case 'filter':filter=a||'';return close()
 case 'wear':wear(l,find(a));changeLook();return goto(2)
 case 'clear':db.look=empty();previewId=null;save();break
 case 'reverseTops':[l.parts[0],l.parts[1]]=[l.parts[1],l.parts[0]];changeLook();return dress()
 case 'dress':return dress()
 case 'variant':l.parts[i].size=+b;changeLook();return dress()
 case 'tuck':l.tuck=i;changeLook();return dress()
 case 'open':l.open=!!i;changeLook();return dress()
 case 'poseSet':l.pose=i;changeLook();return dress()
 case 'swap':return chooseItems(i)
 case 'addTo':return chooseItems()
 case 'select':{
  const item=find(a),n=l.parts.findIndex(p=>p?.id===a)
  if(n>=0&&(rank<0||n===rank))l.parts[n]=null
  else wear(l,item,l.parts[n]?.size??item.size,rank)
  changeLook();if(rank>=0)return close()
  return modalRefresh(()=>chooseItems(rank))
 }
 case 'off':l.parts[i]=null;changeLook();break
 case 'scene':l.scene=scenes[i];changeLook();break
 case 'recommend':return confirmAi(recommendRequest(db,l),r=>{
  db.look=recommended(db,l,r.text);previewId=null;save();render();
 })
 case 'generate':return generate()
 case 'result':return detail(db.looks.findIndex(v=>v.photo===previewId))
 case 'fav':fav=!!i;break
 case 'heart':db.looks[i].favorite=!db.looks[i].favorite;save();if(style==='detail')return detail(i);break
 case 'saveLook':
  if(!l.parts.some(Boolean))return toast('请先选择单品')
  return sheet('saveLook','保存搭配',field('穿搭名称','lookName',l.title,'我的穿搭 '+(db.looks.length+1))+'<br>'+btn('store','保存到画廊','Bookmark','primary wide'))
 case 'store':db.looks.unshift({...copy(l),name:value('lookName')||'我的穿搭 '+(db.looks.length+1)});save();close();return toast('已存到画廊')
 case 'compareMode':compare=compare===-1?-2:-1;break
 case 'detail':
  if(compare===-1)return detail(i)
  if(!db.looks[i].photo)return toast('请选择带效果图的穿搭')
  if(compare===-2||compare===i){compare=compare===i?-2:i;break}
  {const pair=[compare,i];compare=-1;render();return sheet('pair','效果对比','<div class="grid">'+pair.map(n=>'<div>'+img(db.looks[n].photo)+'<p>'+esc(db.looks[n].name)+'</p></div>').join('')+'</div>')}
 case 'delLook':return deleteLook(db.looks[focus])
 case 'use':{
  const {name,photo,favorite,notes,...rest}=db.looks[focus];db.look=copy(rest);previewId=null;save();return goto(2)
 }
 case 'zoom':return pop(img(db.looks[focus].photo))
 case 'export':return api.exportPhoto(db.looks[focus].photo)
 case 'gender':profile.gender=i;break
 case 'shape':profile.shape=i;break
 case 'material':profile.material=i;break
 case 'studio':profile.studio=i;break
 case 'reference':return pop('<h2>选择参考模特</h2>'+btn('camera:5','拍照','Camera','primary wide')+btn('album:5','从相册选择','Images','soft wide'))
 case 'noRef':delete profile.reference;break
 case 'auto':for(const k in measures)delete profile[k];break
 case 'saveBody':
  if(bodyError(profile))return toast(bodyError(profile))
  db.body=copy(profile);previewId=null;save();toast('已保存');break
 case 'new':case 'edit':record=a||'';editing=record?copy(find(a)):garment(Math.max(0,cat),'','#8c9988',bag);return editor()
 case 'saveItem':return storeItem()
 case 'buy':return storeItem(true)
 case 'visit':if(/^https?:\/\//.test(g.url))api.link(g.url);else toast('请填写完整的网页链接');return
 case 'delete':return deleteItem(find(record))
 case 'picture':return pop('<h2>选择照片</h2>'+btn('camera:'+i,'拍照','Camera','primary wide')+btn('album:'+i,'从相册选择','Images','soft wide')+(g.images[i]?img(g.images[i])+btn('removePhoto:'+i,'移除照片','Trash2','danger wide'):''))
 case 'camera':case 'album':$('#popup').remove();return pick(i,key==='camera')
 case 'removePhoto':$('#popup').remove();if(i===g.images.findIndex(isPhoto)&&i<4)delete g.cover;g.images[i]='';return modalRefresh(editor)
 case 'kind':
  if(g.cat===i)return
  if(g.sizes.some(s=>Object.keys(s.values).some(k=>!(k in fields[i]))))return ask('更换品类','将移除新类别不适用的尺寸。','继续',()=>{changeKind(i);modalRefresh(editor)})
  changeKind(i);return modalRefresh(editor)
 case 'bagType':g.bagType=bags[i];return modalRefresh(editor)
 case 'fit':g.fit=i;return modalRefresh(editor)
 case 'color':g.color=a;return modalRefresh(editor)
 case 'size':g.size=i;return modalRefresh(editor)
 case 'newSize':g.sizes.push({name:'',values:{}});g.size=g.sizes.length-1;modalRefresh(editor);return $('[data-field="sizeName"]').focus()
 case 'chart':return pick(4,false)
 case 'readChart':return recognize(true)
 case 'vision':return recognize(false)
 case 'makeCover':return makeCover()
 case 'showCover':return pop(img(g.cover))
 case 'acceptOnly':return applyReview(false)
 case 'accept':return applyReview()
 case 'backup':return ask('导出本地备份','备份包含照片和身材数据。','选择保存位置',()=>api.backup())
 case 'restore':return JSON.parse(api.imageStatus()).length?toast('请先等待图片生成完成'):api.restore()
 case 'services':return services()
 case 'provider':return provider(a,b)
 case 'disable':if(change({op:'route',role:service.role,id:''}))services();return
 case 'test':return saveService(true)
 case 'saveService':return saveService(false)
 case 'cancelAi':ai.cancel();button.disabled=true;button.textContent='正在停止…';return
 case 'deleteProvider':return ask('删除服务','此配置和密钥将从本机移除。','删除',()=>{if(change({op:'delete',role:service.role,id:service.id}))services()})
 case 'models':
  if(!models.length)return toast('请先测试连接获取列表，或直接手填模型 ID')
  rank=a;pop('<h2>选择模型</h2>'+input('modelQuery','','搜索模型')+'<div id="modelList"></div>');return filterModels()
 case 'modelId':$('[data-field="'+rank+'"]').value=models[i];$('#popup').remove();return

 }
 render()
}
const deletable='main [data-go^="edit:"],main [data-go^="detail:"]'
let hold,held
function stopHold(){clearTimeout(hold?.timer);hold=null}
document.addEventListener('pointerdown',e=>{
 stopHold()
 held=null
 const button=e.target.closest(deletable)
 if(!button||!e.isPrimary||e.button!==0||!modal.hidden||$('#popup'))return
 const [action,id]=button.dataset.go.split(':')
 const target=action==='edit'?find(id):db.looks[Number(id)]
 hold={x:e.clientX,y:e.clientY,timer:setTimeout(()=>{
  stopHold()
  if(!button.isConnected||!modal.hidden||$('#popup'))return
  held=button
  if(action==='edit'){selection=new Set([target.id]);render();main.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'})}
  else deleteLook(target)
 },550)}
})
document.addEventListener('pointermove',e=>{
 if(hold&&Math.hypot(hold.x-e.clientX,hold.y-e.clientY)>10)stopHold()
})
for(const event of ['pointerup','pointercancel','blur'])window.addEventListener(event,stopHold)
main.addEventListener('scroll',stopHold)
main.addEventListener('contextmenu',e=>{if(e.target.closest(deletable))e.preventDefault()})
document.addEventListener('click',e=>{
 if(held&&e.detail){held=null;return}
 const button=e.target.closest('[data-go]')
 if(!button||job&&button.dataset.go!=='cancelAi')return
 try{act(button)}catch(err){console.error(err.message);toast(err.message)}
})
try{
 const raw=api.load()
 db=raw?JSON.parse(raw):initial()
 if(!validate(db))throw Error('无效的数据')
 if(!raw)save()
 render();pollImage()
}catch(e){
 console.error(e.message)
 main.innerHTML=blank('无法打开衣橱',btn('restore','恢复备份','Download','primary'))
}
