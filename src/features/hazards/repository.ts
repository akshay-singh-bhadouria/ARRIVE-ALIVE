import {maxReports,state,validate,type Report} from './model.ts'

export interface HazardRepository {
  list(now:number):Promise<Report[]>
  save(records:Report[],previous?:Report):Promise<void>
  remove(report:Report):Promise<void>
  reset():Promise<void>
}

function open(){
  return new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open('arrive-alive-hazards',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('reports',{keyPath:'id'})
    request.onblocked=()=>reject(Error('Storage upgrade blocked. Close other tabs.'))
    request.onerror=()=>reject(request.error)
    request.onsuccess=()=>resolve(request.result)
  })
}
async function transaction<T>(work:(store:IDBObjectStore,done:(result:T)=>void,abort:(reason:string)=>void)=>void){
  const db=await open()
  try{
    return await new Promise<T>((resolve,reject)=>{
      const tx=db.transaction('reports','readwrite')
      let result:T,reason=''
      tx.oncomplete=()=>resolve(result)
      tx.onabort=()=>reject(Error(reason||'Storage operation failed. Refresh and retry.'))
      work(tx.objectStore('reports'),value=>{result=value},message=>{reason=message;tx.abort()})
    })
  }finally{db.close()}
}

export const localRepository:HazardRepository={
  list(now){
    return transaction<Report[]>((store,done,abort)=>{
      const request=store.getAll()
      request.onsuccess=()=>{
        try{
          const records=request.result.map(raw=>{
            const record=validate(raw,Math.max(now,Date.now()))
            if(raw.status!==state(record,now))store.put(record)
            return record
          })
          done(records.sort((a,b)=>b.observed-a.observed))
        }catch{abort('Cannot validate stored reports. Check device time or reset local reports.')}
      }
    })
  },
  save(records,previous){
    return transaction<void>((store,done,abort)=>{
      if(previous){
        const request=store.get(previous.id)
        request.onsuccess=()=>{
          if(records.length!==1 || records[0].id!==previous.id || request.result?.updated!==previous.updated ||
            request.result.source!=='local')return abort('Report changed or read-only. Reload before editing.')
          store.put(records[0])
          done()
        }
      }else{
        const count=store.count()
        count.onsuccess=()=>{
          if(count.result+records.length>maxReports)return abort('Storage limit of 1,000 reports reached')
          for(const record of records)store.add(record)
          done()
        }
      }
    })
  },
  remove(report){
    return transaction<void>((store,done,abort)=>{
      const request=store.get(report.id)
      request.onsuccess=()=>{
        if(request.result?.updated!==report.updated)return abort('Report changed. Reload before deleting.')
        store.delete(report.id)
        done()
      }
    })
  },
  reset(){return transaction<void>((store,done)=>{store.clear();done()})},
}
