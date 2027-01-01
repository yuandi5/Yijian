export const cats=['短袖','长袖','外套','长裤','短裤','鞋子','包饰','帽子','手表','项链']
export const bags=['双肩包','斜挎包','单肩包','手提包','托特包','腰包','其他包饰']
export const layers=[0,1,2,3,3,4,5,6,7,8]
export const slotCount=Math.max(...layers)+1
export const poses=['自然站立','迈步','坐姿']
export const colors=['#f6f3e8','#d8c6a8','#b8977c','#694737','#a65746','#e0aea8','#ecc974','#859876','#405b50','#96b7c9','#405d83','#23354f','#aca5ce','#999da2','#57595a','#252525']
export const materials=['#c6c7c5','#faf9f6','#c98764','#323232']
export const fields=[
 {衣长:70,胸围:108,肩宽:47,袖长:22,袖口宽:18,领口宽:18,下摆宽:54},
 {衣长:73,胸围:112,肩宽:48,袖长:60,袖口宽:11,领口宽:18,下摆宽:55},
 {衣长:69,胸围:119,肩宽:50,袖长:62,袖口宽:12,领口宽:20,下摆宽:59,厚度:0.5},
 {裤长:102,腰围:84,臀围:103,内侧裤长:77,前裆长:25,后裆长:34,大腿围:62,裤脚宽:21},
 {裤长:48,腰围:84,臀围:106,内侧裤长:21,前裆长:27,后裆长:36,大腿围:65,裤脚宽:30},
 {内长:26.5,鞋宽:10.5,鞋底厚度:3,鞋帮高度:8},
 {包宽:30,包高:24,厚度:10,肩带长:100,提手高:12},
 {帽围:58,帽深:12,帽檐长:7},
 {表盘直径:4,表带长:20,表带宽:2},
 {链长:45,吊坠长:2}
]
export const measures={leg:'内侧腿长',arm:'臂长',shoulder:'肩宽',chest:'胸围',waist:'腰围',hip:'臀围',thigh:'大腿围',ratio:'头身比'}
export const ranges={leg:[52,112],arm:[40,90],shoulder:[28,65],chest:[60,160],waist:[45,160],hip:[62,165],thigh:[32,95],ratio:[6,9]}
export const genders=['男','女']
export const base={height:175,weight:68,shape:0,material:0,gender:0}
export const round=n=>Math.round(n*10)/10
export function body(p){
 const h=p.height,w=Math.sqrt(p.weight/68*h/175),k=p.shape
 const est={leg:.455*h,arm:.342*h,shoulder:(43-k*4)*w**.55,chest:95*w,waist:(81-k*7)*w,hip:(96+k*5)*w,thigh:55*w,ratio:7.65}
 for(const key in est)est[key]=round(est[key])
 const b={...est,...p}
 b.head=h/b.ratio
 b.neck=h-b.head-3
 b.shoulderY=b.neck-4
 b.belt=b.leg+h*.13
 return b
}
export function bodyError(p){
 if(p.gender!==undefined&&![0,1].includes(p.gender))return '请选择模特性别'
 const b=body(p)
 for(const [key,[min,max]] of Object.entries({...ranges,height:[150,200],weight:[30,180]})){
  if(!Number.isFinite(b[key])||b[key]<min||b[key]>max)return (measures[key]||{height:'身高',weight:'体重'}[key])+'范围为 '+min+'～'+max
 }
 if(b.leg/b.height<.36||b.leg/b.height>.54||b.shoulderY-b.belt<26)return '腿长与身高冲突，请调整内侧腿长或恢复估算'
 if(b.arm/b.height<.24||b.arm/b.height>.46)return '臂长与身高冲突，请调整臂长或恢复估算'
 return ''
}
export const id=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7)
export function garment(cat,name='',color=colors[0],bag=false,values={}){
 return {id:id(),cat,name,bag,color,...(cat===6?{bagType:bags[0]}:{}),fit:0,images:[],sizes:[{name:cat===5?'EU 42':cat>=6?'均码':'M',values}],size:0,price:'',url:'',texture:false,crop:[50,50,50]}
}
export function dimensions(g,index=g.size){
 const d={...fields[g.cat]}, fit=[0,-1,1,2][g.fit]
 for(const k of ['胸围','臀围','大腿围','下摆宽','裤脚宽','肩宽'])if(k in d)d[k]+=fit*(k.endsWith('围')?5:2)
 return {...d,...g.sizes[index]?.values}
}
export function empty(){return {parts:Array(slotCount).fill(null),tuck:0,open:true,pose:0}}
export const fitsLayer=(cat,n)=>cat<2?n===0||n===1:layers[cat]===n
export function wear(look,g,size=g.size,slot=-1){
 const parts=look.parts,old=parts.findIndex(p=>p?.id===g.id)
 if(old>=0&&slot<0){parts[old].size=size;return}
 let n=slot<0?layers[g.cat]:slot
 if(!fitsLayer(g.cat,n))throw Error('请选择对应部位的单品')
 if(slot<0&&g.cat<2){
  if(!parts[0]&&parts[1]){parts[0]=parts[1];parts[1]=null}
  n=parts[0]?1:0
 }
 if(old>=0)parts[old]=parts[n]
 parts[n]={id:g.id,size}
}
export function initial(){
 const items=[
 garment(0,'云白圆领 T 恤','#f2ede1',false,{衣长:70,胸围:108}),
 garment(1,'雾蓝衬衫','#96b7c9'),garment(2,'松绿短夹克','#425e53'),
 garment(3,'砂岩直筒裤','#c5b49b'),garment(4,'海军蓝短裤','#26374c'),garment(5,'白色休闲鞋','#fbfaf5'),
 garment(0,'陶土色短袖','#ae6048'),garment(3,'深灰长裤','#46494a'),garment(2,'靛蓝工装外套','#314662',true,{衣长:67,胸围:112,袖长:60})]
 items[8].sizes.push({name:'L',values:{衣长:71,胸围:120,袖长:64}})
 const look=empty()
 for(const i of [0,2,3,5])wear(look,items[i])
 return {version:1,items,body:{...base},look,looks:[]}
}
export function selected(state,look){
 return look.parts.map(p=>{
  const g=p&&state.items.find(i=>i.id===p.id)
  if(!g)return null
  return {...g,d:dimensions(g,p.size),size:p.size}
 })
}
export function validate(state){
 const photo=v=>v==null||typeof v==='string'&&/^[a-f0-9-]{36}\.jpg$/.test(v)
 if(!photo(state.body.reference)||![0,1,2,3].includes(state.body.studio??0))return false
 if(state.version!==1||bodyError(state.body)||![0,1].includes(state.body.shape)||!Number.isInteger(state.body.material)||!materials[state.body.material]||!Array.isArray(state.items)||!Array.isArray(state.looks))return false
 const ids=new Set()
 for(const g of state.items){
  if(!/^[a-z0-9]+$/.test(g.id)||ids.has(g.id)||!Number.isInteger(g.cat)||!cats[g.cat]||!/^#[a-f0-9]{6}$/i.test(g.color)||typeof g.name!=='string'||!Array.isArray(g.sizes)||!g.sizes[g.size]||![0,1,2,3].includes(g.fit))return false
  if(!Number.isInteger(g.size)||typeof g.bag!=='boolean'||typeof g.id!=='string'||typeof g.color!=='string')return false
  if(!photo(g.cover)||g.bagType!=null&&!bags.includes(g.bagType))return false
  ids.add(g.id)
  if(!Array.isArray(g.crop)||g.crop.length!==3||!g.crop.every(n=>Number.isFinite(n)&&n>=0&&n<=100)||!Array.isArray(g.images)||g.images.some(im=>im&&!/^[a-f0-9-]{36}\.jpg$/.test(im)))return false
  for(const s of g.sizes)if(typeof s.name!=='string'||Object.entries(s.values).some(([k,v])=>!Object.hasOwn(fields[g.cat],k)||!Number.isFinite(v)||v<=0||v>300))return false
 }
 for(const l of [state.look,...state.looks]){
  if(!photo(l.photo)||typeof l.open!=='boolean')return false
  if(!Number.isInteger(l.pose)||!poses[l.pose]||![0,1,2].includes(l.tuck)||!Array.isArray(l.parts)||l.parts.length<5||l.parts.length>slotCount)return false
  while(l.parts.length<slotCount)l.parts.push(null)
  if(l.tryonNote!=null&&typeof l.tryonNote!=='string')return false
  if(l.parts[0]&&l.parts[0].id===l.parts[1]?.id)return false
  for(const [n,p] of l.parts.entries())if(p&&!state.items.some(g=>g.id===p.id&&fitsLayer(g.cat,n)&&Number.isInteger(p.size)&&g.sizes[p.size]))return false
 }
 return true
}
