package cn.yijian.closet;

import android.content.*;
import android.graphics.*;
import android.security.keystore.*;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import org.json.*;

/** Network is deliberately separate from the offline WebView. Only this bridge has keys. */
final class AiService {
    interface Listener { void result(String method,String json); }
    private final Listener listener;
    private final SharedPreferences prefs;
    private final File photos;
    private final boolean test;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private volatile HttpURLConnection connection;
    private volatile boolean cancelled;
    private boolean busy;
    private static final String ALIAS="yijian.services.1";
    private static final String PHOTO="[a-f0-9-]{36}\\.jpg";
    private static final List<String> GROUPS=Arrays.asList("image","vision");
    private static String groupFor(String role)throws Problem{
        return switch(role){
            case "image","cover" -> "image";
            case "vision","chart","stylist" -> "vision";
            default -> throw new Problem("无效的功能");
        };
    }
    private static final int MB=1024*1024;
    private static class Problem extends Exception {
        Problem(String message){super(message);}
    }

    AiService(Context ctx, File dir, Listener cb){
        listener=cb;photos=dir;
        prefs=ctx.getSharedPreferences("ai-config",Context.MODE_PRIVATE);
        test=(ctx.getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE)!=0;
    }
    private SecretKey vault()throws Exception{
        KeyStore store=KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if(store.containsAlias(ALIAS))return (SecretKey)store.getKey(ALIAS,null);
        KeyGenerator gen=KeyGenerator.getInstance("AES","AndroidKeyStore");
        gen.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return gen.generateKey();
    }
    private byte[] aad(JSONObject p)throws Exception{return bytes(p.getString("id")+"|"+p.getString("url"));}
    private String encrypt(JSONObject p,String key)throws Exception{
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE,vault());cipher.updateAAD(aad(p));
        return b64(cipher.getIV())+"."+b64(cipher.doFinal(bytes(key)));
    }
    private String secret(JSONObject p)throws Exception{
        try{
            String[] pair=prefs.getString("token."+p.getString("id"),"").split("\\.");
            Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE,vault(),new GCMParameterSpec(128,Base64.decode(pair[0],0)));
            cipher.updateAAD(aad(p));
            return new String(cipher.doFinal(Base64.decode(pair[1],0)),StandardCharsets.UTF_8);
        }catch(Exception e){throw new Problem("无法读取密钥，请重新填写并保存");}
    }
    private static String b64(byte[] b){return Base64.encodeToString(b,Base64.NO_WRAP);}
    private static byte[] bytes(String s){return s.getBytes(StandardCharsets.UTF_8);}
    private JSONObject config()throws Exception{
        JSONObject c=new JSONObject(prefs.getString("config","{\"list\":[],\"routes\":{},\"schema\":3}"));
        int schema=c.optInt("schema");
        if(schema==3)return c;
        if(schema>3)throw new Problem("请更新应用后再读取配置");
        // Keep every saved provider. Reuse the original ID and URL for existing encrypted keys.
        JSONArray before=c.getJSONArray("list"),profiles=new JSONArray();
        JSONObject prev=c.getJSONObject("routes"),routes=new JSONObject();
        SharedPreferences.Editor edit=prefs.edit();
        for(String key:prefs.getAll().keySet())if(key.matches("\\d{4}-\\d{2}"))edit.remove(key);
        for(int i=0;i<before.length();i++){
            JSONObject old=before.getJSONObject(i);
            String ref=old.getString("id");
            String[] sources=schema==2?new String[]{old.getString("role")}:new String[]{"image","vision","stylist"};
            boolean first=true;
            for(String source:sources){
                String model=old.optString(source),group=groupFor(source);
                if(schema!=2&&model.isEmpty()&&(!source.equals("image")||!old.optString("vision").isEmpty()||!old.optString("stylist").isEmpty()))continue;
                String id=first?ref:UUID.randomUUID().toString().replace("-","");
                JSONObject p=new JSONObject().put("id",id).put("role",group).put(group,model)
                    .put("name",old.getString("name")).put("url",old.getString("url"))
                    .put("type",old.getString("type")).put("quality",old.optString("quality"));
                if(old.optBoolean("needsKey"))p.put("needsKey",true);
                else if(!first){
                    try{edit.putString("token."+id,encrypt(p,secret(old)));}
                    catch(Problem lost){p.put("needsKey",true);}
                }
                if(!p.optBoolean("needsKey")&&ref.equals(prev.optString(source))&&!model.isEmpty())routes.put(source,id);
                profiles.put(p);
                first=false;
            }
        }
        JSONObject active=new JSONObject();
        for(String role:new String[]{"image","cover","vision","chart","stylist"}){
            String group=groupFor(role);
            if(routes.has(role)&&!active.has(group))active.put(group,routes.getString(role));
        }
        JSONObject updated=new JSONObject().put("schema",3).put("list",profiles).put("routes",active);
        if(!edit.putString("config",updated.toString()).commit())throw new Problem("请检查设备空间");
        return updated;
    }
    @JavascriptInterface public synchronized String settings(){
        try{return config().toString();}catch(Exception e){return "{\"list\":[],\"routes\":{},\"error\":true}";}
    }
    private JSONObject find(JSONArray list,String id)throws Exception{
        for(int i=0;i<list.length();i++)if(list.getJSONObject(i).getString("id").equals(id))return list.getJSONObject(i);
        return null;
    }
    private URL address(String raw,boolean base)throws Exception{
        try{
            URI uri=new URI(raw);
            boolean local=test&&"http".equals(uri.getScheme())&&"127.0.0.1".equals(uri.getHost());
            if((!"https".equals(uri.getScheme())&&!local)||uri.getHost()==null||uri.getUserInfo()!=null||
                uri.getFragment()!=null||(base&&uri.getQuery()!=null))throw new Exception();
            return uri.toURL();
        }catch(Exception e){throw new Problem("请填写有效的 HTTPS 地址，不要附带密钥或查询参数");}
    }
    @JavascriptInterface public synchronized String change(String raw,String token){
        if(busy)return "请等待当前请求结束";
        try{
            JSONObject input=new JSONObject(raw),c=config(),routes=c.getJSONObject("routes");
            JSONArray list=c.getJSONArray("list");
            String op=input.getString("op"),id=input.optString("id","");
            String role=input.getString("role");
            if(!GROUPS.contains(role))return "无效的功能";
            JSONObject old=find(list,id);
            if(old!=null&&!role.equals(old.getString("role")))return "功能与配置不匹配";
            SharedPreferences.Editor edit=prefs.edit();
            if(op.equals("save")){
                if(!id.matches("[a-z0-9]{5,40}"))return "无效的配置编号";
                String url=input.getString("url").trim().replaceAll("/+$","");
                String type=input.getString("type"),name=input.getString("name").trim();
                if(name.isEmpty())name=address(url,true).getHost();
                if(!Arrays.asList("openai","chat","gemini").contains(type))return "请选择协议";
                address(url,true);
                if(url.matches(".*/(chat/completions|images/(generations|edits)|models)$"))return "请填写基础地址，去掉接口路径";
                JSONObject p=new JSONObject().put("id",id).put("name",name).put("url",url).put("type",type);
                String model=input.optString(role,"").trim();
                p.put("role",role).put(role,model);
                if(!model.isEmpty())routes.put(role,id);
                else if(id.equals(routes.optString(role)))routes.remove(role);
                String quality=input.optString("quality","auto");
                if(!Arrays.asList("auto","low","medium","high","").contains(quality))return "画质设置无效";
                p.put("quality",quality);
                token=token.trim();
                if(!token.isEmpty()){
                    if(!token.matches("[!-~]{1,4096}"))return "请检查密钥中是否有空格或换行";
                    edit.putString("token."+id,encrypt(p,token));
                }else if(old==null||old.optBoolean("needsKey")||!url.equals(old.getString("url"))||!type.equals(old.getString("type")))return "新建或更换地址、协议时请填写 Key";
                if(old==null)list.put(p);
                else for(int i=0;i<list.length();i++)if(list.get(i)==old)list.put(i,p);
            }else if(op.equals("delete")&&old!=null){
                for(int i=0;i<list.length();i++)if(list.get(i)==old){list.remove(i);break;}
                if(routes.optString(role).equals(id))routes.remove(role);
                edit.remove("token."+id);
            }else if(op.equals("route")){
                if(id.isEmpty())routes.remove(role);
                else if(old!=null&&!old.optBoolean("needsKey")&&!old.optString(role).isEmpty())routes.put(role,id);
                else return "请先填写此功能的模型";
            }else return "设置无效";
            return edit.putString("config",c.toString()).commit()?"":"保存失败，请检查设备空间";
        }catch(Problem e){return e.getMessage();}
        catch(Exception e){return "保存失败，请检查字段和系统密钥库";}
    }

    @JavascriptInterface public synchronized boolean request(String raw){
        if(busy)return false;
        busy=true;cancelled=false;
        worker.execute(()->{
            JSONObject result=new JSONObject();
            String msg=null;
            try{
                JSONObject job=new JSONObject(raw),c=config();
                String role=job.getString("role");
                boolean listing=role.equals("list");
                String group=listing?"":groupFor(role);
                String id=listing?job.getString("id"):c.getJSONObject("routes").optString(group);
                JSONObject p=find(c.getJSONArray("list"),id);
                if(p==null||!id.equals(job.getString("id")))throw new Problem("配置已变更，请重新选择服务");
                if(job.has("approved")){
                    JSONObject approved=job.getJSONObject("approved");
                    for(String field:new String[]{"url","type","image","quality"})
                        if(!p.optString(field).equals(approved.optString(field)))throw new Problem("图像生成配置已变更，请重新提交");
                }
                String key=secret(p);
                if(!listing){
                    if(!group.equals(p.getString("role"))||p.optString(group).isEmpty())throw new Problem("请先在 AI 服务中指定模型");
                }
                result=perform(job,p,key);
            }catch(Problem e){msg=e.getMessage();}
            catch(SocketTimeoutException e){msg="请求超时，请先在服务商处查看是否已扣费";}
            catch(IOException e){msg="连接失败，请检查网络、证书与服务地址";}
            catch(Exception e){msg="未能解析结果，请核对模型及接口协议";}
            if(cancelled)msg="已停止等待，服务商仍可能计费";
            if(msg!=null)try{result.put("error",msg);}catch(Exception ignored){}
            synchronized(AiService.this){busy=false;}
            listener.result("aiResult",result.toString());
        });
        return true;
    }
    @JavascriptInterface public void cancel(){
        cancelled=true;
        HttpURLConnection current=connection;
        if(current!=null)new Thread(current::disconnect).start();
    }
    void close(){cancel();worker.shutdown();}
    private byte[] exchange(String endpoint,String token,boolean gemini,byte[] body,String mime,int limit)throws Exception{
        if(cancelled)throw new Problem("已取消");
        HttpURLConnection h=(HttpURLConnection)address(endpoint,false).openConnection();
        connection=h;
        try{
            h.setInstanceFollowRedirects(false);h.setUseCaches(false);
            h.setConnectTimeout(18000);h.setReadTimeout(body==null?35000:200000);
            if(token!=null)h.setRequestProperty(gemini?"x-goog-api-key":"Authorization",gemini?token:"Bearer "+token);
            if(body!=null){
                h.setRequestMethod("POST");h.setDoOutput(true);h.setFixedLengthStreamingMode(body.length);
                h.setRequestProperty("Content-Type",mime);
                try(OutputStream out=h.getOutputStream()){out.write(body);}
            }
            int status=h.getResponseCode();
            if(status<200||status>=300){
                String hint=switch(status){
                    case 401,403 -> "检查 Key 和模型授权";
                    case 404,405 -> "请核对基础地址及接口路径，部分中转不提供模型列表";
                    case 413 -> "图片过大，请减少图片数量";
                    case 429 -> "额度不足或请求过于频繁";
                    case 400,422 -> "当前模型可能不支持此输入、尺寸或画质设置";
                    default -> status<400?"不跟随重定向，请填写最终地址":"服务暂时不可用";
                };
                throw new Problem("HTTP "+status+" · "+hint);
            }
            try(InputStream in=h.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
                byte[] buf=new byte[16384];int n;
                while((n=in.read(buf))!=-1){
                    if(out.size()+n>limit)throw new Problem("响应过大，请降低图片分辨率");
                    out.write(buf,0,n);
                }
                return out.toByteArray();
            }
        }finally{connection=null;h.disconnect();}
    }
    private JSONObject json(String url,String key,boolean gemini,JSONObject obj)throws Exception{
        byte[] data=exchange(url,key,gemini,obj==null?null:bytes(obj.toString()),"application/json; charset=utf-8",16*MB);
        return new JSONObject(new String(data,StandardCharsets.UTF_8));
    }
    private byte[] input(String id)throws Exception{
        if(!id.matches(PHOTO))throw new Problem("图片标识无效");
        File file=new File(photos,id);
        if(!file.isFile())throw new Problem("参考图缺失，请重新选择");
        BitmapFactory.Options opt=new BitmapFactory.Options();opt.inJustDecodeBounds=true;
        BitmapFactory.decodeFile(file.getPath(),opt);
        opt.inSampleSize=Math.max(1,Math.max(opt.outHeight,opt.outWidth)/920);opt.inJustDecodeBounds=false;
        Bitmap bitmap=BitmapFactory.decodeFile(file.getPath(),opt);
        if(bitmap==null)throw new Problem("参考图无法读取");
        ByteArrayOutputStream out=new ByteArrayOutputStream();
        bitmap.compress(Bitmap.CompressFormat.JPEG,85,out);bitmap.recycle();
        return out.toByteArray();
    }
    private JSONObject imagesApi(String url,String token,JSONObject job,JSONObject p)throws Exception{
        JSONArray files=job.getJSONArray("files");
        JSONObject args=new JSONObject().put("model",p.getString("image")).put("prompt",job.getString("prompt"));
        if(!p.optString("quality").isEmpty())args.put("quality",p.getString("quality")).put("size",job.optBoolean("cover")?"1024x1024":"1024x1536");
        if(files.length()==0)return json(url+"/images/generations",token,false,args);
        String boundary="Yijian"+UUID.randomUUID().toString().replace("-","");
        ByteArrayOutputStream multipart=new ByteArrayOutputStream();
        Iterator<String> names=args.keys();
        while(names.hasNext()){
            String k=names.next();
            multipart.write(bytes("--"+boundary+"\r\nContent-Disposition: form-data; name=\""+k+"\"\r\n\r\n"+args.getString(k)+"\r\n"));
        }
        for(int i=0;i<files.length();i++){
            String field=files.length()>1?"image[]":"image";
            multipart.write(bytes("--"+boundary+"\r\nContent-Disposition: form-data; name=\""+field+"\"; filename=\"ref"+i+".jpg\"\r\nContent-Type: image/jpeg\r\n\r\n"));
            multipart.write(input(files.getString(i)));multipart.write(bytes("\r\n"));
        }
        multipart.write(bytes("--"+boundary+"--\r\n"));
        byte[] response=exchange(url+"/images/edits",token,false,multipart.toByteArray(),"multipart/form-data; boundary="+boundary,16*MB);
        return new JSONObject(new String(response,StandardCharsets.UTF_8));
    }
    private JSONObject perform(JSONObject job,JSONObject p,String key)throws Exception{
        String url=p.getString("url"),type=p.getString("type"),role=job.getString("role");
        boolean gemini=type.equals("gemini"),image=role.equals("image")||role.equals("cover"),cover=job.optBoolean("cover");
        if(role.equals("list")){
            JSONObject resp=json(url+"/models",key,gemini,null);
            JSONArray data=resp.getJSONArray(gemini?"models":"data"),names=new JSONArray();
            for(int i=0;i<Math.min(1000,data.length());i++){
                String name=data.getJSONObject(i).optString(gemini?"name":"id","");
                if(!name.isEmpty())names.put(name.replaceFirst("^models/",""));
            }
            return new JSONObject().put("models",names);
        }
        JSONArray files=job.getJSONArray("files");
        if(files.length()>10||job.getString("prompt").length()>50000)throw new Problem("提交内容过多，请精简后再试");
        if(image&&type.equals("openai")){
            JSONObject result=imagesApi(url,key,job,p).getJSONArray("data").getJSONObject(0);
            String encoded=result.optString("b64_json","");
            return picture(encoded.isEmpty()?result.optString("url"):encoded,cover);
        }
        JSONArray parts=new JSONArray();
        JSONObject prompt=new JSONObject().put("text",job.getString("prompt"));
        if(!gemini)prompt.put("type","text");
        parts.put(prompt);
        for(int i=0;i<files.length();i++){
            String data=b64(input(files.getString(i)));
            if(gemini)parts.put(new JSONObject().put("inlineData",new JSONObject().put("mimeType","image/jpeg").put("data",data)));
            else parts.put(new JSONObject().put("type","image_url").put("image_url",new JSONObject().put("url","data:image/jpeg;base64,"+data)));
        }
        JSONObject body=new JSONObject(),message=new JSONObject().put("role","user");
        String model=p.getString(groupFor(role));
        StringBuilder text=new StringBuilder();
        if(gemini){
            if(!model.matches("[a-zA-Z0-9._-]+"))throw new Problem("Gemini 请填写短模型名称");
            body.put("contents",new JSONArray().put(message.put("parts",parts)));
            if(image)body.put("generationConfig",new JSONObject().put("responseModalities",new JSONArray().put("TEXT").put("IMAGE")));
            JSONObject resp=json(url+"/models/"+model+":generateContent",key,true,body);
            JSONArray blocks=resp.getJSONArray("candidates").getJSONObject(0).getJSONObject("content").getJSONArray("parts");
            for(int i=0;i<blocks.length();i++){
                JSONObject block=blocks.getJSONObject(i);
                if(image&&block.has("inlineData"))return picture(block.getJSONObject("inlineData").getString("data"),cover);
                text.append(block.optString("text",""));
            }
        }else{
            message.put("content",files.length()==0?job.getString("prompt"):parts);
            body.put("model",model).put("messages",new JSONArray().put(message)).put("stream",false);
            JSONObject msg=json(url+"/chat/completions",key,false,body).getJSONArray("choices").getJSONObject(0).getJSONObject("message");
            Object content=image&&msg.has("images")?msg.get("images"):msg.get("content");
            if(content instanceof JSONArray blocks){
                for(int i=0;i<blocks.length();i++){
                    JSONObject block=blocks.getJSONObject(i);
                    if(image&&block.has("image_url")){
                        Object link=block.get("image_url");
                        return picture(link instanceof JSONObject ob?ob.getString("url"):link.toString(),cover);
                    }
                    text.append(block.optString("text",""));
                }
            }else text.append(content.toString());
        }
        if(image){
            Matcher match=Pattern.compile("(?:data:image/[^;,]+;base64,|https://)[^\\s)\"<>]+").matcher(text);
            if(match.find())return picture(match.group(),cover);
            throw new Problem("接口未返回图片，请选择支持生图的模型和协议");
        }
        if(text.length()>100000)throw new Problem("文字响应过长");
        return new JSONObject().put("text",text.toString());
    }
    private Bitmap centerCover(Bitmap src)throws Problem{
        int w=src.getWidth(),h=src.getHeight();
        int left=w,top=h,right=-1,bottom=-1;
        int[] row=new int[w];
        for(int y=0;y<h;y++){
            src.getPixels(row,0,w,0,y,w,1);
            for(int x=0;x<w;x++){
                int c=row[x];
                if(Color.alpha(c)<20||Math.min(Color.red(c),Math.min(Color.green(c),Color.blue(c)))>=247)continue;
                left=Math.min(left,x);right=Math.max(right,x);
                top=Math.min(top,y);bottom=Math.max(bottom,y);
            }
        }
        if(right<=left||bottom<=top){src.recycle();throw new Problem("白底图没有清晰主体，请重试");}
        Bitmap square=Bitmap.createBitmap(1024,1024,Bitmap.Config.ARGB_8888);
        Canvas canvas=new Canvas(square);
        canvas.drawColor(Color.WHITE);
        float scale=880f/Math.max(right-left+1,bottom-top+1);
        float cx=(left+right+1)*.5f,cy=(top+bottom+1)*.5f;
        canvas.translate(512,512);
        canvas.scale(scale,scale);
        canvas.clipRect(left-cx,top-cy,right+1-cx,bottom+1-cy);
        canvas.drawBitmap(src,-cx,-cy,new Paint(Paint.FILTER_BITMAP_FLAG));
        src.recycle();
        return square;
    }
    private JSONObject picture(String value,boolean cover)throws Exception{
        if(value.isEmpty())throw new Problem("未收到图片");
        byte[] data;
        if(value.startsWith("https://"))data=exchange(value,null,false,null,null,12*MB);
        else data=Base64.decode(value.startsWith("data:")?value.substring(value.indexOf(',')+1):value,Base64.DEFAULT);
        BitmapFactory.Options opts=new BitmapFactory.Options();opts.inJustDecodeBounds=true;
        BitmapFactory.decodeByteArray(data,0,data.length,opts);
        if(opts.outHeight<1||opts.outWidth<1||Math.max(opts.outHeight,opts.outWidth)>8192)throw new Problem("图片无效或分辨率过大");
        opts.inSampleSize=1;
        while(Math.max(opts.outHeight,opts.outWidth)/opts.inSampleSize>2600)opts.inSampleSize*=2;
        opts.inJustDecodeBounds=false;
        Bitmap result=BitmapFactory.decodeByteArray(data,0,data.length,opts);
        if(result==null)throw new Problem("无法读取生成图");
        if(cover)result=centerCover(result);
        String id=UUID.randomUUID()+".jpg";
        File file=new File(photos,id);
        try(OutputStream out=new FileOutputStream(file)){
            if(!result.compress(Bitmap.CompressFormat.JPEG,94,out))throw new Problem("图片保存失败");
        }finally{result.recycle();}
        return new JSONObject().put("photo",id);
    }
}
