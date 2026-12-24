// Inspect only the supplied edit. No file, transcript, network or state access.
// A hint never certifies a change safe or treats an identifier as a leaked key.
export function editReview(tool,input) {
  let text=tool==='Edit'?input?.new_string:tool==='Write'?input?.content:
    tool==='apply_patch'?(typeof input==='string'?input:input?.input??input?.patch):null;
  if(typeof text!=='string')return [];
  if(text.length>262144)return ['EDIT_REVIEW_INCOMPLETE'];
  if(tool==='apply_patch')text=text.split('\n').filter(line=>line.startsWith('+')&&!line.startsWith('+++ ')).map(line=>line.slice(1)).join('\n');
  const flags=[];
  const assignment=String.raw`["'\x60]?(?:\s*:\s*(?:string|str))?\s*(?:={1,3}|!==?|:)\s*`;
  const literal=String.raw`["'\x60](?!\$\{|<|REDACTED\b|\*+["'\x60])[^"'\x60\r\n]+["'\x60]`;
  const identity=String.raw`\b(?:(?:owner|admin|user|creator)(?:[_.]?user)?[_.]?(?:id|email)|uid)\b`;
  if(new RegExp(identity+assignment+'(?:'+literal+'|[0-9]+\\b)','i').test(text)
    ||new RegExp(literal+String.raw`\s*(?:===?|!==?)\s*`+identity,'i').test(text))
    flags.push('FIXED_IDENTITY');
  if(new RegExp(String.raw`\b(?:\w{1,48}_)?(?:api_?key|(?:access|refresh|auth|service)?_?token|(?:client_?)?secret|password|private_?key)`+assignment+literal,'i').test(text)
    ||/\bBearer\s+[A-Za-z0-9._~-]{12,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:gh[pousr]_|sk_live_|sk-proj-)[A-Za-z0-9_-]{16,}/.test(text))
    flags.push('EMBEDDED_CREDENTIAL');
  return flags;
}
