/** JSONB and clients may reorder object keys; identities must not depend on that order. */
export function canonicalJson(value:unknown):string {
  const normalize=(input:any):any=>Array.isArray(input)?input.map(normalize):input&&typeof input==='object'
    ?Object.fromEntries(Object.keys(input).sort().filter(key=>input[key]!==undefined).map(key=>[key,normalize(input[key])])):input;
  return JSON.stringify(normalize(value));
}
