import mongoose,{Schema,Types} from "mongoose";
export const lotStatuses=["released","quarantined","expired","depleted"] as const;
export interface InventoryLotDocument extends mongoose.Document {
 organization:Types.ObjectId;product:Types.ObjectId;facility:Types.ObjectId;lotNumber:string;manufacturedAt?:Date;expiryDate:Date;
 quantity:number;reservedQuantity:number;unitOfMeasure:string;status:typeof lotStatuses[number];notes?:string;
}
const lotSchema=new Schema<InventoryLotDocument>({
 organization:{type:Schema.Types.ObjectId,ref:"Organization",required:true,index:true},
 product:{type:Schema.Types.ObjectId,ref:"Product",required:true},facility:{type:Schema.Types.ObjectId,ref:"Facility",required:true},
 lotNumber:{type:String,required:true,trim:true,uppercase:true,maxlength:60},manufacturedAt:{type:Date},expiryDate:{type:Date,required:true},
 quantity:{type:Number,required:true,min:0},reservedQuantity:{type:Number,required:true,min:0,default:0},unitOfMeasure:{type:String,required:true,trim:true,uppercase:true,maxlength:24},
 status:{type:String,enum:lotStatuses,default:"released",required:true},notes:{type:String,trim:true,maxlength:2000}
},{timestamps:true});
lotSchema.index({organization:1,product:1,lotNumber:1},{unique:true});
lotSchema.index({organization:1,facility:1,status:1,expiryDate:1});
lotSchema.index({organization:1,expiryDate:1,status:1});
lotSchema.pre("validate",function(next){if(this.manufacturedAt&&this.expiryDate<=this.manufacturedAt)this.invalidate("expiryDate","Expiry date must be after manufacture date");if(this.reservedQuantity>this.quantity)this.invalidate("reservedQuantity","Reserved quantity cannot exceed total quantity");next();});
export const InventoryLot=mongoose.models.InventoryLot as mongoose.Model<InventoryLotDocument>||mongoose.model<InventoryLotDocument>("InventoryLot",lotSchema);
