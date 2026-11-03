import type {Metadata} from 'next';
import ManageBooking from './manage-booking';
export const metadata:Metadata={title:'Διαχείριση ραντεβού | Κουρείο',robots:{index:false,follow:false},referrer:'no-referrer'};
export default function Page(){return <main className="booking-page"><ManageBooking/></main>;}
