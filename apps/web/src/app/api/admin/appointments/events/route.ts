import type {NextRequest} from 'next/server';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function GET(request:NextRequest){
 const webOrigin=process.env.WEB_ORIGIN??'http://127.0.0.1:3000';
 if((request.headers.get('origin')&&request.headers.get('origin')!==webOrigin)||request.headers.get('sec-fetch-site')==='cross-site')return new Response(null,{status:403});
 const abort=new AbortController();const disconnect=()=>abort.abort();request.signal.addEventListener('abort',disconnect,{once:true});if(request.signal.aborted)abort.abort();
 const timeout=setTimeout(()=>abort.abort(),10000);
 const cleanup=()=>{clearTimeout(timeout);request.signal.removeEventListener('abort',disconnect);};
 try{
  const upstream=await fetch(`${process.env.API_INTERNAL_URL??'http://127.0.0.1:3001'}/api/admin/appointments/events`,{headers:{cookie:request.headers.get('cookie')??'',origin:process.env.WEB_ORIGIN??'http://127.0.0.1:3000',accept:'text/event-stream'},cache:'no-store',redirect:'error',signal:abort.signal});
  clearTimeout(timeout);
  if(!upstream.ok||!upstream.body){await upstream.body?.cancel();cleanup();return Response.json({message:'Η ζωντανή ενημέρωση δεν είναι διαθέσιμη.'},{status:[401,403,429].includes(upstream.status)?upstream.status:503,headers:{'Cache-Control':'no-store'}});}
  if(!upstream.headers.get('content-type')?.startsWith('text/event-stream')){await upstream.body.cancel();cleanup();return new Response(null,{status:503});}
  const reader=upstream.body.getReader();const body=new ReadableStream<Uint8Array>({
   async pull(controller){try{const chunk=await reader.read();if(chunk.done){cleanup();controller.close();}else controller.enqueue(chunk.value);}catch(error){cleanup();controller.error(error);}},
   async cancel(){cleanup();abort.abort();try{await reader.cancel();}catch{}},
  });
  return new Response(body,{headers:{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store, no-transform','X-Accel-Buffering':'no'}});
 }catch{cleanup();return Response.json({message:'Η ζωντανή ενημέρωση δεν είναι διαθέσιμη.'},{status:503,headers:{'Cache-Control':'no-store'}});}
}
