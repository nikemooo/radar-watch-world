import {describe,it,expect,vi} from 'vitest';
import {createClient} from '@supabase/supabase-js';
import {loadCatalog,resolvePlanPrice} from '../billing/market.server';

function fixtureDb(){
 const request=vi.fn(async(input:RequestInfo|URL)=>{
  const url=new URL(String(input));
  const rows=url.pathname.endsWith('/plan_prices') ? [
   {plan_key:'lite',market_code:'SE',billing_interval:'month',amount_minor:14900,currency:'SEK',active:true},
   {plan_key:'lite',market_code:'SE',billing_interval:'month',amount_minor:9900,currency:'SEK',active:false},
  ] : [];
  const filtered=rows.filter(row=>url.searchParams.get('active')==='eq.true' ? row.active : true);
  return new Response(JSON.stringify(url.searchParams.has('plan_key') ? filtered[0] : filtered),{status:200});
 });
 return {request,db:createClient('https://database.test','fixture-key',{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:request}})};
}
describe('active public price catalog',()=>{
 it('catalog retrieves active 149 SEK Lite price, never inactive 99 SEK price',async()=>{
  const {db}=fixtureDb();const {prices}=await loadCatalog(db);
  expect(prices.map(row=>row.amount_minor)).toEqual([14900]);
 });
 it('checkout resolves only an active price',async()=>{
  const {db}=fixtureDb();const price=await resolvePlanPrice(db,'lite','SE','month');
  expect(price?.amount_minor).toBe(14900);expect(price?.active).toBe(true);
 });
});
