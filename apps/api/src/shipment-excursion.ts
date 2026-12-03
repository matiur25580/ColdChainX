export type ExcursionObservation={_id:string;observedAt:Date|string;temperatureC:number};
export type HandlingBounds={minTemperatureC:number;maxTemperatureC:number;maxObservationGapMinutes:number};
export function summarizeShipmentExcursion(observations:ExcursionObservation[],profile:HandlingBounds){
 const sorted=[...observations].sort((a,b)=>new Date(a.observedAt).getTime()-new Date(b.observedAt).getTime());
 const gaps:Array<{from:Date;to:Date;durationMinutes:number}>=[];
 let duration=0,degreeMinutes=0,peak=0,count=0;
 const magnitude=(temperature:number)=>temperature<profile.minTemperatureC?profile.minTemperatureC-temperature:temperature>profile.maxTemperatureC?temperature-profile.maxTemperatureC:0;
 for(let i=0;i<sorted.length;i++){
  const current=sorted[i],currentAt=new Date(current.observedAt),currentMagnitude=magnitude(current.temperatureC);
  if(currentMagnitude>0){count++;peak=Math.max(peak,currentMagnitude);}
  if(i===0)continue;
  const previous=sorted[i-1],previousAt=new Date(previous.observedAt),minutes=Math.max(0,(currentAt.getTime()-previousAt.getTime())/60000);
  if(minutes>profile.maxObservationGapMinutes)gaps.push({from:previousAt,to:currentAt,durationMinutes:minutes});
  if(minutes>0&&minutes<=profile.maxObservationGapMinutes){
   const previousMagnitude=magnitude(previous.temperatureC);
   if(previousMagnitude>0&&currentMagnitude>0){duration+=minutes;degreeMinutes+=((previousMagnitude+currentMagnitude)/2)*minutes;}
  }
 }
 return {observationCount:sorted.length,excursionObservationCount:count,excursionDurationMinutes:Number(duration.toFixed(2)),peakMagnitudeC:Number(peak.toFixed(2)),degreeMinutes:Number(degreeMinutes.toFixed(2)),missingDataIntervals:gaps};
}
