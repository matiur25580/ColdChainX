import mongoose,{Schema,Types} from "mongoose";
export const productCategories=["pharmaceutical","biologic","vaccine","food","other"] as const;
export interface ProductDocument extends mongoose.Document {
 organization:Types.ObjectId;sku:string;name:string;category:typeof productCategories[number];description?:string;
 minStorageTempC:number;maxStorageTempC:number;unitOfMeasure:string;handlingInstructions?:string;status:"active"|"inactive";
}
const productSchema=new Schema<ProductDocument>({
 organization:{type:Schema.Types.ObjectId,ref:"Organization",required:true,index:true},
 sku:{type:String,required:true,trim:true,uppercase:true,maxlength:40},name:{type:String,required:true,trim:true,maxlength:160},
 category:{type:String,enum:productCategories,required:true},description:{type:String,trim:true,maxlength:3000},
 minStorageTempC:{type:Number,required:true,min:-100,max:100},maxStorageTempC:{type:Number,required:true,min:-100,max:100},
 unitOfMeasure:{type:String,required:true,trim:true,uppercase:true,maxlength:24},handlingInstructions:{type:String,trim:true,maxlength:3000},
 status:{type:String,enum:["active","inactive"],default:"active",required:true}
},{timestamps:true});
productSchema.index({organization:1,sku:1},{unique:true});
productSchema.index({organization:1,category:1,status:1});
productSchema.pre("validate",function(next){if(this.minStorageTempC>this.maxStorageTempC)this.invalidate("maxStorageTempC","Maximum storage temperature must be at least minimum temperature");next();});
export const Product=mongoose.models.Product as mongoose.Model<ProductDocument>||mongoose.model<ProductDocument>("Product",productSchema);
