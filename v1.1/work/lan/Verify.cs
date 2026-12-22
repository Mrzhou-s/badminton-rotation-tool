using System;
using System.IO;
using System.Drawing;
using System.Windows.Forms;
using System.Net;
using System.Threading;
using ShuttleLink;

class Verify {
 static void Ensure(bool ok,string msg) {if(!ok)throw new Exception(msg);}
 static void Capture(Form f,string name){
   using(Bitmap b=new Bitmap(f.Width,f.Height)) {
     f.DrawToBitmap(b,new Rectangle(0,0,b.Width,b.Height));
     b.Save(name,System.Drawing.Imaging.ImageFormat.Png);
   }
 }
 [STAThread]
 static int Main(){
    Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
    LocalAddress a=new LocalAddress(IPAddress.Parse("192.168.5.3"),IPAddress.Parse("255.255.255.0"),"测试",true);
    Ensure(a.CanRead(IPAddress.Parse("192.168.5.9")),"local client");
    Ensure(!a.CanRead(IPAddress.Parse("192.168.4.9")),"other network");
    Ensure(!a.CanRead(IPAddress.Parse("8.8.8.8")),"outside");
    Ensure(!LocalAddress.PrivateV4(IPAddress.Any),"wildcard");
    Ensure(!LocalAddress.PrivateV4(IPAddress.Parse("172.32.1.2")),"reserved range");
    Ensure(LocalAddress.PrivateV4(IPAddress.Parse("172.31.1.2")),"private range");
    LocalAddress local=new LocalAddress(IPAddress.Loopback,IPAddress.Parse("255.0.0.0"),"本机测试",true);
    using(Window w=new Window(local)){
      w.ShowInTaskbar=false;w.StartPosition=FormStartPosition.Manual;w.Location=new Point(-30000,-30000);w.Opacity=0;w.Show();Application.DoEvents();
      Capture(w,"before.png"); w.BeginServing();Ensure(w.Active!=null,"start");
      Application.DoEvents();Capture(w,"during.png");
      using(Image qr=Window.DrawCode(w.Active.Url))qr.Save("code.png",System.Drawing.Imaging.ImageFormat.Png);
      Console.WriteLine(w.Active.Url);Console.Out.Flush();
      for(int i=0;i<1800&&!File.Exists("stop.txt");i++){Thread.Sleep(100);Application.DoEvents();}
      w.EndServing(); Ensure(w.Active==null,"end");
      w.BeginServing();Ensure(w.Active!=null,"restart");w.EndServing();
    }
    Console.WriteLine("STOP OK");return 0;
 }
}
