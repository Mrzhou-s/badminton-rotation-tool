using System;
using System.Windows.Forms;
using System.Drawing;
using System.Net.Sockets;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using QRCoder;

[assembly:System.Reflection.AssemblyTitle("羽球轮转助手 · 同网扫码")]
[assembly:System.Reflection.AssemblyVersion("1.1.0.0")]
[assembly:System.Reflection.AssemblyFileVersion("1.1.0.0")]
namespace ShuttleLink {
    public sealed class Window : Form {
        public PageServer Active {get; private set;}
        readonly LocalAddress testOnly;
        readonly Color ink=Color.FromArgb(23,59,48),muted=Color.FromArgb(78,105,95),
                       green=Color.FromArgb(4,119,82),mint=Color.FromArgb(228,246,236),rust=Color.FromArgb(164,66,19);
        readonly ComboBox networks=new ComboBox();
        readonly PictureBox scan=new PictureBox();
        readonly TextBox address=new TextBox();
        readonly Label message=new Label();
        readonly Label step=new Label();
        readonly Button toggle=new Button(),copy=new Button(),refresh=new Button();
        public static Bitmap DrawCode(string text) {
            using(QRCodeGenerator maker=new QRCodeGenerator())
            using(QRCodeData data=maker.CreateQrCode(text,QRCodeGenerator.ECCLevel.M))
            using(QRCode code=new QRCode(data))
                return code.GetGraphic(8,Color.FromArgb(7,52,40),Color.White,true);
        }
        void TextAt(Label field,string title,int x,int y,int w,int h,float size,Color color,bool bold,bool center){
            field.Text=title;field.AutoSize=false;field.SetBounds(x,y,w,h);
            field.Font=new Font("Microsoft YaHei UI",size,bold?FontStyle.Bold:FontStyle.Regular,GraphicsUnit.Pixel);
            field.ForeColor=color;field.BackColor=Color.Transparent;
            field.TextAlign=center?ContentAlignment.MiddleCenter:ContentAlignment.MiddleLeft;
            Controls.Add(field);
        }
        void Style(Button item,string title,int x,int y,int w,int h,bool primary){
            item.Text=title;item.SetBounds(x,y,w,h);item.Cursor=Cursors.Hand;item.FlatStyle=FlatStyle.Flat;
            item.FlatAppearance.BorderSize=0;item.BackColor=primary?green:mint;item.ForeColor=primary?Color.White:green;
            item.Font=new Font("Microsoft YaHei UI",14,FontStyle.Bold,GraphicsUnit.Pixel);Controls.Add(item);
        }
        public Window(LocalAddress localForCheck) {
            testOnly=localForCheck;
            SuspendLayout();
            AutoScaleDimensions=new SizeF(96,96);AutoScaleMode=AutoScaleMode.Dpi;
            Text="羽毛球多人轮转助手 1.1  ·  同网扫码";
            StartPosition=FormStartPosition.CenterScreen;
            MaximizeBox=false;FormBorderStyle=FormBorderStyle.FixedSingle;
            ClientSize=new Size(480,608);BackColor=Color.White;
            DoubleBuffered=true;Font=new Font("Microsoft YaHei UI",14,FontStyle.Regular,GraphicsUnit.Pixel);
            ForeColor=ink;
            TextAt(new Label(),"羽球轮转助手   /   1.1",24,14,430,23,13,green,true,false);
            TextAt(new Label(),"用手机打开完整版",23,40,430,37,24,ink,true,false);
            TextAt(new Label(),"让手机和电脑连上同一个可信 Wi-Fi，再选择电脑地址。",24,81,432,24,14,muted,false,false);
            networks.SetBounds(26,117,346,32);networks.DropDownStyle=ComboBoxStyle.DropDownList;
            networks.AccessibleName="当前电脑的局域网地址";
            networks.Font=new Font("Microsoft YaHei UI",15,FontStyle.Regular,GraphicsUnit.Pixel);
            Controls.Add(networks);
            Style(refresh,"刷新",380,116,74,30,false);
            TextAt(step,"",22,154,436,40,15,ink,true,true);
            scan.SetBounds(127,193,226,226);scan.SizeMode=PictureBoxSizeMode.Zoom;scan.BackColor=Color.White;
            scan.AccessibleName="当前网页的二维码";Controls.Add(scan);
            address.ReadOnly=true;address.SetBounds(30,421,420,27);address.TextAlign=HorizontalAlignment.Center;
            address.Font=new Font("Consolas",17,FontStyle.Bold,GraphicsUnit.Pixel);address.BorderStyle=BorderStyle.None;
            address.ForeColor=green;address.BackColor=Color.White;address.AccessibleName="手机打开的链接";Controls.Add(address);
            Style(toggle,"开启扫码",26,460,264,46,true);Style(copy,"复制链接",299,460,155,46,false);
            TextAt(message,"",24,511,432,47,13,muted,false,false);
            TextAt(new Label(),"只提供应用页面。名单和比分保存在各自浏览器中。",24,563,432,26,13,muted,false,false);
            refresh.Click+=delegate{Reload();};
            copy.Click+=delegate{CopyAddress();};
            toggle.Click+=delegate{if(Active==null)BeginServing();else EndServing();};
            FormClosed+=delegate{EndServing();};
            AcceptButton=toggle;
            ResumeLayout(true);
            Reload();
        }
        void Reload(){
            if(Active!=null)return;
            networks.Items.Clear();
            if(testOnly!=null)networks.Items.Add(testOnly);
            else try{foreach(var choice in LocalAddress.Available())networks.Items.Add(choice);}catch(System.Net.NetworkInformation.NetworkInformationException){}
            if(networks.Items.Count>0)networks.SelectedIndex=0;
            PaintState();
        }
        void CopyAddress(){
            if(Active==null)return;
            try{Clipboard.SetText(Active.Url);message.Text="链接已复制。也可以在手机浏览器输入上方地址。";}
            catch(ExternalException){address.SelectAll();address.Focus();message.Text="请在地址栏按 Ctrl+C 复制。";}
        }
        void PaintState(){
            bool online=Active!=null,available=networks.Items.Count>0;
            networks.Enabled=!online;refresh.Enabled=!online;
            toggle.Text=online?"停止扫码":"开启扫码";
            toggle.BackColor=online?ink:green;
            toggle.Enabled=online||available;
            copy.Enabled=online;
            message.ForeColor=available?muted:rust;
            step.Text=online?"用微信扫一扫，或在手机浏览器输入地址":available?"点「开启扫码」生成二维码":"请先连接 Wi-Fi，然后点刷新";
            message.Text=online?"想带去球馆，可在手机网页的「?」里保存离线版。刷新和下载时请保持此窗口开启。":available?"开启时，仅在所选局域网地址提供页面。关闭窗口即停止。请勿在公共网络上开启。":"目前没有可用的局域网地址。也可以直接用支持网页脚本的浏览器打开 HTML 文件。";
            address.Text=online?Active.Url:"";
            if(scan.Image!=null){Image old=scan.Image;scan.Image=null;old.Dispose();}
            scan.Visible=online;
            if(online)scan.Image=DrawCode(Active.Url);
            Invalidate();
        }
        protected override void OnPaint(PaintEventArgs e){
            base.OnPaint(e);
            if(Active!=null)return;
            Graphics g=e.Graphics;var r=scan.Bounds;float size=r.Width/226f;
            g.SmoothingMode=System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
            g.TranslateTransform(r.X,r.Y);g.ScaleTransform(size,size);
            using(var bg=new SolidBrush(Color.FromArgb(242,249,245))) g.FillEllipse(bg,18,18,190,190);
            using(Pen outline=new Pen(green,5))
            using(Pen seam=new Pen(Color.FromArgb(244,113,44),6)){
                g.TranslateTransform(114,111);g.RotateTransform(36);
                var pts=new[]{new Point(-16,27),new Point(-42,-53),new Point(42,-53),new Point(16,27),new Point(-16,27)};
                g.DrawLines(outline,pts);g.DrawLine(outline,-6,27,-14,-53);g.DrawLine(outline,6,27,14,-53);
                g.DrawLine(outline,-35,-31,35,-31);g.DrawArc(outline,-16,20,32,33,0,180);
                g.DrawLine(seam,-19,28,19,28);
            }
        }
        public void BeginServing(){
            LocalAddress local=networks.SelectedItem as LocalAddress;
            if(local==null||Active!=null)return;
            try{Active=new PageServer(local);PaintState();}
            catch(Exception e){
                EndServing();
                message.ForeColor=rust;
                message.Text=e is SocketException?"无法使用此地址。请关闭重复打开的扫码工具，检查网卡后重试。":"未能生成二维码。请先解压完整文件夹，确保 QRCoder.dll 在程序旁。";
            }
        }
        public void EndServing(){
            if(Active!=null){Active.Dispose();Active=null;PaintState();}
        }
        protected override void Dispose(bool disposing){
            if(disposing&&Active!=null){Active.Dispose();Active=null;}
            if(disposing&&scan.Image!=null){scan.Image.Dispose();scan.Image=null;}
            base.Dispose(disposing);
        }
        [STAThread]
        static void Main(){
            Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new Window(null));
        }
    }
}
