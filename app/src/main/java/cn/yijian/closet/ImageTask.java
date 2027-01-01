package cn.yijian.closet;

import android.app.*;
import android.content.*;
import android.os.*;
import java.io.File;
import java.util.UUID;
import java.util.Set;
import java.util.HashSet;
import java.util.Collections;
import org.json.*;

// The service advances the queue even when there is no WebView to collect results.
public final class ImageTask extends Service {
    private static final int RUNNING=67, DONE=68;
    private static final String CHANNEL="images";
    private static boolean scheduled;
    private static AiService worker;
    private String current;
    private static SharedPreferences store(Context c){return c.getSharedPreferences("image-task",MODE_PRIVATE);}
    private static JSONArray read(Context c)throws JSONException{
        SharedPreferences pref=store(c);
        JSONArray jobs=new JSONArray(pref.getString("queue","[]"));
        if(pref.contains("state")){
            JSONObject prior=new JSONObject(pref.getString("state","{}"));
            if(prior.has("id"))jobs.put(prior);
        }
        return jobs;
    }
    private static boolean write(Context c,JSONArray jobs){
        return store(c).edit().remove("state").putString("queue",jobs.toString()).commit();
    }
    private static JSONObject next(JSONArray jobs)throws JSONException{
        for(int i=0;i<jobs.length();i++){
            JSONObject job=jobs.getJSONObject(i);
            if(!job.has("result"))return job;
        }
        return null;
    }
    private static void fail(JSONObject job,String error)throws JSONException{
        job.remove("request");
        job.put("result",new JSONObject().put("error",error));
    }
    private static void wake(Context c,JSONArray jobs)throws JSONException{
        if(scheduled)return;
        JSONObject job=next(jobs);
        // A started request might have been billed. Only resume unsent work.
        if(job!=null&&job.has("started")){
            fail(job,"生成中断，请先向服务商核对扣费情况");
            if(!write(c,jobs))return;
            job=next(jobs);
        }
        if(job==null)return;
        try{
            c.startForegroundService(new Intent(c,ImageTask.class));
            scheduled=true;
        }catch(RuntimeException e){
            while((job=next(jobs))!=null)fail(job,"无法启动后台生成，请返回应用重试");
            write(c,jobs);
        }
    }
    static synchronized String launch(Context c,String request,String context){
        try{
            JSONObject req=new JSONObject(request);
            String role=req.getString("role");
            if(!"cover".equals(role)&&!"image".equals(role))return "无法生成此类图片";
            JSONArray jobs=read(c);
            JSONObject info=new JSONObject(context);
            if("cover".equals(role)){
                for(int i=0;i<jobs.length();i++){
                    JSONObject j=jobs.getJSONObject(i),old=j.getJSONObject("context");
                    if(!j.has("result")&&info.getString("item").equals(old.optString("item"))&&
                        info.getString("source").equals(old.optString("source"))&&info.getInt("cat")==old.optInt("cat"))
                        return "这件单品已在生成队列中";
                }
            }
            jobs.put(new JSONObject().put("id",UUID.randomUUID().toString()).put("role",role)
                .put("context",info).put("request",req));
            if(!write(c,jobs))return "无法保存任务";
            wake(c,jobs);
            return "";
        }catch(JSONException e){return "无法读取生成信息";}
    }
    static synchronized String status(Context c){
        try{
            JSONArray jobs=read(c);
            wake(c,jobs);
            for(int i=0;i<jobs.length();i++)jobs.getJSONObject(i).remove("request");
            return jobs.toString();
        }catch(JSONException e){return "[]";}
    }
    // A queued try-on must see the cover the user confirmed, even if an earlier
    // task replaces it. Only retain superseded covers, never deleted source photos.
    static synchronized void retainCovers(Context c,Set<String> removed,String before,String after)throws JSONException{
        JSONArray jobs=read(c);
        if(next(jobs)==null)return;
        JSONArray oldItems=new JSONObject(before).getJSONArray("items"),items=new JSONObject(after).getJSONArray("items");
        Set<String> covered=new HashSet<>(),superseded=new HashSet<>();
        for(int i=0;i<items.length();i++){
            JSONObject item=items.getJSONObject(i);
            if(!item.optString("cover","").isEmpty())covered.add(item.getString("id"));
        }
        for(int i=0;i<oldItems.length();i++){
            JSONObject item=oldItems.getJSONObject(i);
            String file=item.optString("cover","");
            if(removed.contains(file)&&covered.contains(item.getString("id")))superseded.add(file);
        }
        boolean changed=false;
        for(int i=0;i<jobs.length();i++){
            JSONObject job=jobs.getJSONObject(i);
            if(job.has("result")||!"image".equals(job.getString("role")))continue;
            JSONArray files=job.getJSONObject("request").getJSONArray("files");
            for(int j=0;j<files.length();j++){
                String file=files.getString(j);
                if(!superseded.contains(file))continue;
                job.accumulate("retained",file);
                removed.remove(file);
                changed=true;
            }
        }
        if(changed)write(c,jobs);
    }
    private static Set<String> retained(JSONObject job)throws JSONException{
        Set<String> out=new HashSet<>();
        JSONArray files=job.optJSONArray("retained");
        if(files!=null)for(int i=0;i<files.length();i++)out.add(files.getString(i));
        else if(job.has("retained"))out.add(job.getString("retained"));
        return out;
    }
    static synchronized Set<String> remove(Context c,String id,boolean completed,boolean waitingOnly){
        try{
            JSONArray jobs=read(c);
            for(int i=0;i<jobs.length();i++){
                JSONObject job=jobs.getJSONObject(i);
                if(!id.equals(job.getString("id"))||job.has("result")!=completed)continue;
                if(!completed&&job.has("started")){
                    if(!waitingOnly&&worker!=null)worker.cancel();
                    break;
                }
                jobs.remove(i);
                if(!write(c,jobs))break;
                if(jobs.length()==0)c.getSystemService(NotificationManager.class).cancel(DONE);
                Set<String> candidates=retained(job);
                for(int k=0;k<jobs.length();k++)candidates.removeAll(retained(jobs.getJSONObject(k)));
                if(completed&&job.getJSONObject("result").has("photo"))candidates.add(job.getJSONObject("result").getString("photo"));
                return candidates;
            }
        }catch(JSONException ignored){}
        return Collections.emptySet();
    }
    private Notification notification(String title,boolean running){
        Intent open=new Intent(this,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent tap=PendingIntent.getActivity(this,0,open,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder b=new Notification.Builder(this,CHANNEL).setSmallIcon(R.drawable.notification)
            .setContentTitle(title).setContentIntent(tap).setOnlyAlertOnce(true)
            .setVisibility(Notification.VISIBILITY_PRIVATE).setOngoing(running).setAutoCancel(!running);
        if(running){
            b.setUsesChronometer(true);
            if(Build.VERSION.SDK_INT>=31)b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        }
        return b.build();
    }
    @Override public int onStartCommand(Intent intent,int flags,int startId){
        synchronized(ImageTask.class){
            NotificationManager manager=getSystemService(NotificationManager.class);
            manager.createNotificationChannel(new NotificationChannel(CHANNEL,"图片生成",NotificationManager.IMPORTANCE_LOW));
            if(current==null)advance();
        }
        return START_NOT_STICKY;
    }
    private static String kind(JSONObject job){
        return "cover".equals(job.optString("role"))?"白底图":"试衣图";
    }
    private void advance(){
        try{
            JSONArray jobs=read(this);
            JSONObject job=next(jobs);
            if(job==null){shutdown();return;}
            startForeground(RUNNING,notification("正在生成"+kind(job),true));
            String id=job.getString("id");
            job.put("started",System.currentTimeMillis());
            if(!write(this,jobs)){shutdown();return;}
            current=id;
            worker=new AiService(this,new File(getFilesDir(),"photos"),(method,raw)->
                new Handler(Looper.getMainLooper()).post(()->finishTask(id,raw)));
            worker.request(job.getJSONObject("request").toString());
        }catch(Exception e){shutdown();}
    }
    private void finishTask(String id,String raw){
        synchronized(ImageTask.class){
            if(!id.equals(current))return;
            worker.close();worker=null;current=null;
            try{
                JSONArray jobs=read(this);
                JSONObject job=next(jobs),result=new JSONObject(raw);
                if(job==null||!id.equals(job.getString("id"))){shutdown();return;}
                job.remove("request");
                job.put("result",result);
                if(!write(this,jobs)){shutdown();return;}
                if(next(jobs)!=null){advance();return;}
                getSystemService(NotificationManager.class).notify(DONE,notification(kind(job)+(result.has("photo")?"已生成":"未完成"),false));
            }catch(Exception ignored){}
            shutdown();
        }
    }
    private void shutdown(){
        if(current!=null&&worker!=null)worker.close();
        worker=null;current=null;scheduled=false;
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }
    @Override public void onDestroy(){
        synchronized(ImageTask.class){if(current!=null)shutdown();}
        super.onDestroy();
    }
    @Override public void onTimeout(int startId,int type){
        synchronized(ImageTask.class){shutdown();}
    }
    @Override public IBinder onBind(Intent i){return null;}
}
