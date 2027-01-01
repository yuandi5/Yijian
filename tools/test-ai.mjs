import assert from 'node:assert/strict'
import {initial,garment,bodyError,validate,empty,wear} from '../src/data.mjs'
import {outfitRequest,coverRequest,groupNames,groupFor,recommendRequest,recommended,recognized,visionRequest} from '../src/requests.mjs'
const state=initial()
assert.equal(recognized('{"name":"蓝色小雏菊圆领短袖T恤","category":"短袖","color":"#234F92","fit":"宽松版型"}',0,false).fit,2)
assert(validate(state))
for(const height of [150,165,175,185,200])assert.equal(bodyError({...state.body,height}),'')
for(const height of [149,201])assert(bodyError({...state.body,height}))
assert.throws(()=>outfitRequest(state,empty()))
const l=state.look
assert.equal(outfitRequest(state,l).files.length,0)
const ids=[1,2,3,4,5].map(n=>'11111111-2222-3333-4444-55555555555'+n+'.jpg')
state.body.reference=ids[0];state.body.arm=66;state.body.leg=82
state.items[0].images=[ids[1],ids[2],'','',ids[3]]
state.items[8].images=[ids[4]]
wear(l,state.items[8],1)
l.tuck=2;l.note='春季';l.pose=1
const r=outfitRequest(state,l)
assert.deepEqual(r.files,[ids[0],ids[1],ids[4]])
for(const expected of ['前侧半塞','春季','迈步','图1','图2','图3','71','臂长','66','82'])assert(r.prompt.includes(expected))
const rec=recommendRequest(state,l)
assert.equal(rec.files.length,0)
assert(!rec.prompt.includes(state.items[8].name))
assert(!rec.prompt.includes('臂长'))
assert.throws(()=>recommended(state,l,'{"ids":["fake"]}'))
const out=recommended(state,l,JSON.stringify({ids:[state.items[0].id]}))
assert.equal(out.parts[0].id,state.items[0].id)
assert.deepEqual(visionRequest(state.items[0],true).files,[ids[3]])
assert.deepEqual(visionRequest(state.items[0],false).files,[ids[1],ids[2]])
assert.throws(()=>recognized('{"name":"x","category":"短袖","color":"not a color"}',0,false))
assert.deepEqual(recognized('{"sizes":[{"name":"M","values":{"衣长":70,"臀围":80,"肩宽":-1}}]}',0,true)[0].values,{衣长:70})
assert.equal(recognized('{"name":"雾蓝","category":"长袖","color":"#123456","fit":"修身"}',0,false).cat,1)
state.looks.push({...l,photo:ids[2]})
assert(validate(state))
state.looks[0].photo='../bad.jpg'
assert(!validate(state))
console.log('PASS v1 format, body range, outfit reference order, variant selection, outfit instructions, recommendation scope, AI result validation and gallery image paths')

const legacy=initial()
delete legacy.body.gender
assert(validate(legacy))
assert.equal(visionRequest(state.items[0],true).role,'chart')
assert.equal(visionRequest(state.items[0],false).role,'vision')
const shirt=legacy.items[1],sweater={...shirt,id:'sweater',name:'针织毛衣'}
legacy.items.push(sweater)
legacy.look=empty()
wear(legacy.look,shirt)
wear(legacy.look,sweater)
assert(validate(legacy))
assert.deepEqual(legacy.look.parts.slice(0,2).map(p=>p.id),[shirt.id,sweater.id])
legacy.look.tryonNote='衬衣在内，毛衣在外'
for(const gender of [0,1]){
 legacy.body.gender=gender
 const {prompt}=outfitRequest(legacy,legacy.look)
 assert(prompt.includes('"性别":"'+['男','女'][gender]+'"'))
 assert(prompt.indexOf(shirt.name)<prompt.indexOf(sweater.name))
 assert(prompt.includes(legacy.look.tryonNote))
}
wear(legacy.look,shirt,0,1)
assert.deepEqual(legacy.look.parts.slice(0,2).map(p=>p.id),[sweater.id,shirt.id])
legacy.body.gender=2
assert(!validate(legacy))
console.log('PASS legacy body, gender, independent chart role, two long sleeves, swap, notes')

const bag=garment(6,'棕色斜挎包')
Object.assign(bag,recognized('{"name":"棕色斜挎包","category":"包饰","color":"#906020","bagType":"斜挎包"}',0,false))
bag.images=[ids[1]]
bag.cover=ids[2]
bag.sizes[0].values={包宽:23,包高:18,肩带长:118}
const wardrobe=initial()
wardrobe.look.parts.length=5
assert(validate(wardrobe))
wardrobe.items.push(bag)
wear(wardrobe.look,bag)
assert.equal(wardrobe.look.parts[5].id,bag.id)
assert.equal(wardrobe.look.parts[4].id,wardrobe.items[5].id)
assert(validate(wardrobe))
const q=outfitRequest(wardrobe,wardrobe.look)
assert(q.prompt.includes("斜挎包")&&q.prompt.includes('肩带长'))
assert.deepEqual(q.files,[ids[2]])
const preview=coverRequest(bag)
assert(preview.prompt.includes('纯白色背景')&&preview.prompt.includes('居中'))
assert.deepEqual(preview.files,[ids[1]])
assert.equal(preview.role,'cover')
assert.deepEqual(Object.values(groupNames),['图像生成','识别与推荐'])
assert.deepEqual([q,preview,visionRequest(bag,false),visionRequest(state.items[0],true),rec].map(r=>groupFor(r.role)),['image','image','vision','vision','vision'])
console.log('PASS two configuration groups cover all five operations')
assert(recommendRequest(wardrobe,wardrobe.look).prompt.includes('斜挎包'))
bag.cover='../bad.jpg'
assert(!validate(wardrobe))
console.log('PASS 5-slot migration, independent bag slot, bag recognition and sizing, white cover vs original')
const acc=initial()
acc.look.parts.length=6
acc.looks.push({...empty(),parts:Array(5).fill(null)})
assert(validate(acc))
assert.equal(acc.look.parts.length,9)
assert.equal(acc.looks[0].parts.length,9)
for(const [cat,name,field] of [[7,'帽子','帽围'],[8,'手表','表带长'],[9,'项链','链长']]){
 const g=garment(cat,name)
 assert.equal(g.sizes[0].name,'均码')
 assert.equal(recognized(JSON.stringify({name,category:name,color:'#121212'}),0,false).cat,cat)
 g.sizes[0].values={[field]:12}
 g.images=[ids[1],null,null,null,ids[3]]
 g.cover=ids[2]
 assert(visionRequest(g,true).prompt.includes(field))
 acc.items.push(g)
 wear(acc.look,g)
 assert.equal(acc.look.parts[cat-1].id,g.id)
 assert(recommendRequest(acc,acc.look).prompt.includes(name))
}
acc.items.push(bag)
bag.cover=ids[3]
wear(acc.look,bag)
wear(acc.look,acc.items[1])
for(const g of acc.items)if(!g.images.length)g.images=[ids[4]]
acc.body.reference=ids[0]
assert(validate(JSON.parse(JSON.stringify(acc))))
const full=outfitRequest(acc,acc.look)
assert.equal(full.files.length,10)
assert.deepEqual(full.files.slice(-3),[ids[2],ids[2],ids[2]])
assert(full.prompt.includes('图10'))
assert.equal(recommended(acc,acc.look,JSON.stringify({ids:acc.items.slice(9).map(g=>g.id)})).parts.filter(Boolean).length,4)
console.log('PASS hats, watches, necklaces, all 9 slots, 10 image references, recommendation and legacy save migration')
