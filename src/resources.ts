/** Web builds use ordinary cacheable files. The portable edition embeds the same
 * files as a data block and lazily materializes same-origin object URLs. */
let archive:Record<string,string>|undefined
const link=new Map<string,string>()
export function asset(path:string) {
  if(archive===undefined){
    const block=document.getElementById('orla-data')
    archive=block?JSON.parse(block.textContent!):{}
    block?.remove()
  }
  if(link.has(path))return link.get(path)!
  const item=archive![path]
  if(!item)return import.meta.env.BASE_URL+path
  const colon=item.indexOf(':')
  const bytes=Uint8Array.from(atob(item.slice(colon+1)),c=>c.charCodeAt(0))
  const url=URL.createObjectURL(new Blob([bytes],{type:item.slice(0,colon)}))
  link.set(path,url)
  delete archive![path]
  return url
}
