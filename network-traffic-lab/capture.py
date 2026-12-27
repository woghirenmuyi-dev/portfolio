"""Generate a deterministic offline Ethernet/IPv4 training capture."""
import struct, socket
from pathlib import Path

CLIENT='192.0.2.10'; SERVER='198.51.100.20'; DNS='192.0.2.53'
def checksum(data):
    if len(data)%2:data+=b'\0'
    s=sum(struct.unpack('!%dH'%(len(data)//2),data))
    while s>>16:s=(s&65535)+(s>>16)
    return (~s)&65535

def ipv4(src,dst,proto,payload,ident):
    a,b=socket.inet_aton(src),socket.inet_aton(dst)
    h=struct.pack('!BBHHHBBH4s4s',0x45,0,20+len(payload),ident%65536,0x4000,64,proto,0,a,b)
    h=h[:10]+struct.pack('!H',checksum(h))+h[12:]
    mac1=b'\x02\x00\x00\x00\x00\x01';mac2=b'\x02\x00\x00\x00\x00\x02'
    return (mac2+mac1 if src==CLIENT else mac1+mac2)+b'\x08\x00'+h+payload

def udp(src,dst,sp,dp,data,ident):
    # IPv4 UDP permits a zero checksum.
    return ipv4(src,dst,17,struct.pack('!HHHH',sp,dp,8+len(data),0)+data,ident)

def tcp(src,dst,sp,dp,seq,ack,flags,data,ident):
    h=struct.pack('!HHIIBBHHH',sp,dp,seq,ack,0x50,flags,8192,0,0)
    pseudo=socket.inet_aton(src)+socket.inet_aton(dst)+struct.pack('!BBH',0,6,len(h)+len(data))
    h=h[:16]+struct.pack('!H',checksum(pseudo+h+data))+h[18:]
    return ipv4(src,dst,6,h+data,ident)

def packets():
    for i in range(100):
        p=40000+i; tx=i+1; q=b'\x07example\x04test\x00'+struct.pack('!HH',1,1)
        yield udp(CLIENT,DNS,p,53,struct.pack('!HHHHHH',tx,0x0100,1,0,0,0)+q,i*10)
        answer=b'\xc0\x0c'+struct.pack('!HHIH',1,1,60,4)+socket.inet_aton(SERVER)
        yield udp(DNS,CLIENT,53,p,struct.pack('!HHHHHH',tx,0x8180,1,1,0,0)+q+answer,i*10+1)
        req=b'GET /demo HTTP/1.1\r\nHost: example.test\r\nConnection: close\r\n\r\n'; response=b'HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nOK'
        c,s=1000+i*1000,9000+i*1000
        specs=[(CLIENT,SERVER,p,80,c,0,2,b''),(SERVER,CLIENT,80,p,s,c+1,18,b''),(CLIENT,SERVER,p,80,c+1,s+1,16,b''),(CLIENT,SERVER,p,80,c+1,s+1,24,req),(SERVER,CLIENT,80,p,s+1,c+1+len(req),24,response),(CLIENT,SERVER,p,80,c+1+len(req),s+1+len(response),17,b''),(SERVER,CLIENT,80,p,s+1+len(response),c+2+len(req),17,b''),(CLIENT,SERVER,p,80,c+2+len(req),s+2+len(response),16,b'')]
        for j,spec in enumerate(specs,2):yield tcp(*spec,i*10+j)

def generate(path):
    with open(path,'wb') as f:
        f.write(struct.pack('<IHHIIII',0xa1b2c3d4,2,4,0,0,65535,1))
        for i,p in enumerate(packets()):f.write(struct.pack('<IIII',1767225600+i//20,(i%20)*50000,len(p),len(p))+p)
if __name__=='__main__':
    p=Path(__file__).parent/'sample'/'training.pcap';generate(p);print('Wrote 1000 synthetic packets to',p)
