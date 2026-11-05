import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import Diary from './diary';
export const metadata={title:'Τα ραντεβού μου',robots:{index:false,follow:false}};
export default async function Page(){const token=(await cookies()).get('barbershop_session')?.value;if(!token)redirect('/admin/login');const response=await fetch(`${process.env.API_INTERNAL_URL??'http://127.0.0.1:3001'}/api/auth/me`,{headers:{cookie:`barbershop_session=${encodeURIComponent(token)}`},cache:'no-store'});if(!response.ok)redirect('/admin/login');const {user}=await response.json();if(user.role!=='employee')redirect('/admin');const settings=await fetch(`${process.env.API_INTERNAL_URL??'http://127.0.0.1:3001'}/api/public/booking-context`,{cache:'no-store'});if(!settings.ok)return <p>Το ημερολόγιο δεν είναι διαθέσιμο.</p>;const context=await settings.json();return <Diary today={context.today}/>;}
