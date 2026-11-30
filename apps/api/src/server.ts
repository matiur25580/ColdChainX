import {app} from "./app.js";
import {connectDatabase} from "./config/database.js";
import {env} from "./config/env.js";
async function start():Promise<void>{await connectDatabase();app.listen(env.PORT,()=>console.info(`ColdChainX API listening on port ${env.PORT}`));}
start().catch((error:unknown)=>{console.error("Unable to start ColdChainX API",error);process.exit(1);});
