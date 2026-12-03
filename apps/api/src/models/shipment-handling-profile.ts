import mongoose,{Schema,Types} from "mongoose";
export interface ShipmentHandlingProfileDocument extends mongoose.Document {
 organization:Types.ObjectId;product:Types.ObjectId;version:number;minTemperatureC:number;maxTemperatureC:number;
 maxObservationGapMinutes:number;effectiveFrom:Date;sourceReference:string;handlingNotes?:string;createdBy:Types.ObjectId;
 createdAt:Date;updatedAt:Date;
}
const schema=new Schema<ShipmentHandlingProfileDocument>({
 organization:{type:Schema.Types.ObjectId,ref:"Organization",required:true,immutable:true},
 product:{type:Schema.Types.ObjectId,ref:"Product",required:true,immutable:true},
 version:{type:Number,required:true,min:1,immutable:true},
 minTemperatureC:{type:Number,required:true,min:-100,max:100,immutable:true},
 maxTemperatureC:{type:Number,required:true,min:-100,max:100,immutable:true},
 maxObservationGapMinutes:{type:Number,required:true,min:1,max:10080,immutable:true},
 effectiveFrom:{type:Date,required:true,immutable:true},
 sourceReference:{type:String,required:true,trim:true,minlength:2,maxlength:250,immutable:true},
 handlingNotes:{type:String,trim:true,maxlength:2000,immutable:true},
 createdBy:{type:Schema.Types.ObjectId,ref:"User",required:true,immutable:true}
},{timestamps:true,versionKey:false});
schema.index({organization:1,product:1,version:1},{unique:true});
schema.index({organization:1,product:1,createdAt:-1});
schema.pre("validate",function(){if(this.minTemperatureC>this.maxTemperatureC)this.invalidate("maxTemperatureC","Maximum temperature must be at least minimum temperature.");});
export const ShipmentHandlingProfile=mongoose.models.ShipmentHandlingProfile as mongoose.Model<ShipmentHandlingProfileDocument>||mongoose.model<ShipmentHandlingProfileDocument>("ShipmentHandlingProfile",schema);
