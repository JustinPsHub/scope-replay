// Compare original text snapshots so v1 backups and existing saves need no migration.
export function createWorkspaceStorage(getStorage, key, locks){
 let snapshot=null,available=true;
 function load(){
  try{snapshot=getStorage().getItem(key);available=true;return snapshot;}
  catch{available=false;return null;}
 }
 function wasChanged(raw){return raw!==snapshot;}
 async function save(raw){
  const commit=()=>{
   try{
    const storage=getStorage();
    if(wasChanged(storage.getItem(key)))return 'conflict';
    storage.setItem(key,raw);
    snapshot=raw;available=true;return 'saved';
   }catch{available=false;return 'memory';}
  };
  // Encryption / sync are deliberately not features. This lock prevents
  // simultaneous cooperating tabs writing together, when supported.
  if(locks?.request){
   try{return await locks.request(key,commit);}
   catch{return commit();}
  }
  return commit();
 }
 return {load,wasChanged,save,get available(){return available;}};
}
