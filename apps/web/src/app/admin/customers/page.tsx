import AdminShell from '../admin-shell';
import Customers from './customers';
export const metadata={title:'Πελατολόγιο',robots:{index:false,follow:false}};
export default function Page(){return <AdminShell current="customers"><Customers/></AdminShell>;}
