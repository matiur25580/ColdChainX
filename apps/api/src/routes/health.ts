import {Router} from "express";
import mongoose from "mongoose";
export const healthRouter=Router();
healthRouter.get("/",(_req,res)=>res.status(200).json({data:{status:"ok",service:"coldchainx-api",database:mongoose.connection.readyState===1?"connected":"not_connected"}}));
