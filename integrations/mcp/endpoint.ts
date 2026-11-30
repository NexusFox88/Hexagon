import ipaddr from 'ipaddr.js';
import { z } from 'zod';
export const endpointInput=z.string().url().refine(value=>{
  const url=new URL(value);
  const host=url.hostname.replace(/^\[|\]$/g,'');
  if(ipaddr.isValid(host)&&ipaddr.process(host).range()!=='unicast')return false;
  return url.protocol==='https:' && !url.username && !url.password && !url.search && !url.hash && (!url.port || url.port==='443');
},'public_https_endpoint_required');
