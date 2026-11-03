import type { NextRequest } from 'next/server';
export async function proxyCustomer(request:NextRequest,path:string) {
  const origin=process.env.WEB_ORIGIN??'http://127.0.0.1:3000';
  if(request.method!=='GET'&&request.headers.get('origin')!==origin)return Response.json({message:'Η ενέργεια δεν επιτρέπεται.'},{status:403});
  if(request.method!=='GET'&&!request.headers.get('content-type')?.startsWith('application/json'))return Response.json({message:'Μη έγκυρο αίτημα.'},{status:415});
  try {
    let body:string|undefined;
    if(request.method!=='GET'){
      const reader=request.body?.getReader();const chunks:Uint8Array[]=[];let size=0;
      if(reader)while(true){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.length;if(size>4096){await reader.cancel();return Response.json({message:'Το αίτημα είναι πολύ μεγάλο.'},{status:413});}chunks.push(chunk.value);}
      body=Buffer.concat(chunks).toString('utf8')||'{}';
    }
    const authorization=request.headers.get('authorization')??'';
    const response=await fetch(`${process.env.API_INTERNAL_URL??'http://127.0.0.1:3001'}${path}`,{method:request.method,headers:{'Content-Type':'application/json',origin,...(authorization?{authorization}:{})},body,cache:'no-store',signal:AbortSignal.timeout(20000)});
    return new Response(await response.text(),{status:response.status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
  }catch{return Response.json({message:'Δεν επιβεβαιώθηκε η ενέργεια. Δοκίμασε ξανά με τα ίδια στοιχεία.'},{status:503});}
}
