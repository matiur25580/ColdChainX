import mongoose,{Schema,Types} from "mongoose";
export const shipmentEventTypes=["status_changed","carrier_assigned","handoff","temperature_reading","delivery_attempt","exception_reported","delivery_confirmed","note"] as const;
export const temperatureAssessments=["in_range","outside_spec","not_applicable"] as const;
export interface ShipmentEventDocument extends mongoose.Document {
 organization:Types.ObjectId;shipment:Types.ObjectId;actor:Types.ObjectId;eventType:typeof shipmentEventTypes[number];
 occurredAt:Date;fromStatus?:string;toStatus?:string;temperatureC?:number;temperatureAssessment:typeof temperatureAssessments[number];
 location?:string;notes?:string;
}
const eventSchema=new Schema<ShipmentEventDocument>({
 organization:{type:Schema.Types.ObjectId,ref:"Organization",required:true,index:true},
 shipment:{type:Schema.Types.ObjectId,ref:"Shipment",required:true},actor:{type:Schema.Types.ObjectId,ref:"User",required:true},
 eventType:{type:String,enum:shipmentEventTypes,required:true},occurredAt:{type:Date,required:true},
 fromStatus:{type:String},toStatus:{type:String},temperatureC:{type:Number,min:-100,max:100},
 temperatureAssessment:{type:String,enum:temperatureAssessments,default:"not_applicable",required:true},
 location:{type:String,trim:true,maxlength:240},notes:{type:String,trim:true,maxlength:3000}
},{timestamps:true});
eventSchema.index({organization:1,shipment:1,occurredAt:1});
eventSchema.index({organization:1,eventType:1,occurredAt:-1});
export const ShipmentEvent=mongoose.models.ShipmentEvent as mongoose.Model<ShipmentEventDocument>||mongoose.model<ShipmentEventDocument>("ShipmentEvent",eventSchema);
