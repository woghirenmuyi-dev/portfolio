// The personal server only reads known Brightspace iCal endpoints. Never forward
// arbitrary URLs, credentials, cookies, redirects, or feed URLs to logs.
export function validateD2LFeed(value,hosts=['kennesaw.view.usg.edu']){
 let url;try{url=new URL(String(value).replace(/^webcal:/i,'https:'));}catch{throw Error('Paste a valid Brightspace calendar subscription URL.');}
 if(url.protocol!=='https:'||url.username||url.password||url.port||url.hash||!hosts.includes(url.hostname)||url.pathname!=='/d2l/le/calendar/feed/user/feed.ics'||!url.search)throw Error('Use the private Brightspace calendar subscription URL for an approved school.');
 return url.href;
}
export async function getD2LCalendar(value,fetcher=fetch,hosts){
 const url=validateD2LFeed(value,hosts);
 const result=await fetcher(url,{redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',headers:{Accept:'text/calendar'},signal:AbortSignal.timeout(15000)});
 if(!result.ok||!result.body)throw Error('D2L calendar unavailable. Verify the subscription link.');
 const reader=result.body.getReader(),decoder=new TextDecoder();let size=0,text='';
 try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>2_000_000)throw Error('Calendar is too large.');text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}
 finally{await reader.cancel().catch(()=>{});}
 if(!/^\s*(?:\uFEFF)?BEGIN:VCALENDAR\b/i.test(text))throw Error('D2L did not return an iCalendar feed.');
 return text;
}
