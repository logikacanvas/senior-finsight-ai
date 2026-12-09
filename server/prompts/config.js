"use strict";
// Editable prompts. Source-controlled defaults plus optional Cloudflare runtime override.
// Only wording/length can be tuned. Evidence and safety rules remain fixed in code.
const defaults=require("./tuning.json");
const schema={
 explanation:{style:900,examples:600,length_words:[40,140]},
 followup:{style:900,length_words:[35,140]},
 recap:{style:900,length_words:[40,170]}
};
function pick(value,category,key,def){
 const rule=schema[category][key];
 if(typeof rule==="number"){
  if(typeof value!=="string"||!value.trim()||value.length>rule)return def;
  return value.trim();
 }
 if(!Number.isInteger(value)||value<rule[0]||value>rule[1])return def;
 return value;
}
function getTuning(env={}){
 let override=null;
 const raw=env?.PROMPT_TUNING_JSON;
 if(typeof raw==="string"&&raw.length>0&&raw.length<=5000){
  try{const value=JSON.parse(raw);if(value&&typeof value==="object"&&!Array.isArray(value))override=value;}catch{}
 }
 const result={version:String(defaults.version)};
 for(const category of Object.keys(schema)){
  result[category]={};
  for(const key of Object.keys(schema[category])){
   result[category][key]=pick(override?.[category]?.[key],category,key,defaults[category][key]);
  }
  Object.freeze(result[category]);
 }
 return Object.freeze(result);
}
module.exports={getTuning,defaults};