import mongoose,{Schema,Types} from "mongoose";
export const shipmentStatuses=["draft","planned","ready_for_pickup","picked_up","in_transit","exception_reported","delivered","cancelled"] as const;
export interface ShipmentDocument extends mongoose.Document {
 organization:Types.ObjectId;shipmentNumber:string;product:Types.ObjectId;lot:Types.ObjectId;originFacility:Types.ObjectId;destinationFacility:Types.ObjectId;
 assignedCarrierMembership?:Types.ObjectId;createdBy:Types.ObjectId;quantity:number;unitOfMeasure:string;
 minTemperatureC:number;maxTemperatureC:number;plannedPickupAt?:Date;plannedDeliveryAt?:Date;status:typeof shipmentStatuses[number];deliveredAt?:Date;
}
const shipmentSchema=new Schema<ShipmentDocument>({
 organization:{type:Schema.Types.ObjectId,ref:"Organization",required:true,index:true},
 shipmentNumber:{type:String,required:true,trim:true,uppercase:true,maxlength:48},
 product:{type:Schema.Types.ObjectId,ref:"Product",required:true},lot:{type:Schema.Types.ObjectId,ref:"InventoryLot",required:true},
 originFacility:{type:Schema.Types.ObjectId,ref:"Facility",required:true},destinationFacility:{type:Schema.Types.ObjectId,ref:"Facility",required:true},
 assignedCarrierMembership:{type:Schema.Types.ObjectId,ref:"Membership"},createdBy:{type:Schema.Types.ObjectId,ref:"User",required:true},
 quantity:{type:Number,required:true,min:0.0001},unitOfMeasure:{type:String,required:true,trim:true,uppercase:true,maxlength:24},
 minTemperatureC:{type:Number,required:true,min:-100,max:100},maxTemperatureC:{type:Number,required:true,min:-100,max:100},
 plannedPickupAt:{type:Date},plannedDeliveryAt:{type:Date},status:{type:String,enum:shipmentStatuses,default:"draft",required:true},deliveredAt:{type:Date}
},{timestamps:true});
shipmentSchema.index({organization:1,shipmentNumber:1},{unique:true});
shipmentSchema.index({organization:1,status:1,plannedPickupAt:1});
shipmentSchema.index({organization:1,assignedCarrierMembership:1,status:1});
shipmentSchema.index({organization:1,lot:1,createdAt:-1});
shipmentSchema.pre("validate",function(next){if(this.minTemperatureC>this.maxTemperatureC)this.invalidate("maxTemperatureC","Maximum temperature must be at least minimum temperature");if(this.plannedPickupAt&&this.plannedDeliveryAt&&this.plannedDeliveryAt<this.plannedPickupAt)this.invalidate("plannedDeliveryAt","Planned delivery must not precede pickup");next();});
export const Shipment=mongoose.models.Shipment as mongoose.Model<ShipmentDocument>||mongoose.model<ShipmentDocument>("Shipment",shipmentSchema);
