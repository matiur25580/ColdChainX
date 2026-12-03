import mongoose,{Schema,Types} from "mongoose";
export const EXCURSION_DECISIONS=["release_approved","rejected","quarantined","further_investigation"] as const;
export interface ShipmentExcursionDecisionDocument extends mongoose.Document {
 organization:Types.ObjectId;excursionCase:Types.ObjectId;decision:typeof EXCURSION_DECISIONS[number];
 rationale:string;reviewer:Types.ObjectId;caseRevision:number;occurredAt:Date;createdAt:Date;
}
const schema=new Schema<ShipmentExcursionDecisionDocument>({
 organization:{type:Schema.Types.ObjectId,ref:"Organization",required:true,immutable:true},
 excursionCase:{type:Schema.Types.ObjectId,ref:"ShipmentExcursionCase",required:true,immutable:true},
 decision:{type:String,enum:EXCURSION_DECISIONS,required:true,immutable:true},
 rationale:{type:String,required:true,trim:true,minlength:10,maxlength:2000,immutable:true},
 reviewer:{type:Schema.Types.ObjectId,ref:"User",required:true,immutable:true},
 caseRevision:{type:Number,required:true,immutable:true},occurredAt:{type:Date,required:true,immutable:true}
},{timestamps:true,versionKey:false});
schema.index({organization:1,excursionCase:1,occurredAt:1});
for(const op of ["findOneAndUpdate","updateOne","updateMany","deleteOne","deleteMany","findOneAndDelete","replaceOne"] as const)schema.pre(op,function(){throw new Error("Excursion decisions are append-only");});
export const ShipmentExcursionDecision=mongoose.models.ShipmentExcursionDecision as mongoose.Model<ShipmentExcursionDecisionDocument>||mongoose.model<ShipmentExcursionDecisionDocument>("ShipmentExcursionDecision",schema);
