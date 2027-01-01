package cn.yijian.closet;
import android.app.*;
import android.os.*;
import android.content.*;
import android.net.Uri;
import android.graphics.*;
import android.view.*;
import android.webkit.WebView;
import java.io.*;
import java.util.concurrent.*;
import org.json.*;

public class Checks extends Instrumentation {
    MainActivity activity;
    WebView web;
    String original;
    File dir;
    @Override public void onCreate(Bundle args){start();}
    private void report(String line){
        Bundle msg=new Bundle(); msg.putString("stream",line+"\n"); sendStatus(0,msg);
    }
    private String eval(String code)throws Exception{
        ArrayBlockingQueue<String> result=new ArrayBlockingQueue<>(1);
        runOnMainSync(()->web.evaluateJavascript(code,result::offer));
        String r=result.poll(20,TimeUnit.SECONDS);
        if(r==null)throw new Exception("Timeout: "+code);
        return r;
    }
    private void waitFor(String code)throws Exception{
        for(int i=0;i<70;i++){
            if(eval("!!("+code+")").equals("true"))return;
            Thread.sleep(180);
        }
        throw new Exception("Missing: "+code+" / "+eval("document.body.innerText.slice(-270)"));
    }
    private void run(String code)throws Exception{
        String r=eval("(()=>{try{"+code+";return 1}catch(e){return e.message}})()");
        if(!r.equals("1"))throw new Exception(code+": "+r);
    }
    private void photo(boolean chart)throws Exception{
        File f=new File(dir,chart?"chart.jpg":"shirt.jpg");
        Bitmap bitmap=Bitmap.createBitmap(1250,540,Bitmap.Config.ARGB_8888);
        Canvas c=new Canvas(bitmap);
        c.drawColor(Color.WHITE);
        Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setTextSize(55);p.setColor(Color.BLACK);
        if(chart){
            String[][] cells={{"尺码","衣长","胸围","肩宽","袖长"},{"M","70","108","47","22"},{"L","74","114","49","23"}};
            for(int i=0;i<3;i++)for(int j=0;j<5;j++)c.drawText(cells[i][j],60+j*240,105+i*150,p);
        }else{
            p.setColor(Color.rgb(72,94,158));c.drawRect(460,45,790,500,p);c.drawRect(350,45,900,215,p);
            p.setColor(Color.WHITE);c.drawCircle(625,35,50,p);
        }
        try(FileOutputStream out=new FileOutputStream(f)){bitmap.compress(Bitmap.CompressFormat.JPEG,95,out);}
    }
    private void deliver(int action,File f){
        runOnMainSync(()->activity.onActivityResult(action,Activity.RESULT_OK,new Intent().setData(Uri.fromFile(f))));
    }
    private void shot(String name)throws Exception{
        Thread.sleep(600);
        Bitmap bmp=getUiAutomation().takeScreenshot();
        try(FileOutputStream f=new FileOutputStream(new File(dir,name+".png"))){
            bmp.compress(Bitmap.CompressFormat.PNG,100,f);
        }
        bmp.recycle();
    }
    private void setup()throws Exception{
        waitFor("window.Closet && window.Ai && document.querySelector('.catalog')");
        run("window.q=s=>document.querySelector(s);window.go=k=>{const b=q('[data-go=\"'+k+'\"]');if(!b)throw Error(k);b.click()};window.set=(k,v)=>{const x=q('[data-field=\"'+k+'\"]');x.value=v;x.dispatchEvent(new Event('input',{bubbles:true}))};window.db=()=>JSON.parse(Closet.load())");
        run("window.dockOK=()=>{const rect=e=>e.getBoundingClientRect(),bar=rect(q('nav')),parts=Array.from(q('#dock').children).filter(e=>!e.hidden).map(rect);return bar.bottom<=innerHeight-5&&bar.left>=9&&q('nav').scrollWidth<=q('nav').clientWidth&&parts.every((r,i)=>!i||parts[i-1].bottom+4<r.top)};window.marker=q('.indicator');window.tab=i=>document.querySelectorAll('nav .destinations button')[i].click()");
    }
    private void hold(String selector)throws Exception{
        Thread.sleep(350);
        int[] offset=new int[2];
        runOnMainSync(()->web.getLocationOnScreen(offset));
        JSONArray point=new JSONArray(eval("(()=>{const r=q('"+selector+"').getBoundingClientRect();return [(r.left+r.width/2)*devicePixelRatio,(r.top+r.height/2)*devicePixelRatio]})()"));
        float x=offset[0]+(float)point.getDouble(0), y=offset[1]+(float)point.getDouble(1);
        long start=SystemClock.uptimeMillis();
        for(int action:new int[]{MotionEvent.ACTION_DOWN,MotionEvent.ACTION_UP}){
            MotionEvent e=MotionEvent.obtain(start,SystemClock.uptimeMillis(),action,x,y,0);
            e.setSource(InputDevice.SOURCE_TOUCHSCREEN);sendPointerSync(e);e.recycle();
            if(action==MotionEvent.ACTION_DOWN)Thread.sleep(900);
        }
        waitFor(selector.startsWith("#items")?"q('nav.selecting') && !q('#popup')":"q('[data-go=confirm]') && q('#modal').hidden");
    }
    private void migration()throws Exception{
        SharedPreferences prefs=activity.getSharedPreferences("ai-config",Context.MODE_PRIVATE);
        run("window.cfg=()=>JSON.parse(Ai.settings());go('nav:4');go('services');go('provider:image:');set('serviceName','原服务');set('url','http://127.0.0.1:18317/v1');q('#secret').value='test-local';set('image','photo');go('saveService')");
        JSONObject c=new JSONObject(prefs.getString("config","{}"));
        JSONObject first=c.getJSONArray("list").getJSONObject(0);
        String id=first.getString("id");
        first.remove("role");first.put("vision","reader").put("stylist","stylist");
        c.remove("schema");c.put("limit",1);
        c.getJSONObject("routes").put("vision",id).put("stylist",id);
        prefs.edit().putString("config",c.toString()).putInt("2026-12",12).commit();
        waitFor("cfg().list.length===3 && new Set(Object.values(cfg().routes)).size===2 && !('used' in cfg()) && !('limit' in cfg())");
        if(prefs.contains("2026-12"))throw new Exception("Legacy data");
        run("go('services');go('provider:vision:'+cfg().routes.vision);go('test')");
        waitFor("q('#status')?.innerText.includes('已获取模型列表')");
        run("go('services');window.dropAll=()=>{for(let i=0;i<6&&cfg().list.length;i++){const role=cfg().list[0].role;document.querySelectorAll('.serviceRow')[role==='image'?0:1].click();go('deleteProvider');go('confirm')}};dropAll()");
        waitFor("!cfg().list.length && !Object.keys(cfg().routes).length");
        report("PASS 0.2.0 shared profile migration, working encrypted key, historical counter removal");

        // Seed real encrypted keys, then recreate the previous five independent roles on disk.
        String[] roles={"cover","chart","stylist","vision","image"};
        JSONObject routes=new JSONObject();
        for(String role:roles){
            String group=role.equals("cover")||role.equals("image")?"image":"vision";
            run("if(Ai.change(JSON.stringify({op:'save',id:'saved"+role+"',role:'"+group+"',name:'"+role+"',type:'openai',url:'http://127.0.0.1:18317/v1',"+group+":'"+role+"-model'}),'test-local'))throw Error('seed')");
            routes.put(role,"saved"+role);
        }
        c=new JSONObject(prefs.getString("config","{}"));
        JSONArray list=c.getJSONArray("list");
        for(int i=0;i<roles.length;i++){
            JSONObject profile=list.getJSONObject(i);
            Object model=profile.remove(profile.getString("role"));
            profile.put("role",roles[i]).put(roles[i],model);
        }
        c.put("schema",2).put("routes",routes);
        prefs.edit().putString("config",c.toString()).commit();
        waitFor("cfg().schema===3 && cfg().list.length===5 && Object.keys(cfg().routes).length===2 && cfg().routes.image==='savedimage' && cfg().routes.vision==='savedvision'");
        waitFor("cfg().list[0].image==='cover-model' && cfg().list[1].vision==='chart-model' && cfg().list[2].vision==='stylist-model'");
        run("go('services');go('provider:image:savedimage');go('disable')");
        waitFor("!cfg().routes.image && cfg().routes.vision==='savedvision'");
        c.put("routes",new JSONObject().put("cover","savedcover").put("chart","savedchart").put("stylist","savedstylist"));
        prefs.edit().putString("config",c.toString()).commit();
        waitFor("cfg().routes.image==='savedcover' && cfg().routes.vision==='savedchart'");
        run("go('services');go('provider:image:savedcover');go('test')");
        waitFor("q('#status')?.innerText.includes('已获取模型列表')");
        run("go('services');dropAll()");
        waitFor("!cfg().list.length && !Object.keys(cfg().routes).length");
        report("PASS 0.2.1 five profiles to two groups, priority, fallback, key reuse, disable and delete");
    }
    @Override public void onStart(){
        Bundle finalMsg=new Bundle();int result=Activity.RESULT_CANCELED;
        try{
            activity=(MainActivity)startActivitySync(new Intent(getTargetContext(),MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            dir=new File(activity.getExternalFilesDir(null),"checks");dir.mkdirs();
            runOnMainSync(()->web=(WebView)((ViewGroup)((ViewGroup)activity.findViewById(android.R.id.content)).getChildAt(0)).getChildAt(0));
            setup();

            original=activity.new Bridge().load();
            waitFor("dockOK() && Array.from(document.querySelectorAll('.destinations button'),e=>e.innerText).join(',')==='衣橱,画廊,智能试衣,模特,我的'");
            for(int target:new int[]{4,1,3,2,0}){
                run("tab("+target+")");
                waitFor("dockOK() && q('.indicator')===marker && q('nav [aria-current]').dataset.go==='nav:"+target+"' && Math.abs(marker.getBoundingClientRect().left-q('nav [aria-current]').getBoundingClientRect().left)<1");
                if(target==3){
                    run("q('main').scrollTop=10000");
                    waitFor("q('[data-go=saveBody]').getBoundingClientRect().bottom<q('#dock').getBoundingClientRect().top");
                }
            }
            run("tab(4);tab(2);tab(1);tab(0);tab(3);tab(2)");
            waitFor("q('nav [aria-current]').innerText==='智能试衣' && Math.abs(marker.getBoundingClientRect().left-q('nav [aria-current]').getBoundingClientRect().left)<1 && dockOK()");
            run("tab(0)");
            report("PASS persistent navigation, five labels, slider position, rapid switching and model save clearance");
            waitFor("db().items.length===9 && db().look.parts[2]");
            run("go('nav:2');go('clear');go('addTo');go('new');go('kind:1');set('name','针织毛衣');go('saveItem');go('addTo');go('select:'+db().items[2].id);go('close');go('dress');go('reverseTops');go('close')");
            waitFor("db().look.parts[0].id===db().items[2].id && db().look.parts[1].id===db().items[0].id");
            run("go('nav:0');go('edit:'+db().items[0].id);go('delete');go('confirm')");
            waitFor("db().items.length===9 && db().look.parts[0].id===db().items[1].id && !db().look.parts[1]");
            report("PASS two long-sleeved garments, inner/outer swap and deletion");
            run("go('new');go('kind:6');go('bagType:1');set('name','棕色斜挎包');set('d.包高',24)");
            shot("bag");
            run("go('saveItem');go('wear:'+db().items[0].id)");
            waitFor("db().look.parts[5].id===db().items[0].id && db().items[0].bagType==='斜挎包' && db().items[0].sizes[0].values.包高===24");
            run("go('nav:0');go('cat:6')");
            waitFor("q('#items .card strong').innerText==='棕色斜挎包' && q('.tabs').scrollWidth<=q('.tabs').clientWidth");
            run("go('edit:'+db().items[0].id);go('delete');go('confirm');go('cat:-1')");
            report("PASS crossbody bag creation, measurements and separate slot");
            shot("closet");
            run("go('nav:4')");
            waitFor("Array.from(document.querySelectorAll('main .panel .menu'),b=>b.dataset.go).join(',')==='backup,restore' && q('main .account').dataset.go==='services'");
            report("PASS account menu: services, backup, restore");
            shot("mine");
            migration();
            waitFor("document.querySelectorAll('.serviceRow').length===2 && q('#modal').innerText.includes('图像生成') && q('#modal').innerText.includes('识别与推荐') && !q('[data-go=preset]') && !q('[data-field=limit]')");
            shot("services");
            run("window.configure=(role,path,model)=>{go('provider:'+role+':');set('url','http://127.0.0.1:18317/'+path);q('#secret').value='test-'+role;set(role,model);go('saveService')};go('provider:image:')");
            waitFor("q('#secret').type==='text' && !q('#secret').value && !q('[data-field=url]').value && !q('[data-field=image]').value");
            shot("editAPI");
            run("set('serviceName','试衣测试');set('url','http://127.0.0.1:18317/v1');q('#secret').value='test-local';go('test')");
            waitFor("q('#status')?.innerText.includes('已获取模型列表')");
            run("go('models:image');go('modelId:0');go('saveService');configure('vision','read','reader')");
            waitFor("cfg().list.length===2 && new Set(Object.values(cfg().routes)).size===2 && !Ai.settings().includes('test-local')");
            shot("configured");
            run("go('provider:vision:'+cfg().routes.vision)");
            shot("visionAPI");
            run("go('services');go('provider:image:'+cfg().routes.image);set('url','https://different.invalid/v1');go('saveService')");
            waitFor("cfg().list[0].url.includes('127.0.0.1') && q('#toast').innerText.includes('请填写 Key')");
            run("go('services');window.newImage=()=>{go('provider:image:'+cfg().routes.image);const x=q('#profileChoice');x.value='';x.dispatchEvent(new Event('change',{bubbles:true}))};newImage();set('serviceName','Gemini');set('url','http://127.0.0.1:18317/gem');q('#protocol').value='gemini';q('#secret').value='test-gem';set('image','picture');go('test')");
            waitFor("q('#status')?.innerText.includes('已获取模型列表')");
            run("go('saveService');newImage();set('serviceName','聊天生图');set('url','http://127.0.0.1:18317/v1');q('#protocol').value='chat';q('#secret').value='test-local';set('image','photo');go('saveService')");
            waitFor("cfg().list.length===4 && cfg().routes.image===cfg().list[3].id");
            report("PASS independent service configuration, ordinary text input, two model-list formats, key redaction, endpoint binding");
            run("go('provider:image:'+cfg().routes.image);const select=q('#profileChoice');select.value=cfg().list[0].id;select.dispatchEvent(new Event('change',{bubbles:true}));go('saveService');go('close');go('nav:0');go('new')");
            photo(false);
            IntentFilter picker=new IntentFilter(android.provider.MediaStore.ACTION_PICK_IMAGES);
            picker.addDataType("image/*");
            ActivityMonitor frontPicker=addMonitor(picker,new ActivityResult(Activity.RESULT_OK,new Intent().setData(Uri.fromFile(new File(dir,"shirt.jpg")))),true);
            run("go('picture:0');go('album:0')");
            waitFor("q('.pics img')");
            removeMonitor(frontPicker);
            waitFor("q('.photoTools').getBoundingClientRect().top-q('.pics').getBoundingClientRect().bottom>=15");
            shot("add");
            run("go('vision')");
            waitFor("!q('#popup details') && !q('#popup p').innerText && q('#popup .miniRef img') && q('#popup').innerText.includes('单品图 1')");
            shot("identify");
            run("go('confirm')");
            waitFor("q('[data-go=accept]')");
            shot("review");
            run("go('accept')");
            waitFor("q('#task time') && q('#modal').hidden");
            run("go('nav:2')");
            waitFor("dockOK() && q('#dock .generate') && q('#task time')");
            shot("coverprogress");
            run("go('nav:0')");
            waitFor("db().items[0].cover && db().items[0].cover!==db().items[0].images[0]");
            waitFor("db().items[0].name==='靛蓝圆领短袖' && q('#items .product')?.src.endsWith(db().items[0].cover)");
            shot("white");
            run("go('edit:'+db().items[0].id);go('makeCover')");
            waitFor("q('#popup').innerText.includes('photo') && q('#popup').innerText.includes('确认单品白底图')");
            run("go('confirm')");
            waitFor("!q('#popup') && q('#task time')");
            run("window.location.reload()");
            Thread.sleep(1500);setup();
            run("window.cfg=()=>JSON.parse(Ai.settings())");
            waitFor("q('#task').innerText.includes('白底图已生成')");
            report("PASS WebView reload during active cover task");
            run("go('dismissTask')");
            JSONObject item=new JSONObject(activity.new Bridge().load()).getJSONArray("items").getJSONObject(0);
            File coverFile=new File(new File(activity.getFilesDir(),"photos"),item.getString("cover"));
            Bitmap coverBmp=BitmapFactory.decodeFile(coverFile.getPath());
            if(coverBmp.getWidth()!=1024||coverBmp.getHeight()!=1024||Color.red(coverBmp.getPixel(0,0))<248||Color.red(coverBmp.getPixel(512,512))>150)throw new Exception("White cover pixels");
            coverBmp.recycle();
            report("PASS shared image API for automatic and manual cover, 1024 square, white margin and centered subject");
            run("go('edit:'+db().items[0].id);go('picture:0');go('popClose')");
            photo(true);
            waitFor("q('.pics img') && !q('#popup')");
            ActivityMonitor chartPicker=addMonitor(picker,new ActivityResult(Activity.RESULT_OK,new Intent().setData(Uri.fromFile(new File(dir,"chart.jpg")))),true);
            run("go('chart')");
            waitFor("q('[data-go=confirm]')");
            removeMonitor(chartPicker);
            run("go('confirm')");
            waitFor("q('[data-go=accept]')");
            run("go('accept');go('saveItem')");
            waitFor("db().items[0].sizes[1]?.values.衣长===75");
            report("PASS garment recognition and size table review");
            ActivityMonitor refPicker=addMonitor(picker,new ActivityResult(Activity.RESULT_OK,new Intent().setData(Uri.fromFile(new File(dir,"shirt.jpg")))),true);
            run("go('nav:3');go('gender:1')");
            waitFor("document.querySelectorAll('[data-go=saveBody]').length===1 && !q('.heading button') && db().body.gender!==1");
            shot("gender");
            run("set('p.height',182);set('p.leg',86);go('reference');go('album:5')");
            waitFor("q('.modelBanner img')");
            removeMonitor(refPicker);
            run("go('saveBody');go('nav:2');go('recommend');go('confirm')");
            waitFor("db().look.title==='蓝色休闲装' && db().body.gender===1");
            report("PASS model reference and recommendation from wardrobe");
            for(int i=0;i<3;i++){
                run("go('nav:2');go('services');go('provider:image:'+cfg().routes.image);const select=q('#profileChoice');select.value=cfg().list.filter(p=>p.role==='image')["+i+"].id;select.dispatchEvent(new Event('change',{bubbles:true}));go('saveService');go('close');go('generate')");
                waitFor("document.querySelectorAll('.miniRef').length===2 && document.querySelectorAll('.miniRef img')[1].src.endsWith(db().items[0].cover)");
                if(i==0){
                    run("q('#tryonNote').value='衬衣在内，毛衣在外';q('#tryonNote').dispatchEvent(new Event('input',{bubbles:true}))");
                    shot("notes");
                }
                waitFor("q('#requestPreview').textContent.includes('衬衣在内，毛衣在外') && q('#tryonNote').value==='衬衣在内，毛衣在外'");
                run("go('confirm')");
                if(i==0){
                    waitFor("q('#task time') && !q('#popup')");
                    shot("running");
                    run("go('stopTask')");
                    shot("stop");
                    run("go('popClose')");
                    run("go('nav:0')");
                    shot("browse");
                    getUiAutomation().performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_HOME);
                    Thread.sleep(900);
                    if(activity.hasWindowFocus())throw new Exception("Activity still focused");
                    NotificationManager nm=activity.getSystemService(NotificationManager.class);
                    if(nm.getActiveNotifications().length==0)throw new Exception("Missing running notification");
                    Thread.sleep(6500);
                    if(nm.getActiveNotifications().length==0)throw new Exception("Missing done notification");
                    report("PASS running and completion notifications while away");
                    if(!new JSONArray(ImageTask.status(activity)).getJSONObject(0).has("result"))throw new Exception("No response while backgrounded");
                    getTargetContext().startActivity(new Intent(getTargetContext(),MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_SINGLE_TOP));
                    Thread.sleep(1000);
                    report("PASS foreground service generated image with app on home screen");
                }
                waitFor("q('[data-go=openTask]') && db().looks.length==="+(1+i));
                if(i==0)shot("complete");
                run("go('openTask')");
                waitFor("q('#modal .heroimage img')?.naturalWidth>0");
                if(i==0)shot("tryon");
                run("go('close')");
            }
            report("PASS images/edits multipart, Gemini inlineData, chat image data URL, local gallery");
            waitFor("db().looks.every(l=>l.tryonNote==='衬衣在内，毛衣在外')");
            run("go('services');go('provider:vision:'+cfg().routes.vision);set('vision','invalid');go('saveService');go('close');go('nav:0');go('edit:'+db().items[0].id);set('name','draft');go('vision');go('confirm')");
            waitFor("q('#popup')?.innerText.includes('429') && q('[data-field=name]').value==='draft'");
            run("go('popClose');go('close')");
            report("PASS notes, gender in all three image protocols, HTTP 429 and unsaved draft preservation");
            File zip=new File(dir,"export-v2.zip");
            deliver(12,zip);
            waitFor("q('#toast').innerText.includes('已导出')");
            JSONObject snapshot=new JSONObject(activity.new Bridge().load());
            File photos=new File(activity.getFilesDir(),"photos");
            File garmentPhoto=new File(photos,snapshot.getJSONArray("items").getJSONObject(0).getJSONArray("images").getString(0));
            File galleryPhoto=new File(photos,snapshot.getJSONArray("looks").getJSONObject(0).getString("photo"));
            File modelPhoto=new File(photos,snapshot.getJSONObject("body").getString("reference"));
            if(!garmentPhoto.isFile()||!galleryPhoto.isFile())throw new Exception("Missing source");
            run("go('nav:1')");
            Thread.sleep(3000);
            shot("gallery");
            hold(".gallery .cover");
            run("go('popClose')");
            waitFor("db().looks.length===3 && q('#modal').hidden");
            hold(".gallery .cover");
            run("go('confirm')");
            waitFor("db().looks.length===2 && db().items.length===10");
            run("go('nav:0')");
            hold("#items .plate");
            run("go('allSelect')");
            waitFor("document.querySelectorAll('[aria-pressed=true]').length===9");
            run("go('allSelect')");
            waitFor("q('[data-go=bulkDelete]').disabled");
            run("go('endSelect');go('cat:0')");
            hold("#items .plate");
            run("go('allSelect')");
            waitFor("document.querySelectorAll('[aria-pressed=true]').length===3");
            run("go('endSelect');go('cat:-1')");
            hold("#items .plate");
            run("go('toggle:'+db().items[2].id)");
            waitFor("dockOK() && q('.destinations').hidden && !q('.selectionTools').hidden");
            shot("selection");
            run("go('bulkDelete')");
            shot("delete");
            run("go('popClose')");
            waitFor("db().items.length===10 && document.querySelectorAll('[aria-pressed=true]').length===2");
            run("go('bulkDelete');go('confirm')");
            waitFor("db().items.length===8 && !db().look.parts.some(Boolean) && db().looks.every(l=>!l.parts.some(Boolean))");
            if(coverFile.exists()||garmentPhoto.exists()||galleryPhoto.exists()||!modelPhoto.isFile())throw new Exception("Photo cleanup");
            report("PASS long press, filtered select all, clear, cancel, gallery deletion, batch deletion, photo and reference cleanup");
            deliver(13,zip);
            waitFor("q('[data-go=confirm]')");
            run("go('confirm')");
            Thread.sleep(1700);setup();
            waitFor("db().looks.length===3 && db().body.reference && db().body.height===182 && JSON.parse(Ai.settings()).list.length===4 && q('#items .product')?.naturalWidth===1024 && db().body.gender===1 && db().looks[0].tryonNote");
            run("go('nav:1')");
            waitFor("q('.cover img')?.naturalWidth>0");
            report("PASS gallery backup and restore including reference and persistence");
            run("go('nav:2');go('services');go('provider:image:'+JSON.parse(Ai.settings()).routes.image);const select=q('#profileChoice');select.value=JSON.parse(Ai.settings()).list[0].id;select.dispatchEvent(new Event('change',{bubbles:true}));go('saveService');go('close');go('generate');go('confirm')");
            waitFor("q('#task time')");
            run("go('stopTask');go('confirm')");
            waitFor("q('#task').hidden && db().looks.length===3");
            report("PASS stop waiting without adding a gallery item");
            run("go('nav:0');window.addAccessory=(i,n,field,size,color)=>{go('new');go('kind:'+i);set('name',n);go('color:'+color);set('d.'+field,size);go('saveItem');go('wear:'+db().items[0].id);go('nav:0')};addAccessory(7,'雾蓝棒球帽','帽围',58,'#405d83');addAccessory(8,'皮带腕表','表盘直径',4,'#694737');addAccessory(9,'金色吊坠项链','链长',45,'#ecc974')");
            waitFor("db().look.parts.slice(6).every(p=>p) && db().items[0].sizes[0].values.链长===45 && db().items[2].sizes[0].name==='均码' && q('.tabs').scrollWidth<=q('.tabs').clientWidth");
            shot("accessories");
            run("go('cat:8')");
            waitFor("q('#items .card strong').innerText==='皮带腕表'");
            run("go('nav:2')");
            waitFor("dockOK() && getComputedStyle(q('[data-go=generate]')).backgroundImage.includes('linear-gradient')");
            shot("wearing");
            run("q('main').scrollTop=10000");
            waitFor("q('.options').getBoundingClientRect().bottom < q('.generate').getBoundingClientRect().top");
            shot("tryonBottom");
            report("PASS floating task bar, selection tools, warm try-on action and clearance at end of scroll");
            report("PASS accessory sizing, filtering, simultaneous wear, spacing, minimal vision dialog and cover-based try-on");
            run("go('services');go('provider:vision:'+JSON.parse(Ai.settings()).routes.vision);set('vision','reader');go('saveService');go('close');go('generate');go('confirm');go('nav:0');go('new')");
            ActivityMonitor another=addMonitor(picker,new ActivityResult(Activity.RESULT_OK,new Intent().setData(Uri.fromFile(new File(dir,"shirt.jpg")))),true);
            run("go('picture:0');go('album:0')");
            waitFor("q('.pics img') && q('[data-go=makeCover]')");
            removeMonitor(another);
            run("go('vision');go('confirm')");
            waitFor("q('[data-go=accept]') && q('[data-go=accept]').innerText.includes('保存并生成白底图')");
            run("go('accept');window.jobs=()=>JSON.parse(Closet.imageStatus());window.extra=(n)=>{go('new');photoResult(db().items.find(g=>g.images[0]).images[0]);set('name',n);go('makeCover');go('confirm')};extra('取消示例');extra('失败示例');extra('蓝色短袖');go('queue')");
            waitFor("jobs().length===5 && document.querySelectorAll('#modal .line').length===5 && jobs().filter(t=>t.started).length===1");
            run("go('dequeue:'+jobs()[2].id)");
            waitFor("jobs().length===4 && !q('#modal').innerText.includes('取消示例')");
            shot("queue");
            run("go('close')");
            shot("pending");
            getUiAutomation().performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_HOME);
            Thread.sleep(16000);
            JSONArray jobs=new JSONArray(ImageTask.status(activity));
            if(jobs.length()!=4)throw new Exception("Queue not retained");
            for(int j=0;j<4;j++){
                JSONObject task=jobs.getJSONObject(j);
                if(!task.getJSONObject("result").has(j==2?"error":"photo"))throw new Exception("Wrong outcome "+j);
                if(j>0 && task.getLong("started")<jobs.getJSONObject(j-1).getLong("started"))throw new Exception("Out of order");
            }
            getTargetContext().startActivity(new Intent(getTargetContext(),MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_SINGLE_TOP));
            Thread.sleep(1000);
            waitFor("jobs().length===0 && db().looks.length===4 && db().items[0].cover && db().items[3].cover && !db().items[2].cover && !db().items[1].cover && db().items[0].cover!==db().items[3].cover");
            run("go('queue')");
            shot("outcomes");
            report("PASS background FIFO across try-on and covers, adding, recognizing and queuing while busy, individual cancellation, error isolation, separate result routing");
            run("go('close');go('dismissTask');extra('过期图片');go('edit:'+db().items[0].id);go('picture:0');go('removePhoto:0');go('saveItem')");
            waitFor("!jobs().length && !db().items[0].cover && !db().items[0].images[0]");
            report("PASS stale cover discarded after source removal");
            run("window.topItem=()=>db().items.find(g=>g.id===db().look.parts[0].id);window.prior=topItem().cover;go('edit:'+topItem().id);go('makeCover');go('confirm');extra('同批白底图');go('nav:2');go('generate');go('confirm')");
            waitFor("jobs().length===3");
            waitFor("topItem().cover!==prior && jobs().length===2");
            String oldFile=new JSONArray("["+eval("prior")+"]").getString(0);
            if(!new File(photos,oldFile).exists())throw new Exception("Queued reference removed");
            waitFor("jobs().length===1");
            waitFor("jobs().length===0 && db().looks.length===5");
            if(new File(photos,oldFile).exists())throw new Exception("Unused reference retained");
            report("PASS queued try-on uses the confirmed cover during regeneration, then releases it");
            finalMsg.putString("stream","CHECKS PASSED");result=Activity.RESULT_OK;
        }catch(Throwable t){
            finalMsg.putString("stream","FAILED "+android.util.Log.getStackTraceString(t));
        }finally{
            if(original!=null)activity.new Bridge().save(original);
            finish(result,finalMsg);
        }
    }
}
