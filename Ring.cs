using System;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Shapes;
using System.Windows.Input;

namespace Pulpit4;
public sealed class Ring : Grid
{
    readonly Path arc = new(){StrokeThickness=6, StrokeStartLineCap=PenLineCap.Round,StrokeEndLineCap=PenLineCap.Round};
    readonly TextBlock number = new(){FontSize=21,FontWeight=FontWeights.SemiBold,HorizontalAlignment=HorizontalAlignment.Center};
    readonly TextBlock caption = new(){FontSize=11,HorizontalAlignment=HorizontalAlignment.Center};
    readonly bool dial;
    double? current;
    public Action<int>? Changed;
    public Ring(string name,Brush accent,bool adjustable=false){
        dial=adjustable;Width=Height=90;Background=Brushes.Transparent;
        var track=new Ellipse{Margin=new Thickness(5),Fill=new SolidColorBrush(Color.FromRgb(22,31,29)),Stroke=new SolidColorBrush(Color.FromRgb(52,65,58)),StrokeThickness=6};
        Children.Add(track);arc.Stroke=accent;Children.Add(arc);
        var labels=new StackPanel{VerticalAlignment=VerticalAlignment.Center};
        caption.Text=name;caption.Foreground=accent;labels.Children.Add(number);labels.Children.Add(caption);Children.Add(labels);
        Set(null);
        if(!dial)return;
        Focusable=true;Cursor=Cursors.Hand;
        TouchDown+=(_,e)=>{e.Handled=true;CaptureTouch(e.TouchDevice);Adjust(e.GetTouchPoint(this).Position);};
        TouchMove+=(_,e)=>{if(e.TouchDevice.Captured==this){e.Handled=true;Adjust(e.GetTouchPoint(this).Position);}};
        TouchUp+=(_,e)=>{e.Handled=true;ReleaseTouchCapture(e.TouchDevice);};
        MouseLeftButtonDown+=(_,e)=>{Focus();CaptureMouse();Adjust(e.GetPosition(this));e.Handled=true;};
        MouseMove+=(_,e)=>{if(IsMouseCaptured)Adjust(e.GetPosition(this));};
        MouseLeftButtonUp+=(_,_)=>ReleaseMouseCapture();
        KeyDown+=(_,e)=>{int step=e.Key switch{Key.Up or Key.Right=>1,Key.Down or Key.Left=>-1,_=>0};if(step!=0){Change((current??0)+step);e.Handled=true;}};
    }
    void Change(double value){
        int next=(int)Math.Round(Math.Clamp(value,0,100));
        if(current!=next){Set(next);Changed?.Invoke(next);}
    }
    void Adjust(Point point){
        double x=point.X-45,y=point.Y-45;
        if(x*x+y*y<64)return;
        Change((Math.Atan2(x,-y)*180/Math.PI+135)/270*100);
    }
    static Point At(double angle)=>new(45+37*Math.Sin(angle*Math.PI/180),45-37*Math.Cos(angle*Math.PI/180));
    public void Set(double? value){
        current=value;number.Text=value.HasValue?$"{value:0}%":"—";
        double angle=(dial?270:359.99)*Math.Clamp(value??0,0,100)/100;
        double start=dial?-135:0;
        var geometry=new StreamGeometry();
        if(angle>0){using var g=geometry.Open();g.BeginFigure(At(start),false,false);g.ArcTo(At(start+angle),new Size(37,37),0,angle>180,SweepDirection.Clockwise,true,false);}
        arc.Data=geometry;
    }
}
