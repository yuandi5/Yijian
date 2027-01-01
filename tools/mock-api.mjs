import http from 'node:http'
import fs from 'node:fs'
import assert from 'node:assert/strict'
let inFlight=0
const server=http.createServer(async(req,res)=>{
 const chunks=[]
 for await(const chunk of req)chunks.push(chunk)
 const raw=Buffer.concat(chunks),route=req.url,gem=route.startsWith('/gem/')
 res.setHeader('Content-Type','application/json')
 const send=r=>res.end(JSON.stringify(r))
 const choices=content=>send({choices:[{message:{content}}]})
 try{
  const token={'/read':'test-vision','/v1':'test-local'}['/'+route.split('/')[1]]
  assert.equal(gem?req.headers['x-goog-api-key']:req.headers.authorization,gem?'test-gem':'Bearer '+token)
  const checkPrompt=text=>{assert(text.includes('衬衣在内，毛衣在外'));assert(text.includes('"性别":"女"'))}
  if(route==='/v1/models')return send({data:['photo','reader','stylist'].map(id=>({id}))})
  if(route==='/gem/models')return send({models:[{name:'models/picture'}]})
  if(route==='/v1/images/edits'){
   const text=raw.toString('utf8')
   assert(!text.includes('取消示例'))
   if(text.includes('失败示例')){console.log('PASS simulated error');res.statusCode=429;return send({})}
   const aborted=()=>res.destroyed
   inFlight++
   try{
    if(inFlight>1)console.log('OVERLAP')
    const until=Date.now()+(text.includes('单品白底商品图')?3000:6500)
    while(Date.now()<until&&!aborted())await new Promise(r=>setTimeout(r,60))
   }finally{inFlight--}
   if(aborted())return
  }
  if(route==='/v1/images/edits'&&raw.toString('utf8').includes('单品白底商品图')){
   const text=raw.toString('utf8')
   assert(text.includes('居中')&&text.includes('纯白色背景'))
   assert(text.includes('photo'))
   assert(!text.includes('模特资料'))
   const parts=raw.toString('latin1').split('Content-Type: image/jpeg\r\n\r\n')
   assert.equal(parts.length,2)
   const file=Buffer.from(parts[1].split('\r\n--Yijian')[0],'latin1')
   console.log('PASS cover '+route)
   return send({data:[{b64_json:file.toString('base64')}]})
  }
  if(route==='/v1/images/edits'){
   checkPrompt(raw.toString('utf8'))
   const body=raw.toString('latin1')
   assert.match(req.headers['content-type'],/^multipart\/form-data; boundary=/)
   const list=body.split('Content-Type: image/jpeg\r\n\r\n')
   assert.equal(list.length,3)
   assert(body.includes('name="image[]"')&&body.includes('photo'))
   const garment=Buffer.from(list[2].split('\r\n--Yijian')[0],'latin1')
   const marker=garment.indexOf(Buffer.from([255,192]))
   assert(marker>0&&garment.readUInt16BE(marker+5)===garment.readUInt16BE(marker+7))
   console.log('PASS multipart model and square wardrobe cover')
   const sample='artifacts/tryon-test.jpg'
   const bytes=fs.existsSync(sample)?fs.readFileSync(sample):Buffer.from(list[1].split('\r\n--Yijian')[0],'latin1')
   return send({data:[{b64_json:bytes.toString('base64')}]})
  }
  const json=JSON.parse(raw)
  if(gem){
   assert.equal(route,'/gem/models/picture:generateContent')
   const parts=json.contents[0].parts
   checkPrompt(parts[0].text)
   assert.equal(parts.length,3)
   console.log('PASS gemini inline image')
   return send({candidates:[{content:{parts:[parts[2]]}}]})
  }
  assert(route.endsWith('/chat/completions'))
  const payload=json.messages[0].content
  if(json.model==='reader'&&typeof payload==='string'){
   assert.equal(route,'/read/chat/completions')
   assert.equal(typeof payload,'string')
   const items=JSON.parse(payload.slice(payload.lastIndexOf('：[[')+1))
   console.log('PASS stylist text')
   return choices(JSON.stringify({title:'蓝色休闲装',reason:'宽松短袖适合日常出行。',ids:[items[0][0]]}))
  }
  if(json.model==='reader'){
   const chart=payload[0].text.includes('尺码表')
   console.log('PASS reader '+(chart?'size chart':'garment'))
   assert.equal(route,'/read/chat/completions')
   assert.match(payload[1].image_url.url,/^data:image\/jpeg;base64,/)
   return choices(JSON.stringify(payload[0].text.includes('尺码表')?{sizes:[{name:'M',values:{衣长:70}},{name:'L',values:{衣长:75}}]}:{name:'靛蓝圆领短袖',category:'短袖',fit:'宽松',color:'#405d83'}))
  }
  if(json.model==='photo'){
   checkPrompt(payload[0].text)
   assert.equal(payload.length,3)
   console.log('PASS chat image')
   return choices('![test]('+payload[1].image_url.url+')')
  }
  res.statusCode=429;send({error:'simulated'})
 }catch(e){
  console.log('FAILED',e.message.slice(0,120));res.statusCode=400;send({})
 }
})
server.listen(18317,'127.0.0.1',()=>console.log('ready'))
setTimeout(()=>server.close(),900000).unref()
