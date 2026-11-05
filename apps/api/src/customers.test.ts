import {test,expect,vi} from 'vitest';
import {buildApp} from './app.js';
import type {AuthRepository} from '@barbershop/database';
const id='00000000-0000-4000-8000-000000000001';
test('customer data is owner-only and search/id inputs are validated',async()=>{
 for(const role of [null,'employee','owner'] as const){const repository:AuthRepository={async findUser(){return null;},async createSession(){},async revokeSession(){},async getSession(){return role?{id,username:'test',role}:null;}};const customers={update:vi.fn(async()=>({})),search:vi.fn(async()=>[]),history:vi.fn(async()=>null)};const app=buildApp(undefined,{repository,customers,webOrigin:'http://127.0.0.1:3000',secureCookies:false});const headers={cookie:`barbershop_session=${'a'.repeat(64)}`};try{
 expect((await app.inject({url:'/api/admin/customers?q=Alice',headers})).statusCode).toBe(role==='owner'?200:role?403:401);
 expect((await app.inject({url:`/api/admin/customers/${id}`,headers})).statusCode).toBe(role==='owner'?404:role?403:401);
 if(role==='owner'){expect(customers.search).toHaveBeenCalledWith('Alice');expect((await app.inject({url:'/api/admin/customers/not-an-id',headers})).statusCode).toBe(400);}else{expect(customers.search).not.toHaveBeenCalled();expect(customers.history).not.toHaveBeenCalled();}
 }finally{await app.close();}}
});
