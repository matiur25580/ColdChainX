import mongoose,{Schema,Types} from "mongoose";
export const facilityTypes=["warehouse","cold_storage","distribution_center","manufacturer","pharmacy","carrier_depot","other"] as const;
export interface FacilityDocument extends mongoose.Document {
 organization:Types.ObjectId;facilityCode:string;name:string;type:typeof facilityTypes[number];status:"active"|"inactive";
 address?:{line1?:string;line2?:string;city?:string;region?:string;postalCode?:string;country:string};
 timezone?:string;minTemperatureC?:number;maxTemperatureC?:number;
}
const addressSchema=new Schema({line1:{type:String,trim:true,maxlength:160},line2:{type:String,trim:true,maxlength:160},city:{type:String,trim:true,maxlength:100},region:{type:String,trim:true,maxlength:100},postalCode:{type:String,trim:true,maxlength:24},country:{type:String,trim:true,uppercase:true,required:true,maxlength:2}},{_id:false});
const facilitySchema=new Schema<FacilityDocument>({
 organization:{type:Schema.Types.ObjectId,ref:"Organization",required:true,index:true},
 facilityCode:{type:String,required:true,trim:true,uppercase:true,maxlength:40},name:{type:String,required:true,trim:true,maxlength:160},
 type:{type:String,enum:facilityTypes,required:true},status:{type:String,enum:["active","inactive"],default:"active",required:true},
 address:{type:addressSchema},timezone:{type:String,trim:true,maxlength:80},
 minTemperatureC:{type:Number,min:-100,max:100},maxTemperatureC:{type:Number,min:-100,max:100}
},{timestamps:true});
facilitySchema.index({organization:1,facilityCode:1},{unique:true});
facilitySchema.index({organization:1,type:1,status:1});
facilitySchema.pre("validate",function(next){if(this.minTemperatureC!==undefined&&this.maxTemperatureC!==undefined&&this.minTemperatureC>this.maxTemperatureC)this.invalidate("maxTemperatureC","Maximum temperature must be at least minimum temperature");next();});
export const Facility=mongoose.models.Facility as mongoose.Model<FacilityDocument>||mongoose.model<FacilityDocument>("Facility",facilitySchema);
