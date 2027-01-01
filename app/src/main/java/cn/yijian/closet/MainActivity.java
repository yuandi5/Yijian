package cn.yijian.closet;

import android.app.*;
import android.content.*;
import android.content.pm.ApplicationInfo;
import android.graphics.*;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import android.util.AtomicFile;
import android.util.Log;
import android.webkit.*;
import android.view.View;
import android.widget.Toast;
import androidx.core.content.FileProvider;
import org.json.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import java.util.zip.*;

public class MainActivity extends Activity {
    private static final int PHOTO=10, CAMERA=11, BACKUP=12, RESTORE=13;
    private static final String HOME="https://closet.local/";
    private static final String PHOTO_ID="[a-f0-9-]{36}\\.jpg";
    private final ExecutorService files=Executors.newSingleThreadExecutor();
    private WebView page;
    private AiService ai;
    private String exportId;
    private AtomicFile data;
    private File photos, capture, staging;
    private String pending;
    private final Object lock=new Object();

    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        photos=new File(getFilesDir(),"photos"); photos.mkdirs();
        capture=new File(getCacheDir(),"camera/image.jpg"); capture.getParentFile().mkdirs();
        staging=new File(getCacheDir(),"restore"); staging.mkdirs();
        data=new AtomicFile(new File(getFilesDir(),"closet.json"));
        page=new WebView(this);
        android.widget.FrameLayout root=new android.widget.FrameLayout(this);
        root.setBackgroundColor(Color.rgb(249,246,239));
        root.addView(page);
        setContentView(root);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        root.setOnApplyWindowInsetsListener((v,i)->{
            int bottom=i.getSystemWindowInsetBottom();
            if(Build.VERSION.SDK_INT>=30) bottom=i.getInsets(android.view.WindowInsets.Type.ime()|android.view.WindowInsets.Type.systemBars()).bottom;
            v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),bottom);
            return i.consumeSystemWindowInsets();
        });
        page.setBackgroundColor(Color.rgb(249,246,239));
        WebSettings s=page.getSettings();
        s.setJavaScriptEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false);
        s.setDomStorageEnabled(true); s.setBlockNetworkLoads(true);
        if((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE)!=0) WebView.setWebContentsDebuggingEnabled(true);
        page.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onConsoleMessage(ConsoleMessage m){
                if(m.messageLevel()==ConsoleMessage.MessageLevel.ERROR || m.messageLevel()==ConsoleMessage.MessageLevel.WARNING)
                    Log.w("Yijian",m.lineNumber()+" "+m.message());
                return true;
            }
        });
        page.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req){
                String u=req.getUrl().toString();
                try{
                    if(u.startsWith(HOME)){
                        String path=u.substring(HOME.length());
                        if(path.matches(PHOTO_ID)) return new WebResourceResponse("image/jpeg",null,new FileInputStream(new File(photos,path)));
                        if(path.matches("[a-zA-Z0-9_.-]+")){
                            String type=path.endsWith(".woff2")?"font/woff2":path.endsWith(".js")?"text/javascript":path.endsWith(".css")?"text/css":path.endsWith(".html")?"text/html":"application/octet-stream";
                            return new WebResourceResponse(type,"utf-8",getAssets().open(path));
                        }
                    }
                }catch(IOException ignored){}
                return new WebResourceResponse("text/plain","utf-8",null);
            }
        });
        ai=new AiService(this,photos,this::deliver);
        page.addJavascriptInterface(ai,"Ai");
        page.addJavascriptInterface(new Bridge(),"Closet");
        page.loadUrl(HOME+"index.html");
        if(Build.VERSION.SDK_INT>=33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0,this::goBack);
    }
    private void goBack(){page.evaluateJavascript("window.back?.()",null);}
    @Override public void onBackPressed(){goBack();}
    @Override protected void onDestroy(){ai.close(); page.destroy(); files.shutdown(); super.onDestroy();}
    private void deliver(String method,String message){
        runOnUiThread(()->{if(!isDestroyed())page.evaluateJavascript("window."+method+"("+JSONObject.quote(message)+")",null);});
    }
    private void error(String msg){deliver("nativeError",msg);}
    private void choose(Intent i,int code){
        runOnUiThread(()->{try{startActivityForResult(i,code);}catch(Exception e){error("设备未提供此功能，请换一种方式");}});
    }
    private void choosePhoto(){
        runOnUiThread(()->{
            // Android 13+ and devices with a backported system photo picker.
            if(Build.VERSION.SDK_INT>=30){
                try{
                    startActivityForResult(new Intent(MediaStore.ACTION_PICK_IMAGES).setType("image/*"),PHOTO);
                    return;
                }catch(ActivityNotFoundException | SecurityException ignored){}
            }
            try{
                startActivityForResult(new Intent(Intent.ACTION_PICK)
                    .setDataAndType(MediaStore.Images.Media.EXTERNAL_CONTENT_URI,"image/*"),PHOTO);
            }catch(ActivityNotFoundException | SecurityException ignored){
                choose(new Intent(Intent.ACTION_GET_CONTENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE),PHOTO);
            }
        });
    }
    private String readState(){
        synchronized(lock){
            try{return new String(data.readFully(),StandardCharsets.UTF_8);}
            catch(FileNotFoundException e){return "";}
            catch(IOException e){return "invalid";}
        }
    }
    private boolean writeState(String raw){
        synchronized(lock){
            FileOutputStream f=null;
            try{f=data.startWrite();f.write(raw.getBytes(StandardCharsets.UTF_8));data.finishWrite(f);return true;}
            catch(IOException e){data.failWrite(f);return false;}
        }
    }
    public class Bridge {
        @JavascriptInterface public void tabFeedback(){
            page.post(()->page.performHapticFeedback(Build.VERSION.SDK_INT>=34
                ? android.view.HapticFeedbackConstants.SEGMENT_TICK
                : android.view.HapticFeedbackConstants.CLOCK_TICK));
        }
        @JavascriptInterface public String startImage(String request,String context){
            String error=ImageTask.launch(MainActivity.this,request,context);
            if(error.isEmpty()&&Build.VERSION.SDK_INT>=33)runOnUiThread(()->{
                String permission=android.Manifest.permission.POST_NOTIFICATIONS;
                SharedPreferences pref=getSharedPreferences("notifications",MODE_PRIVATE);
                if(!isDestroyed()&&!pref.getBoolean("asked",false)&&checkSelfPermission(permission)!=android.content.pm.PackageManager.PERMISSION_GRANTED){
                    pref.edit().putBoolean("asked",true).apply();
                    requestPermissions(new String[]{permission},42);
                }
            });
            return error;
        }
        @JavascriptInterface public String imageStatus(){return ImageTask.status(MainActivity.this);}
        @JavascriptInterface public void stopImage(String id){removeTask(id,false,false);}
        @JavascriptInterface public void dequeueImage(String id){removeTask(id,false,true);}
        @JavascriptInterface public void imageRead(String id){removeTask(id,true,false);}
        private void removeTask(String id,boolean completed,boolean waitingOnly){
            synchronized(lock){
                Set<String> candidates=ImageTask.remove(MainActivity.this,id,completed,waitingOnly);
                if(candidates.isEmpty())return;
                try{
                    candidates.removeAll(usedImages(readState()));
                    for(String photo:candidates)if(photo.matches(PHOTO_ID))new File(photos,photo).delete();
                }catch(Exception ignored){}
            }
        }
        @JavascriptInterface public String load(){return readState();}
        @JavascriptInterface public boolean save(String raw){return writeState(raw);}
        @JavascriptInterface public boolean saveWithCleanup(String raw){
            synchronized(lock){
                Set<String> removed;
                try{
                    String previous=readState();
                    removed=usedImages(previous);
                    removed.removeAll(usedImages(raw));
                    if(!removed.isEmpty())ImageTask.retainCovers(MainActivity.this,removed,previous,raw);
                }catch(Exception e){return false;}
                if(!writeState(raw))return false;
                // Only remove unreferenced copies inside this app, after committing the new wardrobe.
                for(String id:removed){
                    File file=new File(photos,id);
                    if(file.exists()&&!file.delete())Log.w("Yijian","Could not remove unused photo");
                }
                return true;
            }
        }
        @JavascriptInterface public void exit(){runOnUiThread(()->moveTaskToBack(true));}
        @JavascriptInterface public void restart(){runOnUiThread(()->page.reload());}
        @JavascriptInterface public void link(String url){
            runOnUiThread(()->{
                try{if(url.matches("https?://.+"))startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url)));}
                catch(Exception e){error("无法打开链接");}
            });
        }
        @JavascriptInterface public void pick(boolean camera){
            if(!camera){
                choosePhoto();
                return;
            }
            Uri out=FileProvider.getUriForFile(MainActivity.this,getPackageName()+".camera",capture);
            choose(new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT,out)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION),CAMERA);
        }
        @JavascriptInterface public void exportPhoto(String id){
            if(!id.matches(PHOTO_ID))return;
            exportId=id;
            choose(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("image/jpeg").putExtra(Intent.EXTRA_TITLE,"衣间穿搭.jpg"),14);
        }
        @JavascriptInterface public void backup(){
            choose(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/zip").putExtra(Intent.EXTRA_TITLE,"衣间备份.zip"),BACKUP);
        }
        @JavascriptInterface public void restore(){
            choose(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE),RESTORE);
        }
        @JavascriptInterface public void confirmRestore(){
            files.execute(()->{
                try{
                    if(pending==null)throw new IOException();
                    String before=readState();
                    try(FileOutputStream out=openFileOutput("previous.json",MODE_PRIVATE)){out.write(before.getBytes(StandardCharsets.UTF_8));}
                    for(String id:usedImages(pending)){
                        File dest=new File(photos,id);
                        if(!dest.exists())java.nio.file.Files.copy(new File(staging,id).toPath(),dest.toPath());
                    }
                    if(!writeState(pending))throw new IOException();
                    pending=null; deliver("restored","");
                }catch(Exception e){error("恢复失败，原有数据已保留");}
            });
        }
    }
    private Set<String> usedImages(String raw)throws Exception{
        JSONObject state=new JSONObject(raw);
        if(state.getInt("version")!=1) throw new IOException();
        Set<String> ids=new HashSet<>();
        JSONArray items=state.getJSONArray("items");
        for(int i=0;i<items.length();i++){
            String cover=items.getJSONObject(i).optString("cover","");
            if(!cover.isEmpty())ids.add(cover);
            JSONArray images=items.getJSONObject(i).getJSONArray("images");
            for(int j=0;j<images.length();j++){
                String id=images.optString(j,"");
                if(id.isEmpty())continue;
                if(!id.matches(PHOTO_ID))throw new IOException();
                ids.add(id);
            }
        }
        String ref=state.getJSONObject("body").optString("reference","");
        if(!ref.isEmpty())ids.add(ref);
        JSONArray looks=state.getJSONArray("looks");
        for(int i=0;i<looks.length();i++){
            String photo=looks.getJSONObject(i).optString("photo","");
            if(!photo.isEmpty())ids.add(photo);
        }
        for(String id:ids)if(!id.matches(PHOTO_ID))throw new IOException();
        return ids;
    }
    @Override protected void onActivityResult(int code,int result,Intent intent){
        super.onActivityResult(code,result,intent);
        if(result!=RESULT_OK){deliver("cancelPick","");return;}
        files.execute(()->{
            try{
                Uri uri=code==CAMERA?Uri.fromFile(capture):intent.getData();
                if(code==PHOTO||code==CAMERA){
                    Bitmap bitmap;
                    if(Build.VERSION.SDK_INT>=28){
                        bitmap=ImageDecoder.decodeBitmap(ImageDecoder.createSource(getContentResolver(),uri),(d,info,src)->{
                            int w=info.getSize().getWidth(),h=info.getSize().getHeight();
                            double scale=Math.min(1,1800.0/Math.max(w,h));
                            d.setTargetSize(Math.max(1,(int)(w*scale)),Math.max(1,(int)(h*scale)));
                            d.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                        });
                    }else{
                        BitmapFactory.Options opt=new BitmapFactory.Options(); opt.inJustDecodeBounds=true;
                        try(InputStream in=getContentResolver().openInputStream(uri)){BitmapFactory.decodeStream(in,null,opt);}
                        opt.inSampleSize=Math.max(1,Math.max(opt.outHeight,opt.outWidth)/1400); opt.inJustDecodeBounds=false;
                        try(InputStream in=getContentResolver().openInputStream(uri)){bitmap=BitmapFactory.decodeStream(in,null,opt);}
                    }
                    String id=UUID.randomUUID()+".jpg";
                    try(FileOutputStream out=new FileOutputStream(new File(photos,id))){
                        if(bitmap==null||!bitmap.compress(Bitmap.CompressFormat.JPEG,90,out))throw new IOException();
                    }
                    bitmap.recycle(); if(code==CAMERA)capture.delete();
                    deliver("photoResult",id);
                }else if(code==14){
                    try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){
                        java.nio.file.Files.copy(new File(photos,exportId).toPath(),out);
                    }
                    deliver("toast","已保存到所选位置");
                }else if(code==BACKUP){
                    String raw=readState();
                    try(ZipOutputStream zip=new ZipOutputStream(getContentResolver().openOutputStream(uri,"wt"))){
                        zip.putNextEntry(new ZipEntry("closet.json")); zip.write(raw.getBytes(StandardCharsets.UTF_8)); zip.closeEntry();
                        for(String id:usedImages(raw)){
                            zip.putNextEntry(new ZipEntry(id)); java.nio.file.Files.copy(new File(photos,id).toPath(),zip);zip.closeEntry();
                        }
                    }
                    deliver("toast","备份已导出");
                }else if(code==RESTORE){
                    pending=null;
                    Set<String> loaded=new HashSet<>();
                    String json=null;
                    try(ZipInputStream zip=new ZipInputStream(getContentResolver().openInputStream(uri))){
                        ZipEntry entry;
                        byte[] buf=new byte[32768];
                        long total=0;
                        while((entry=zip.getNextEntry())!=null){
                            String name=entry.getName();
                            if(!loaded.add(name)||!(name.equals("closet.json")||name.matches(PHOTO_ID)))throw new IOException();
                            File staged=new File(staging,name);
                            try(FileOutputStream out=new FileOutputStream(staged)){
                                int n; long bytes=0;
                                while((n=zip.read(buf))!=-1){
                                    bytes+=n;total+=n;
                                    if(bytes>8388608||total>1073741824L)throw new IOException();
                                    out.write(buf,0,n);
                                }
                            }
                            if(name.equals("closet.json"))json=new String(java.nio.file.Files.readAllBytes(staged.toPath()),StandardCharsets.UTF_8);
                            else{
                                BitmapFactory.Options info=new BitmapFactory.Options();info.inJustDecodeBounds=true;
                                BitmapFactory.decodeFile(staged.getPath(),info);
                                if(info.outWidth<1||info.outHeight<1||info.outWidth>3000||info.outHeight>3000)throw new IOException();
                            }
                        }
                    }
                    if(json==null||!loaded.containsAll(usedImages(json)))throw new IOException();
                    pending=json; deliver("restoreReview",json);
                }
            }catch(Exception e){Log.w("Yijian","File operation failed",e);error(code==RESTORE?"备份无效或文件不全，未更改衣橱":"文件处理失败，请检查格式和可用空间");}
        });
    }
}
