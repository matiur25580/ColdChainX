export type CapaStatusCount={_id:string;count:number};
export function summarizeCapaOversight(groups:CapaStatusCount[],overdue:number,dueWithinSevenDays:number,oldestVerificationCase:string|null,asOf=new Date()){
 const counts=Object.fromEntries(groups.map(({_id,count})=>[_id,Math.max(0,Math.trunc(count))]));
 const submitted=counts.submitted||0,inProgress=counts.in_progress||0,pendingVerification=counts.pending_verification||0,rework=counts.rework||0,closed=counts.closed||0;
 return {asOf:asOf.toISOString(),total:submitted+inProgress+pendingVerification+rework+closed,submitted,inProgress,pendingVerification,rework,closed,overdue:Math.max(0,Math.trunc(overdue)),dueWithinSevenDays:Math.max(0,Math.trunc(dueWithinSevenDays)),oldestVerificationCase};
}
