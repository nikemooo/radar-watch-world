import { describe, expect, it } from 'vitest';
import { budgetUsage, committedCost } from '../costs/usage';
import { readCostUsage } from '../monitoring/operations.server';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

describe('operations cost usage',()=>{
  it('warns at 70 percent of the 25 USD budget, not before',()=>{
    expect(budgetUsage(17.49,25,70,null,false).state).toBe('normal');
    expect(budgetUsage(17.50,25,70,null,false)).toMatchObject({state:'warning',percent:70,warningUsd:17.50});
  });
  it('shows a stop at 100 percent',()=>expect(budgetUsage(25,25,70,null,false).state).toBe('stopped'));
  it('keeps a latched stop visible even with zero spending in a new month',()=>expect(budgetUsage(0,25,70,'2026-12-09T00:00:00Z',false).state).toBe('stopped'));
  it('uses the highest reservation, estimate or actual cost without double counting',()=>{
    expect(committedCost({actual_usd:0.1,estimated_usd:0.2,reserved_usd:0.3})).toBe(0.3);
    expect(committedCost({actual_usd:0.4,estimated_usd:0.2,reserved_usd:0.3})).toBe(0.4);
  });
  it('reads current UTC month and bounded recent entries without writes or provider calls',async()=>{
    const calls: URL[]=[];
    const db=createClient<Database>('https://database.test','fixture',{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:async(input,init)=>{
      expect(init?.method).toBe('GET');
      const url=new URL(String(input)); calls.push(url);
      expect(url.hostname).toBe('database.test');
      let body:unknown=[];
      if(url.pathname.endsWith('cost_budget_settings')) body={monthly_budget_usd:25,warning_percent:70,stop_latched_at:null};
      if(url.pathname.endsWith('cost_budget_warnings')) body=null;
      if(url.searchParams.get('select')==='actual_usd,estimated_usd,reserved_usd,cost_basis') body=[{actual_usd:null,estimated_usd:17.5,reserved_usd:17.5,cost_basis:'rate_estimate'}];
      return new Response(JSON.stringify(body),{status:200});
    }}});
    const result=await readCostUsage(db,Date.parse('2026-12-09T21:46:00Z'));
    expect(result).toMatchObject({month:'2026-12-01',committedUsd:17.5,budgetUsd:25,state:'warning'});
    expect(calls.find(url=>url.searchParams.has('billing_month'))?.searchParams.get('billing_month')).toBe('eq.2026-12-01');
    expect(calls.find(url=>url.searchParams.get('limit')==='20')).toBeDefined();
    expect(calls.find(url=>url.searchParams.has('status'))?.searchParams.get('status')).toBe('neq.cancelled');
  });
});