import mongoose,{Schema,Types} from "mongoose";
export const EXCURSION_CASE_STATUSES=["pending_review","under_investigation","resolved"] as const;
export interface ShipmentExcursionCaseDocument extends mongoose.Document {
 organization:Types.ObjectId;shipment:Types.ObjectId;lot:Types.ObjectId;product:Types.ObjectId;handlingProfile:Types.ObjectId;
 handlingProfileVersion:number;handlingProfileSnapshot:{minTemperatureC:number;maxTemperatureC:number;maxObservationGapMinutes:number;sourceReference:string};
 caseNumber:string;windowStart:Date;windowEnd:Date;observationIds:Types.ObjectId[];observationCount:number;
 excursionObservationCount:number;excursionDurationMinutes:number;peakMagnitudeC:number;degreeMinutes:number;
 missingDataIntervals:Array<{from:Date;to:Date;durationMinutes:number}>;affectedQuantity:number;unitOfMeasure:string;
 lotNumber:string;productSku:string;status:typeof EXCURSION_CASE_STATUSES[number];revision:number;
 createdBy:Types.ObjectId;createdAt:Date;updatedAt:Date;
}
const gapSchema=new Schema({from:{type:Date,required:true},to:{type:Date,required:true},durationMinutes:{type:Number,required:true,min:0}},{_id:false});
const schema=new Schema<ShipmentExcursionCaseDocument>({
 organization:{type:Schema.Types.ObjectId,ref:"Organization",required:true,immutable:true},
 shipment:{type:Schema.Types.ObjectId,ref:"Shipment",required:true,immutable:true},
 lot:{type:Schema.Types.ObjectId,ref:"InventoryLot",required:true,immutable:true},
 product:{type:Schema.Types.ObjectId,ref:"Product",required:true,immutable:true},
 handlingProfile:{type:Schema.Types.ObjectId,ref:"ShipmentHandlingProfile",required:true,immutable:true},
 handlingProfileVersion:{type:Number,required:true,immutable:true},
 handlingProfileSnapshot:{minTemperatureC:{type:Number,required:true},maxTemperatureC:{type:Number,required:true},maxObservationGapMinutes:{type:Number,required:true},sourceReference:{type:String,required:true}},
 caseNumber:{type:String,required:true,immutable:true,trim:true,maxlength:80},
 windowStart:{type:Date,required:true,immutable:true},windowEnd:{type:Date,required:true,immutable:true},
 observationIds:{type:[{type:Schema.Types.ObjectId,ref:"TemperatureObservation"}],required:true,immutable:true},
 observationCount:{type:Number,required:true,min:1,immutable:true},excursionObservationCount:{type:Number,required:true,min:1,immutable:true},
 excursionDurationMinutes:{type:Number,required:true,min:0,immutable:true},peakMagnitudeC:{type:Number,required:true,min:0,immutable:true},
 degreeMinutes:{type:Number,required:true,min:0,immutable:true},missingDataIntervals:{type:[gapSchema],default:[],immutable:true},
 affectedQuantity:{type:Number,required:true,min:0,immutable:true},unitOfMeasure:{type:String,required:true,immutable:true},
 lotNumber:{type:String,required:true,immutable:true},productSku:{type:String,required:true,immutable:true},
 status:{type:String,enum:EXCURSION_CASE_STATUSES,default:"pending_review",required:true},
 revision:{type:Number,default:1,min:1},createdBy:{type:Schema.Types.ObjectId,ref:"User",required:true,immutable:true}
},{timestamps:true,versionKey:false});
schema.index({organization:1,caseNumber:1},{unique:true});
schema.index({organization:1,status:1,createdAt:-1});
schema.index({organization:1,lot:1,status:1});
schema.index({organization:1,shipment:1,windowStart:1,windowEnd:1});
schema.pre("save",function(){if(!this.isNew&&this.isModified(["organization","shipment","lot","product","handlingProfile","handlingProfileVersion","handlingProfileSnapshot","caseNumber","windowStart","windowEnd","observationIds","observationCount","excursionObservationCount","excursionDurationMinutes","peakMagnitudeC","degreeMinutes","missingDataIntervals","affectedQuantity","unitOfMeasure","lotNumber","productSku","createdBy"]))throw new Error("Excursion case evidence snapshots are immutable");});
export const ShipmentExcursionCase=mongoose.models.ShipmentExcursionCase as mongoose.Model<ShipmentExcursionCaseDocument>||mongoose.model<ShipmentExcursionCaseDocument>("ShipmentExcursionCase",schema);
