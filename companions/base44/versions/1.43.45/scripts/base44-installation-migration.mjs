// Deterministic artifact reconstruction only. This module grants no authority,
// exposes no MCP operation, and performs no I/O. Issuance is administrator-owned.
import {createHash} from 'node:crypto';
export const MIGRATION_TYPE = 'EXACT_APP_INSTALLATION_MIGRATION_V1';
const H=/^[a-f0-9]{64}$/, ID=/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const statePath='governance/PROJECT_STATE.json', manifestPath='governance/GOVERNANCE_MANIFEST.json', ledgerPath='governance/EVIDENCE_LEDGER.jsonl';
const roles=new Map(Object.entries({
  'documents/AICONTROL.md':'AICONTROL_ROUTER','documents/PROJECT_SPEC.md':'PROJECT_INTENT',
  [statePath]:'PROJECT_STATE_AND_BINDING','governance/BUILD_INTENTIONS.md':'BOUNDED_BUILD_INTENT',
  'governance/CAPABILITY_MANIFEST.json':'CAPABILITY_CURRENTNESS',[ledgerPath]:'APPEND_ONLY_EVIDENCE',
  'governance/BUILD_GATES.json':'ALIGNMENT_WARNING_VERIFICATION_GATES','governance/SECURITY_BASELINE.md':'SECURITY_BASELINE',
  [manifestPath]:'GOVERNANCE_MANIFEST',
}));
export const migrationHash=s=>createHash('sha256').update(s).digest('hex');
const exact=v=>JSON.stringify(v,null,2)+'\n';
function demand(ok){if(!ok)throw new Error('BASE44_INSTALLATION_MIGRATION_INVALID');}
export function reconstructInstallationMigration(plan) {
  const mode=plan.update_mode, prior=mode?.prior_artifacts;
  demand(plan.requested_operation==='UPDATE' && mode?.type===MIGRATION_TYPE
    && !plan.clone_mode && !plan.resume_mode && !plan.repair_mode
    && Object.keys(mode).sort().join(',')==='authority_evidence_sha256,prior_artifacts,source_installation_id,source_plan_hash,source_plan_json_sha256,type');
  demand(ID.test(mode.source_installation_id) && ID.test(plan.platform_installation_id)
    && mode.source_installation_id!==plan.platform_installation_id
    && H.test(mode.source_plan_hash) && H.test(mode.source_plan_json_sha256) && H.test(mode.authority_evidence_sha256)
    && prior && typeof prior==='object' && !Array.isArray(prior));
  demand(Object.keys(prior).every(p=>roles.has(p) && typeof prior[p]==='string'
    && Buffer.byteLength(prior[p])<=131072));
  const manifest=JSON.parse(prior[manifestPath]), state=JSON.parse(prior[statePath]);
  demand(manifest.schema==='BOS_CLOUDBOS_PUBLIC_BASE44_GOVERNANCE_MANIFEST_V1'
    && manifest.app_id===plan.app_id && manifest.project_ref===plan.project_ref
    && plan.project_ref===`base44:${plan.app_id}` && manifest.project_binding_id===plan.project_binding_id
    && manifest.profile===plan.profile_id && manifest.adapter_id===plan.adapter_id
    && manifest.environment===plan.environment && Array.isArray(manifest.artifacts));
  const owned=manifest.artifacts;
  demand(owned.length+1===Object.keys(prior).length && new Set(owned.map(x=>x.target)).size===owned.length);
  for(const item of owned) demand(item.target!==manifestPath && roles.get(item.target)===item.role
    && item.removable===true && migrationHash(prior[item.target])===item.sha256
    && Buffer.byteLength(prior[item.target])===item.bytes);
  for(const field of ['project_id','project_ref','project_binding_id','app_id','resource_uri','environment']) demand(state[field]===plan[field]);
  demand(state.schema==='BOS_CLOUDBOS_PUBLIC_BASE44_PROJECT_STATE_V1'
    && state.platform_installation_id===mode.source_installation_id
    && state.expected_app_revision===manifest.expected_app_revision && state.profile===plan.profile_id
    && state.state==='GOVERNED_ACTIVE' && state.runtime_dependency===false
    && state.authority?.source==='BASE44_APP_OWNER' && state.authority?.deployment==='OWNER_CONTROLLED'
    && ID.test(plan.expected_app_revision) && Number.isFinite(Date.parse(plan.created_at)));
  const next={...prior};
  next[statePath]=exact({...state,platform_installation_id:plan.platform_installation_id,expected_app_revision:plan.expected_app_revision});
  next[ledgerPath]=prior[ledgerPath]+(prior[ledgerPath].endsWith('\n')?'':'\n')+JSON.stringify({
    schema:'BOS_CLOUDBOS_PUBLIC_BASE44_EVIDENCE_EVENT_V1',event:'INSTALLATION_MIGRATION_PLANNED',
    project_binding_id:plan.project_binding_id,source_installation_id:mode.source_installation_id,
    destination_installation_id:plan.platform_installation_id,source_plan_hash:mode.source_plan_hash,
    authority_evidence_sha256:mode.authority_evidence_sha256,created_at:plan.created_at,
    prior_manifest_sha256:migrationHash(prior[manifestPath]),expected_app_revision:plan.expected_app_revision,
  })+'\n';
  const artifact=(target,role,artifact_id)=>({artifact_id,target,role,operation:'REPLACE',
    media_type:target.endsWith('.md')?'text/markdown':target.endsWith('.jsonl')?'application/x-ndjson':'application/json',
    expected_prior_sha256:migrationHash(prior[target]),proposed_content:next[target],
    proposed_sha256:migrationHash(next[target]),proposed_bytes:Buffer.byteLength(next[target])});
  const artifacts=owned.map(({target,role,artifact_id})=>artifact(target,role,artifact_id));
  next[manifestPath]=exact({...manifest,expected_app_revision:plan.expected_app_revision,
    artifacts:artifacts.map(({artifact_id,target,role,proposed_sha256,proposed_bytes})=>({artifact_id,target,role,sha256:proposed_sha256,bytes:proposed_bytes,removable:true}))});
  artifacts.push(artifact(manifestPath,'GOVERNANCE_MANIFEST','governance_governance_manifest_json'));
  return artifacts;
}
