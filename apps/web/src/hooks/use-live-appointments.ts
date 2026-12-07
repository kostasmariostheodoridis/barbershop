"use client";
import {useEffect,useRef,useState} from 'react';
export function useLiveAppointments(refresh:()=>void){
 const callback=useRef(refresh);
 useEffect(()=>{callback.current=refresh;},[refresh]);
 const [status,setStatus]=useState<'connecting'|'live'|'reconnecting'|'paused'>('connecting');
 useEffect(()=>{
  let source:EventSource|null=null;let authorized=true;
  const stop=()=>{source?.close();source=null;};
  const connect=()=>{
   stop();if(!authorized)return;if(document.visibilityState!=='visible'){setStatus('paused');return;}
   callback.current();setStatus('connecting');source=new EventSource('/api/admin/appointments/events');const current=source;
   current.addEventListener('sync',()=>{if(source!==current)return;setStatus('live');callback.current();});
   current.addEventListener('auth',()=>{authorized=false;stop();window.location.assign('/admin/login');});
   current.onerror=()=>{if(source===current)setStatus('reconnecting');};
  };
  document.addEventListener('visibilitychange',connect);window.addEventListener('online',connect);
  // Fallback also checks authorization through the normal protected snapshot endpoint.
  const fallback=setInterval(()=>{if(authorized&&document.visibilityState==='visible'&&source?.readyState!==EventSource.OPEN)callback.current();},15000);
  connect();return()=>{authorized=false;stop();clearInterval(fallback);document.removeEventListener('visibilitychange',connect);window.removeEventListener('online',connect);};
 },[]);
 return status;
}
