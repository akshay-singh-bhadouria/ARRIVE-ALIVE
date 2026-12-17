// Count decoded bytes so compressed responses cannot evade the planning budget.
export async function boundedJson(response:Response,maxBytes:number){
  const reader=response.body?.getReader()
  if(!reader)throw Error('Missing provider response')
  let size=0,text=''
  const decoder=new TextDecoder()
  try{
    for(;;){
      const {value,done}=await reader.read()
      if(done)break
      size+=value.byteLength
      if(size>maxBytes){
        await reader.cancel()
        throw Error('Provider response exceeds the size budget.')
      }
      text+=decoder.decode(value,{stream:true})
    }
    return JSON.parse(text+decoder.decode())
  }finally{reader.releaseLock()}
}

