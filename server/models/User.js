import mongoose from "mongoose"

const userSchema = new mongoose.Schema(

{

username:{

type:String,

required:true,

unique:true,

trim:true,

minlength:3,

maxlength:20

},



email:{

type:String,

required:true,

unique:true,

trim:true,

lowercase:true

},



password:{

type:String,

required:true

},



role:{

type:String,

enum:["user","admin"],

default:"user"

},



followers:[{

type:mongoose.Schema.Types.ObjectId,

ref:"User"

}],



following:[{

type:mongoose.Schema.Types.ObjectId,

ref:"User"

}],

/* Top-4 favourite films shown on the profile */
favorites:{
type:[{
_id:false,
title:{ type:String, required:true, trim:true, maxlength:200 },
tmdbId:{ type:String, default:null },
poster:{ type:String, default:null }
}],
validate:{
validator:(list)=>list.length<=4,
message:"You can pin at most 4 favourite films"
},
default:[]
}

},

{

timestamps:true

}

)



export default mongoose.model(

"User",

userSchema

)