import mongoose,{Schema,Types} from "mongoose";
export interface ShipmentExcursionEventDocument extends mongoose.Document {
 organization:Types.ObjectId;excursionCase:Types.ObjectId;actorUser:Types.ObjectId;
 action:"case_created"|"decision_recorded"|"investigation_reopened";fromStatus?:string;toStatus?:string;notes?:string;occurredAt:Date;
}
const schema=new Schema<ShipmentExcursionEventDocument>({
 organization:{type:Schema.Types.ObjectId,ref:"Organization",required:true,immutable:true},
 excursionCase:{type:Schema.Types.ObjectId,ref:"ShipmentExcursionCase",required:true,immutable:true},
 actorUser:{type:Schema.Types.ObjectId,ref:"User",required:true,immutable:true},
 action:{type:String,enum:["case_created","decision_recorded","investigation_reopened"],required:true,immutable:true},
 fromStatus:String,toStatus:String,notes:{type:String,trim:true,maxlength:2000,immutable:true},occurredAt:{type:Date,required:true,immutable:true}
},{timestamps:true,versionKey:false});
schema.index({organization:1,excursionCase:1,occurredAt:1});
for(const op of ["findOneAndUpdate","updateOne","updateMany","deleteOne","deleteMany","findOneAndDelete","replaceOne"] as const)schema.pre(op,function(){throw new Error("Excursion events are append-only");});
export const ShipmentExcursionEvent=mongoose.models.ShipmentExcursionEvent as mongoose.Model<ShipmentExcursionEventDocument>||mongoose.model<ShipmentExcursionEventDocument>("ShipmentExcursionEvent",schema);
