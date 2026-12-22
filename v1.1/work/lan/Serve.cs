using System;
using System.IO;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Collections.Generic;
using System.Linq;

namespace ShuttleLink {
    public sealed class LocalAddress {
        public readonly IPAddress Address, Mask;
        public readonly string Caption;
        public readonly bool Main;
        public static bool PrivateV4(IPAddress ip) {
            if (ip == null || ip.AddressFamily != AddressFamily.InterNetwork) return false;
            byte[] x = ip.GetAddressBytes();
            return x[0]==10 || (x[0]==192 && x[1]==168) || (x[0]==172 && x[1]>=16 && x[1]<=31);
        }
        public LocalAddress(IPAddress ip, IPAddress mask, string label, bool preferred) {
            if (ip.AddressFamily != AddressFamily.InterNetwork || (!PrivateV4(ip) && !IPAddress.IsLoopback(ip))) throw new ArgumentException("请选择局域网地址");
            if (mask==null || mask.AddressFamily!=AddressFamily.InterNetwork || mask.Equals(IPAddress.Any)) throw new ArgumentException("此网卡没有可用的子网信息");
            Address=ip; Mask=mask; Caption=label; Main=preferred;
        }
        public bool CanRead(IPAddress peer) {
            if (IPAddress.IsLoopback(Address)) return peer.AddressFamily==AddressFamily.InterNetwork && IPAddress.IsLoopback(peer);
            if (!PrivateV4(peer)) return false;
            byte[] a=Address.GetAddressBytes(),b=peer.GetAddressBytes(),m=Mask.GetAddressBytes();
            for(int i=0;i<4;i++) if((a[i]&m[i])!=(b[i]&m[i])) return false;
            return true;
        }
        public static List<LocalAddress> Available() {
            List<LocalAddress> list=new List<LocalAddress>();
            foreach(var card in NetworkInterface.GetAllNetworkInterfaces()) {
                if(card.OperationalStatus!=OperationalStatus.Up || card.NetworkInterfaceType==NetworkInterfaceType.Loopback || card.NetworkInterfaceType==NetworkInterfaceType.Tunnel) continue;
                try {
                    var net=card.GetIPProperties();
                    bool preferred=net.GatewayAddresses.Any(g=>g.Address.AddressFamily==AddressFamily.InterNetwork && !g.Address.Equals(IPAddress.Any));
                    foreach(var addr in net.UnicastAddresses) {
                        if(!PrivateV4(addr.Address)||addr.IPv4Mask==null||addr.IPv4Mask.Equals(IPAddress.Any))continue;
                        list.Add(new LocalAddress(addr.Address,addr.IPv4Mask,card.Name,preferred));
                    }
                } catch(NetworkInformationException) { }
            }
            return list.OrderByDescending(x=>x.Main).ToList();
        }
        public override string ToString(){return Address.ToString()+"   ·   "+Caption;}
    }

    // Serves one immutable embedded file. No disk paths, cookies, request body
    // handling, URL parameter storage or access log. Never binds a wildcard.
    public sealed class PageServer : IDisposable {
        public const int Port=18688;
        static readonly byte[] content=ReadApp();
        static readonly byte[] empty=new byte[0];
        readonly TcpListener listener;
        readonly LocalAddress chosen;
        readonly string host;
        readonly object gate=new object();
        readonly HashSet<TcpClient> connections=new HashSet<TcpClient>();
        volatile bool stopping;
        readonly Thread service;
        public string Url { get {return "http://"+host+"/";} }
        static byte[] ReadApp() {
            using (Stream source=typeof(PageServer).Assembly.GetManifestResourceStream("app.html"))
            using (MemoryStream ms=new MemoryStream()) { source.CopyTo(ms); return ms.ToArray(); }
        }
        public PageServer(LocalAddress local) {
            chosen=local;
            listener=new TcpListener(local.Address,IPAddress.IsLoopback(local.Address)?0:Port);
            listener.ExclusiveAddressUse=true;
            try {
                listener.Start(12);
                host=local.Address.ToString()+":"+((IPEndPoint)listener.LocalEndpoint).Port;
                service=new Thread(Accept);service.IsBackground=true;service.Start();
            }catch{ listener.Stop();throw; }
        }
        void Accept() {
            while (!stopping) {
                TcpClient client;
                try{ client=listener.AcceptTcpClient(); }
                catch(ObjectDisposedException){return;}
                catch(SocketException){ if(stopping)return;Thread.Sleep(100);continue; }
                try {
                    if(!chosen.CanRead(((IPEndPoint)client.Client.RemoteEndPoint).Address)){client.Close();continue;}
                    lock(gate){
                        if(stopping || connections.Count>=16){client.Close();continue;}
                        connections.Add(client);
                    }
                    ThreadPool.QueueUserWorkItem(Respond,client);
                }catch(SocketException){client.Close();}
                catch(ObjectDisposedException){client.Close();}
            }
        }
        void Respond(object state){
            TcpClient client=(TcpClient)state;
            try {
                client.ReceiveTimeout=3500;client.SendTimeout=4500;
                using(NetworkStream stream=client.GetStream()){
                    var deadline=DateTime.UtcNow.AddSeconds(6);
                    byte[] input=new byte[12288];int n=0;
                    while(n<input.Length && DateTime.UtcNow<deadline){
                        int more=stream.Read(input,n,input.Length-n);
                        if (more<=0)return;
                        n+=more;
                        string raw=Encoding.ASCII.GetString(input,0,n);
                        int end=raw.IndexOf("\r\n\r\n",StringComparison.Ordinal);
                        if(end<0) continue;
                        var lines=raw.Substring(0,end).Split(new string[]{"\r\n"},StringSplitOptions.None);
                        var request=lines[0].Split(' ');
                        if(request.Length!=3 || !(request[2]=="HTTP/1.0" || request[2]=="HTTP/1.1")){Reply(stream,"400 Bad Request",empty,false);return;}
                        var hosts=lines.Where(s=>s.StartsWith("Host:",StringComparison.OrdinalIgnoreCase)).ToArray();
                        if(hosts.Length!=1 || hosts[0].Substring(5).Trim()!=host){Reply(stream,"403 Forbidden",empty,false);return;}
                        bool head=request[0]=="HEAD";
                        if(!head&&request[0]!="GET"){Reply(stream,"405 Method Not Allowed",empty,false);return;}
                        string path=request[1].Split('?')[0];
                        if(path!="/" && path!="/index.html" && path!="/offline.html"){Reply(stream,"404 Not Found",empty,false);return;}
                        Reply(stream,"200 OK",content,head,path=="/offline.html");return;
                    }
                    Reply(stream,"431 Request Header Fields Too Large",empty,false);
                }
            } catch(IOException) { } catch(SocketException) { } catch(ObjectDisposedException) { } catch(InvalidOperationException) { }
            finally{lock(gate)connections.Remove(client);client.Close();}
        }
        static void Reply(NetworkStream stream,string status,byte[] data,bool head,bool attachment=false){
            string headers="HTTP/1.1 "+status+"\r\nContent-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nX-Content-Type-Options: nosniff\r\nContent-Length: "+data.Length+"\r\nConnection: close\r\n\r\n";
            if(attachment)headers=headers.Replace("Cache-Control:","Content-Disposition: attachment; filename=\"badminton-1.1.html\"; filename*=UTF-8''"+Uri.EscapeDataString("羽毛球多人轮转助手-1.1.html")+"\r\nCache-Control:");
            byte[] response=Encoding.ASCII.GetBytes(headers);
            stream.Write(response,0,response.Length);
            if(!head && data.Length>0)stream.Write(data,0,data.Length);
        }
        public void Dispose(){
            if(stopping)return;
            stopping=true;
            listener.Stop();
            lock(gate){foreach(TcpClient c in connections)c.Close();}
            service.Join(700);
        }
    }
}
