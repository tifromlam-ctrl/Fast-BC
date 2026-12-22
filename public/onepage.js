/* Fast Redução de Custo: one page report of an idea, A4 landscape, in vector form (V7.4).
   layout(model) places every box, text, line and QR module in millimetres on the printable area
   (277 x 190 mm: A4 landscape less 10 mm margins). The same layout is drawn as SVG (screen preview and
   the browser's print) and with jsPDF (vector PDF where printing is blocked), so both match. Text is
   wrapped with Helvetica's widths, the font of both outputs. The model holds text that is already
   formatted (currency, dates); this file does no business calculation.
   QR codes: qrcode-generator, Copyright (c) 2009 Kazuhiko Arase, licensed under the MIT license
   (http://www.opensource.org/licenses/mit-license.php, https://github.com/kazuhikoarase/qrcode-generator). */
(function () {
  'use strict';
  const QRGEN=(function(){var J=(function(){var N=function(x,w){var g=236,l=17,n=x,s=O[w],t=null,r=0,h=null,i=[],v={},_=function(a,f){r=n*4+17,t=(function(e){for(var u=new Array(e),o=0;o<e;o+=1){u[o]=new Array(e);for(var d=0;d<e;d+=1)u[o][d]=null}return u})(r),B(0,0),B(r-7,0),B(0,r-7),D(),b(),m(a,f),n>=7&&I(a),h==null&&(h=ar(n,s,i)),U(h,f)},B=function(a,f){for(var e=-1;e<=7;e+=1)if(!(a+e<=-1||r<=a+e))for(var u=-1;u<=7;u+=1)f+u<=-1||r<=f+u||(0<=e&&e<=6&&(u==0||u==6)||0<=u&&u<=6&&(e==0||e==6)||2<=e&&e<=4&&2<=u&&u<=4?t[a+e][f+u]=!0:t[a+e][f+u]=!1)},y=function(){for(var a=0,f=0,e=0;e<8;e+=1){_(!0,e);var u=k.getLostPoint(v);(e==0||a>u)&&(a=u,f=e)}return f},b=function(){for(var a=8;a<r-8;a+=1)t[a][6]==null&&(t[a][6]=a%2==0);for(var f=8;f<r-8;f+=1)t[6][f]==null&&(t[6][f]=f%2==0)},D=function(){for(var a=k.getPatternPosition(n),f=0;f<a.length;f+=1)for(var e=0;e<a.length;e+=1){var u=a[f],o=a[e];if(t[u][o]==null)for(var d=-2;d<=2;d+=1)for(var c=-2;c<=2;c+=1)d==-2||d==2||c==-2||c==2||d==0&&c==0?t[u+d][o+c]=!0:t[u+d][o+c]=!1}},I=function(a){for(var f=k.getBCHTypeNumber(n),e=0;e<18;e+=1){var u=!a&&(f>>e&1)==1;t[Math.floor(e/3)][e%3+r-8-3]=u}for(var e=0;e<18;e+=1){var u=!a&&(f>>e&1)==1;t[e%3+r-8-3][Math.floor(e/3)]=u}},m=function(a,f){for(var e=s<<3|f,u=k.getBCHTypeInfo(e),o=0;o<15;o+=1){var d=!a&&(u>>o&1)==1;o<6?t[o][8]=d:o<8?t[o+1][8]=d:t[r-15+o][8]=d}for(var o=0;o<15;o+=1){var d=!a&&(u>>o&1)==1;o<8?t[8][r-o-1]=d:o<9?t[8][15-o-1+1]=d:t[8][15-o-1]=d}t[r-8][8]=!a},U=function(a,f){for(var e=-1,u=r-1,o=7,d=0,c=k.getMaskFunction(f),p=r-1;p>0;p-=2)for(p==6&&(p-=1);;){for(var T=0;T<2;T+=1)if(t[u][p-T]==null){var C=!1;d<a.length&&(C=(a[d]>>>o&1)==1);var A=c(u,p-T);A&&(C=!C),t[u][p-T]=C,o-=1,o==-1&&(d+=1,o=7)}if(u+=e,u<0||r<=u){u-=e,e=-e;break}}},H=function(a,f){for(var e=0,u=0,o=0,d=new Array(f.length),c=new Array(f.length),p=0;p<f.length;p+=1){var T=f[p].dataCount,C=f[p].totalCount-T;u=Math.max(u,T),o=Math.max(o,C),d[p]=new Array(T);for(var A=0;A<d[p].length;A+=1)d[p][A]=255&a.getBuffer()[A+e];e+=T;var P=k.getErrorCorrectPolynomial(C),R=K(d[p],P.getLength()-1),X=R.mod(P);c[p]=new Array(P.getLength()-1);for(var A=0;A<c[p].length;A+=1){var Z=A+X.getLength()-c[p].length;c[p][A]=Z>=0?X.getAt(Z):0}}for(var $=0,A=0;A<f.length;A+=1)$+=f[A].totalCount;for(var G=new Array($),Q=0,A=0;A<u;A+=1)for(var p=0;p<f.length;p+=1)A<d[p].length&&(G[Q]=d[p][A],Q+=1);for(var A=0;A<o;A+=1)for(var p=0;p<f.length;p+=1)A<c[p].length&&(G[Q]=c[p][A],Q+=1);return G},ar=function(a,f,e){for(var u=Y.getRSBlocks(a,f),o=S(),d=0;d<e.length;d+=1){var c=e[d];o.put(c.getMode(),4),o.put(c.getLength(),k.getLengthInBits(c.getMode(),a)),c.write(o)}for(var p=0,d=0;d<u.length;d+=1)p+=u[d].dataCount;if(o.getLengthInBits()>p*8)throw"code length overflow. ("+o.getLengthInBits()+">"+p*8+")";for(o.getLengthInBits()+4<=p*8&&o.put(0,4);o.getLengthInBits()%8!=0;)o.putBit(!1);for(;!(o.getLengthInBits()>=p*8||(o.put(g,8),o.getLengthInBits()>=p*8));)o.put(l,8);return H(o,u)};v.addData=function(a,f){f=f||"Byte";var e=null;switch(f){case"Numeric":e=W(a);break;case"Alphanumeric":e=V(a);break;case"Byte":e=q(a);break;case"Kanji":e=z(a);break;default:throw"mode:"+f}i.push(e),h=null},v.isDark=function(a,f){if(a<0||r<=a||f<0||r<=f)throw a+","+f;return t[a][f]},v.getModuleCount=function(){return r},v.make=function(){if(n<1){for(var a=1;a<40;a++){for(var f=Y.getRSBlocks(a,s),e=S(),u=0;u<i.length;u++){var o=i[u];e.put(o.getMode(),4),e.put(o.getLength(),k.getLengthInBits(o.getMode(),a)),o.write(e)}for(var d=0,u=0;u<f.length;u++)d+=f[u].dataCount;if(e.getLengthInBits()<=d*8)break}n=a}_(!1,y())},v.createTableTag=function(a,f){a=a||2,f=typeof f>"u"?a*4:f;var e="";e+='<table style="',e+=" border-width: 0px; border-style: none;",e+=" border-collapse: collapse;",e+=" padding: 0px; margin: "+f+"px;",e+='">',e+="<tbody>";for(var u=0;u<v.getModuleCount();u+=1){e+="<tr>";for(var o=0;o<v.getModuleCount();o+=1)e+='<td style="',e+=" border-width: 0px; border-style: none;",e+=" border-collapse: collapse;",e+=" padding: 0px; margin: 0px;",e+=" width: "+a+"px;",e+=" height: "+a+"px;",e+=" background-color: ",e+=v.isDark(u,o)?"#000000":"#ffffff",e+=";",e+='"/>';e+="</tr>"}return e+="</tbody>",e+="</table>",e},v.createSvgTag=function(a,f,e,u){var o={};typeof arguments[0]=="object"&&(o=arguments[0],a=o.cellSize,f=o.margin,e=o.alt,u=o.title),a=a||2,f=typeof f>"u"?a*4:f,e=typeof e=="string"?{text:e}:e||{},e.text=e.text||null,e.id=e.text?e.id||"qrcode-description":null,u=typeof u=="string"?{text:u}:u||{},u.text=u.text||null,u.id=u.text?u.id||"qrcode-title":null;var d=v.getModuleCount()*a+f*2,c,p,T,C,A="",P;for(P="l"+a+",0 0,"+a+" -"+a+",0 0,-"+a+"z ",A+='<svg version="1.1" xmlns="http://www.w3.org/2000/svg"',A+=o.scalable?"":' width="'+d+'px" height="'+d+'px"',A+=' viewBox="0 0 '+d+" "+d+'" ',A+=' preserveAspectRatio="xMinYMin meet"',A+=u.text||e.text?' role="img" aria-labelledby="'+F([u.id,e.id].join(" ").trim())+'"':"",A+=">",A+=u.text?'<title id="'+F(u.id)+'">'+F(u.text)+"</title>":"",A+=e.text?'<description id="'+F(e.id)+'">'+F(e.text)+"</description>":"",A+='<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>',A+='<path d="',T=0;T<v.getModuleCount();T+=1)for(C=T*a+f,c=0;c<v.getModuleCount();c+=1)v.isDark(T,c)&&(p=c*a+f,A+="M"+p+","+C+P);return A+='" stroke="transparent" fill="black"/>',A+="</svg>",A},v.createDataURL=function(a,f){a=a||2,f=typeof f>"u"?a*4:f;var e=v.getModuleCount()*a+f*2,u=f,o=e-f;return nr(e,e,function(d,c){if(u<=d&&d<o&&u<=c&&c<o){var p=Math.floor((d-u)/a),T=Math.floor((c-u)/a);return v.isDark(T,p)?0:1}else return 1})},v.createImgTag=function(a,f,e){a=a||2,f=typeof f>"u"?a*4:f;var u=v.getModuleCount()*a+f*2,o="";return o+="<img",o+=' src="',o+=v.createDataURL(a,f),o+='"',o+=' width="',o+=u,o+='"',o+=' height="',o+=u,o+='"',e&&(o+=' alt="',o+=F(e),o+='"'),o+="/>",o};var F=function(a){for(var f="",e=0;e<a.length;e+=1){var u=a.charAt(e);switch(u){case"<":f+="&lt;";break;case">":f+="&gt;";break;case"&":f+="&amp;";break;case'"':f+="&quot;";break;default:f+=u;break}}return f},fr=function(a){var f=1;a=typeof a>"u"?f*2:a;var e=v.getModuleCount()*f+a*2,u=a,o=e-a,d,c,p,T,C,A={"\u2588\u2588":"\u2588","\u2588 ":"\u2580"," \u2588":"\u2584","  ":" "},P={"\u2588\u2588":"\u2580","\u2588 ":"\u2580"," \u2588":" ","  ":" "},R="";for(d=0;d<e;d+=2){for(p=Math.floor((d-u)/f),T=Math.floor((d+1-u)/f),c=0;c<e;c+=1)C="\u2588",u<=c&&c<o&&u<=d&&d<o&&v.isDark(p,Math.floor((c-u)/f))&&(C=" "),u<=c&&c<o&&u<=d+1&&d+1<o&&v.isDark(T,Math.floor((c-u)/f))?C+=" ":C+="\u2588",R+=a<1&&d+1>=o?P[C]:A[C];R+=`
`}return e%2&&a>0?R.substring(0,R.length-e-1)+Array(e+1).join("\u2580"):R.substring(0,R.length-1)};return v.createASCII=function(a,f){if(a=a||1,a<2)return fr(f);a-=1,f=typeof f>"u"?a*2:f;var e=v.getModuleCount()*a+f*2,u=f,o=e-f,d,c,p,T,C=Array(a+1).join("\u2588\u2588"),A=Array(a+1).join("  "),P="",R="";for(d=0;d<e;d+=1){for(p=Math.floor((d-u)/a),R="",c=0;c<e;c+=1)T=1,u<=c&&c<o&&u<=d&&d<o&&v.isDark(p,Math.floor((c-u)/a))&&(T=0),R+=T?C:A;for(p=0;p<a;p+=1)P+=R+`
`}return P.substring(0,P.length-1)},v.renderTo2dContext=function(a,f){f=f||2;for(var e=v.getModuleCount(),u=0;u<e;u++)for(var o=0;o<e;o++)a.fillStyle=v.isDark(u,o)?"black":"white",a.fillRect(u*f,o*f,f,f)},v};N.stringToBytesFuncs={default:function(x){for(var w=[],g=0;g<x.length;g+=1){var l=x.charCodeAt(g);w.push(l&255)}return w}},N.stringToBytes=N.stringToBytesFuncs.default,N.createStringToBytes=function(x,w){var g=(function(){for(var n=tr(x),s=function(){var b=n.read();if(b==-1)throw"eof";return b},t=0,r={};;){var h=n.read();if(h==-1)break;var i=s(),v=s(),_=s(),B=String.fromCharCode(h<<8|i),y=v<<8|_;r[B]=y,t+=1}if(t!=w)throw t+" != "+w;return r})(),l=63;return function(n){for(var s=[],t=0;t<n.length;t+=1){var r=n.charCodeAt(t);if(r<128)s.push(r);else{var h=g[n.charAt(t)];typeof h=="number"?(h&255)==h?s.push(h):(s.push(h>>>8),s.push(h&255)):s.push(l)}}return s}};var E={MODE_NUMBER:1,MODE_ALPHA_NUM:2,MODE_8BIT_BYTE:4,MODE_KANJI:8},O={L:1,M:0,Q:3,H:2},L={PATTERN000:0,PATTERN001:1,PATTERN010:2,PATTERN011:3,PATTERN100:4,PATTERN101:5,PATTERN110:6,PATTERN111:7},k=(function(){var x=[[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50],[6,30,54],[6,32,58],[6,34,62],[6,26,46,66],[6,26,48,70],[6,26,50,74],[6,30,54,78],[6,30,56,82],[6,30,58,86],[6,34,62,90],[6,28,50,72,94],[6,26,50,74,98],[6,30,54,78,102],[6,28,54,80,106],[6,32,58,84,110],[6,30,58,86,114],[6,34,62,90,118],[6,26,50,74,98,122],[6,30,54,78,102,126],[6,26,52,78,104,130],[6,30,56,82,108,134],[6,34,60,86,112,138],[6,30,58,86,114,142],[6,34,62,90,118,146],[6,30,54,78,102,126,150],[6,24,50,76,102,128,154],[6,28,54,80,106,132,158],[6,32,58,84,110,136,162],[6,26,54,82,110,138,166],[6,30,58,86,114,142,170]],w=1335,g=7973,l=21522,n={},s=function(t){for(var r=0;t!=0;)r+=1,t>>>=1;return r};return n.getBCHTypeInfo=function(t){for(var r=t<<10;s(r)-s(w)>=0;)r^=w<<s(r)-s(w);return(t<<10|r)^l},n.getBCHTypeNumber=function(t){for(var r=t<<12;s(r)-s(g)>=0;)r^=g<<s(r)-s(g);return t<<12|r},n.getPatternPosition=function(t){return x[t-1]},n.getMaskFunction=function(t){switch(t){case L.PATTERN000:return function(r,h){return(r+h)%2==0};case L.PATTERN001:return function(r,h){return r%2==0};case L.PATTERN010:return function(r,h){return h%3==0};case L.PATTERN011:return function(r,h){return(r+h)%3==0};case L.PATTERN100:return function(r,h){return(Math.floor(r/2)+Math.floor(h/3))%2==0};case L.PATTERN101:return function(r,h){return r*h%2+r*h%3==0};case L.PATTERN110:return function(r,h){return(r*h%2+r*h%3)%2==0};case L.PATTERN111:return function(r,h){return(r*h%3+(r+h)%2)%2==0};default:throw"bad maskPattern:"+t}},n.getErrorCorrectPolynomial=function(t){for(var r=K([1],0),h=0;h<t;h+=1)r=r.multiply(K([1,M.gexp(h)],0));return r},n.getLengthInBits=function(t,r){if(1<=r&&r<10)switch(t){case E.MODE_NUMBER:return 10;case E.MODE_ALPHA_NUM:return 9;case E.MODE_8BIT_BYTE:return 8;case E.MODE_KANJI:return 8;default:throw"mode:"+t}else if(r<27)switch(t){case E.MODE_NUMBER:return 12;case E.MODE_ALPHA_NUM:return 11;case E.MODE_8BIT_BYTE:return 16;case E.MODE_KANJI:return 10;default:throw"mode:"+t}else if(r<41)switch(t){case E.MODE_NUMBER:return 14;case E.MODE_ALPHA_NUM:return 13;case E.MODE_8BIT_BYTE:return 16;case E.MODE_KANJI:return 12;default:throw"mode:"+t}else throw"type:"+r},n.getLostPoint=function(t){for(var r=t.getModuleCount(),h=0,i=0;i<r;i+=1)for(var v=0;v<r;v+=1){for(var _=0,B=t.isDark(i,v),y=-1;y<=1;y+=1)if(!(i+y<0||r<=i+y))for(var b=-1;b<=1;b+=1)v+b<0||r<=v+b||y==0&&b==0||B==t.isDark(i+y,v+b)&&(_+=1);_>5&&(h+=3+_-5)}for(var i=0;i<r-1;i+=1)for(var v=0;v<r-1;v+=1){var D=0;t.isDark(i,v)&&(D+=1),t.isDark(i+1,v)&&(D+=1),t.isDark(i,v+1)&&(D+=1),t.isDark(i+1,v+1)&&(D+=1),(D==0||D==4)&&(h+=3)}for(var i=0;i<r;i+=1)for(var v=0;v<r-6;v+=1)t.isDark(i,v)&&!t.isDark(i,v+1)&&t.isDark(i,v+2)&&t.isDark(i,v+3)&&t.isDark(i,v+4)&&!t.isDark(i,v+5)&&t.isDark(i,v+6)&&(h+=40);for(var v=0;v<r;v+=1)for(var i=0;i<r-6;i+=1)t.isDark(i,v)&&!t.isDark(i+1,v)&&t.isDark(i+2,v)&&t.isDark(i+3,v)&&t.isDark(i+4,v)&&!t.isDark(i+5,v)&&t.isDark(i+6,v)&&(h+=40);for(var I=0,v=0;v<r;v+=1)for(var i=0;i<r;i+=1)t.isDark(i,v)&&(I+=1);var m=Math.abs(100*I/r/r-50)/5;return h+=m*10,h},n})(),M=(function(){for(var x=new Array(256),w=new Array(256),g=0;g<8;g+=1)x[g]=1<<g;for(var g=8;g<256;g+=1)x[g]=x[g-4]^x[g-5]^x[g-6]^x[g-8];for(var g=0;g<255;g+=1)w[x[g]]=g;var l={};return l.glog=function(n){if(n<1)throw"glog("+n+")";return w[n]},l.gexp=function(n){for(;n<0;)n+=255;for(;n>=256;)n-=255;return x[n]},l})();function K(x,w){if(typeof x.length>"u")throw x.length+"/"+w;var g=(function(){for(var n=0;n<x.length&&x[n]==0;)n+=1;for(var s=new Array(x.length-n+w),t=0;t<x.length-n;t+=1)s[t]=x[t+n];return s})(),l={};return l.getAt=function(n){return g[n]},l.getLength=function(){return g.length},l.multiply=function(n){for(var s=new Array(l.getLength()+n.getLength()-1),t=0;t<l.getLength();t+=1)for(var r=0;r<n.getLength();r+=1)s[t+r]^=M.gexp(M.glog(l.getAt(t))+M.glog(n.getAt(r)));return K(s,0)},l.mod=function(n){if(l.getLength()-n.getLength()<0)return l;for(var s=M.glog(l.getAt(0))-M.glog(n.getAt(0)),t=new Array(l.getLength()),r=0;r<l.getLength();r+=1)t[r]=l.getAt(r);for(var r=0;r<n.getLength();r+=1)t[r]^=M.gexp(M.glog(n.getAt(r))+s);return K(t,0).mod(n)},l}var Y=(function(){var x=[[1,26,19],[1,26,16],[1,26,13],[1,26,9],[1,44,34],[1,44,28],[1,44,22],[1,44,16],[1,70,55],[1,70,44],[2,35,17],[2,35,13],[1,100,80],[2,50,32],[2,50,24],[4,25,9],[1,134,108],[2,67,43],[2,33,15,2,34,16],[2,33,11,2,34,12],[2,86,68],[4,43,27],[4,43,19],[4,43,15],[2,98,78],[4,49,31],[2,32,14,4,33,15],[4,39,13,1,40,14],[2,121,97],[2,60,38,2,61,39],[4,40,18,2,41,19],[4,40,14,2,41,15],[2,146,116],[3,58,36,2,59,37],[4,36,16,4,37,17],[4,36,12,4,37,13],[2,86,68,2,87,69],[4,69,43,1,70,44],[6,43,19,2,44,20],[6,43,15,2,44,16],[4,101,81],[1,80,50,4,81,51],[4,50,22,4,51,23],[3,36,12,8,37,13],[2,116,92,2,117,93],[6,58,36,2,59,37],[4,46,20,6,47,21],[7,42,14,4,43,15],[4,133,107],[8,59,37,1,60,38],[8,44,20,4,45,21],[12,33,11,4,34,12],[3,145,115,1,146,116],[4,64,40,5,65,41],[11,36,16,5,37,17],[11,36,12,5,37,13],[5,109,87,1,110,88],[5,65,41,5,66,42],[5,54,24,7,55,25],[11,36,12,7,37,13],[5,122,98,1,123,99],[7,73,45,3,74,46],[15,43,19,2,44,20],[3,45,15,13,46,16],[1,135,107,5,136,108],[10,74,46,1,75,47],[1,50,22,15,51,23],[2,42,14,17,43,15],[5,150,120,1,151,121],[9,69,43,4,70,44],[17,50,22,1,51,23],[2,42,14,19,43,15],[3,141,113,4,142,114],[3,70,44,11,71,45],[17,47,21,4,48,22],[9,39,13,16,40,14],[3,135,107,5,136,108],[3,67,41,13,68,42],[15,54,24,5,55,25],[15,43,15,10,44,16],[4,144,116,4,145,117],[17,68,42],[17,50,22,6,51,23],[19,46,16,6,47,17],[2,139,111,7,140,112],[17,74,46],[7,54,24,16,55,25],[34,37,13],[4,151,121,5,152,122],[4,75,47,14,76,48],[11,54,24,14,55,25],[16,45,15,14,46,16],[6,147,117,4,148,118],[6,73,45,14,74,46],[11,54,24,16,55,25],[30,46,16,2,47,17],[8,132,106,4,133,107],[8,75,47,13,76,48],[7,54,24,22,55,25],[22,45,15,13,46,16],[10,142,114,2,143,115],[19,74,46,4,75,47],[28,50,22,6,51,23],[33,46,16,4,47,17],[8,152,122,4,153,123],[22,73,45,3,74,46],[8,53,23,26,54,24],[12,45,15,28,46,16],[3,147,117,10,148,118],[3,73,45,23,74,46],[4,54,24,31,55,25],[11,45,15,31,46,16],[7,146,116,7,147,117],[21,73,45,7,74,46],[1,53,23,37,54,24],[19,45,15,26,46,16],[5,145,115,10,146,116],[19,75,47,10,76,48],[15,54,24,25,55,25],[23,45,15,25,46,16],[13,145,115,3,146,116],[2,74,46,29,75,47],[42,54,24,1,55,25],[23,45,15,28,46,16],[17,145,115],[10,74,46,23,75,47],[10,54,24,35,55,25],[19,45,15,35,46,16],[17,145,115,1,146,116],[14,74,46,21,75,47],[29,54,24,19,55,25],[11,45,15,46,46,16],[13,145,115,6,146,116],[14,74,46,23,75,47],[44,54,24,7,55,25],[59,46,16,1,47,17],[12,151,121,7,152,122],[12,75,47,26,76,48],[39,54,24,14,55,25],[22,45,15,41,46,16],[6,151,121,14,152,122],[6,75,47,34,76,48],[46,54,24,10,55,25],[2,45,15,64,46,16],[17,152,122,4,153,123],[29,74,46,14,75,47],[49,54,24,10,55,25],[24,45,15,46,46,16],[4,152,122,18,153,123],[13,74,46,32,75,47],[48,54,24,14,55,25],[42,45,15,32,46,16],[20,147,117,4,148,118],[40,75,47,7,76,48],[43,54,24,22,55,25],[10,45,15,67,46,16],[19,148,118,6,149,119],[18,75,47,31,76,48],[34,54,24,34,55,25],[20,45,15,61,46,16]],w=function(n,s){var t={};return t.totalCount=n,t.dataCount=s,t},g={},l=function(n,s){switch(s){case O.L:return x[(n-1)*4+0];case O.M:return x[(n-1)*4+1];case O.Q:return x[(n-1)*4+2];case O.H:return x[(n-1)*4+3];default:return}};return g.getRSBlocks=function(n,s){var t=l(n,s);if(typeof t>"u")throw"bad rs block @ typeNumber:"+n+"/errorCorrectionLevel:"+s;for(var r=t.length/3,h=[],i=0;i<r;i+=1)for(var v=t[i*3+0],_=t[i*3+1],B=t[i*3+2],y=0;y<v;y+=1)h.push(w(_,B));return h},g})(),S=function(){var x=[],w=0,g={};return g.getBuffer=function(){return x},g.getAt=function(l){var n=Math.floor(l/8);return(x[n]>>>7-l%8&1)==1},g.put=function(l,n){for(var s=0;s<n;s+=1)g.putBit((l>>>n-s-1&1)==1)},g.getLengthInBits=function(){return w},g.putBit=function(l){var n=Math.floor(w/8);x.length<=n&&x.push(0),l&&(x[n]|=128>>>w%8),w+=1},g},W=function(x){var w=E.MODE_NUMBER,g=x,l={};l.getMode=function(){return w},l.getLength=function(t){return g.length},l.write=function(t){for(var r=g,h=0;h+2<r.length;)t.put(n(r.substring(h,h+3)),10),h+=3;h<r.length&&(r.length-h==1?t.put(n(r.substring(h,h+1)),4):r.length-h==2&&t.put(n(r.substring(h,h+2)),7))};var n=function(t){for(var r=0,h=0;h<t.length;h+=1)r=r*10+s(t.charAt(h));return r},s=function(t){if("0"<=t&&t<="9")return t.charCodeAt(0)-48;throw"illegal char :"+t};return l},V=function(x){var w=E.MODE_ALPHA_NUM,g=x,l={};l.getMode=function(){return w},l.getLength=function(s){return g.length},l.write=function(s){for(var t=g,r=0;r+1<t.length;)s.put(n(t.charAt(r))*45+n(t.charAt(r+1)),11),r+=2;r<t.length&&s.put(n(t.charAt(r)),6)};var n=function(s){if("0"<=s&&s<="9")return s.charCodeAt(0)-48;if("A"<=s&&s<="Z")return s.charCodeAt(0)-65+10;switch(s){case" ":return 36;case"$":return 37;case"%":return 38;case"*":return 39;case"+":return 40;case"-":return 41;case".":return 42;case"/":return 43;case":":return 44;default:throw"illegal char :"+s}};return l},q=function(x){var w=E.MODE_8BIT_BYTE,g=x,l=N.stringToBytes(x),n={};return n.getMode=function(){return w},n.getLength=function(s){return l.length},n.write=function(s){for(var t=0;t<l.length;t+=1)s.put(l[t],8)},n},z=function(x){var w=E.MODE_KANJI,g=x,l=N.stringToBytesFuncs.SJIS;if(!l)throw"sjis not supported.";(function(t,r){var h=l(t);if(h.length!=2||(h[0]<<8|h[1])!=r)throw"sjis not supported."})("\u53CB",38726);var n=l(x),s={};return s.getMode=function(){return w},s.getLength=function(t){return~~(n.length/2)},s.write=function(t){for(var r=n,h=0;h+1<r.length;){var i=(255&r[h])<<8|255&r[h+1];if(33088<=i&&i<=40956)i-=33088;else if(57408<=i&&i<=60351)i-=49472;else throw"illegal char at "+(h+1)+"/"+i;i=(i>>>8&255)*192+(i&255),t.put(i,13),h+=2}if(h<r.length)throw"illegal char at "+(h+1)},s},j=function(){var x=[],w={};return w.writeByte=function(g){x.push(g&255)},w.writeShort=function(g){w.writeByte(g),w.writeByte(g>>>8)},w.writeBytes=function(g,l,n){l=l||0,n=n||g.length;for(var s=0;s<n;s+=1)w.writeByte(g[s+l])},w.writeString=function(g){for(var l=0;l<g.length;l+=1)w.writeByte(g.charCodeAt(l))},w.toByteArray=function(){return x},w.toString=function(){var g="";g+="[";for(var l=0;l<x.length;l+=1)l>0&&(g+=","),g+=x[l];return g+="]",g},w},rr=function(){var x=0,w=0,g=0,l="",n={},s=function(r){l+=String.fromCharCode(t(r&63))},t=function(r){if(!(r<0)){if(r<26)return 65+r;if(r<52)return 97+(r-26);if(r<62)return 48+(r-52);if(r==62)return 43;if(r==63)return 47}throw"n:"+r};return n.writeByte=function(r){for(x=x<<8|r&255,w+=8,g+=1;w>=6;)s(x>>>w-6),w-=6},n.flush=function(){if(w>0&&(s(x<<6-w),x=0,w=0),g%3!=0)for(var r=3-g%3,h=0;h<r;h+=1)l+="="},n.toString=function(){return l},n},tr=function(x){var w=x,g=0,l=0,n=0,s={};s.read=function(){for(;n<8;){if(g>=w.length){if(n==0)return-1;throw"unexpected end of file./"+n}var r=w.charAt(g);if(g+=1,r=="=")return n=0,-1;if(r.match(/^\s$/))continue;l=l<<6|t(r.charCodeAt(0)),n+=6}var h=l>>>n-8&255;return n-=8,h};var t=function(r){if(65<=r&&r<=90)return r-65;if(97<=r&&r<=122)return r-97+26;if(48<=r&&r<=57)return r-48+52;if(r==43)return 62;if(r==47)return 63;throw"c:"+r};return s},er=function(x,w){var g=x,l=w,n=new Array(x*w),s={};s.setPixel=function(i,v,_){n[v*g+i]=_},s.write=function(i){i.writeString("GIF87a"),i.writeShort(g),i.writeShort(l),i.writeByte(128),i.writeByte(0),i.writeByte(0),i.writeByte(0),i.writeByte(0),i.writeByte(0),i.writeByte(255),i.writeByte(255),i.writeByte(255),i.writeString(","),i.writeShort(0),i.writeShort(0),i.writeShort(g),i.writeShort(l),i.writeByte(0);var v=2,_=r(v);i.writeByte(v);for(var B=0;_.length-B>255;)i.writeByte(255),i.writeBytes(_,B,255),B+=255;i.writeByte(_.length-B),i.writeBytes(_,B,_.length-B),i.writeByte(0),i.writeString(";")};var t=function(i){var v=i,_=0,B=0,y={};return y.write=function(b,D){if(b>>>D)throw"length over";for(;_+D>=8;)v.writeByte(255&(b<<_|B)),D-=8-_,b>>>=8-_,B=0,_=0;B=b<<_|B,_=_+D},y.flush=function(){_>0&&v.writeByte(B)},y},r=function(i){for(var v=1<<i,_=(1<<i)+1,B=i+1,y=h(),b=0;b<v;b+=1)y.add(String.fromCharCode(b));y.add(String.fromCharCode(v)),y.add(String.fromCharCode(_));var D=j(),I=t(D);I.write(v,B);var m=0,U=String.fromCharCode(n[m]);for(m+=1;m<n.length;){var H=String.fromCharCode(n[m]);m+=1,y.contains(U+H)?U=U+H:(I.write(y.indexOf(U),B),y.size()<4095&&(y.size()==1<<B&&(B+=1),y.add(U+H)),U=H)}return I.write(y.indexOf(U),B),I.write(_,B),I.flush(),D.toByteArray()},h=function(){var i={},v=0,_={};return _.add=function(B){if(_.contains(B))throw"dup key:"+B;i[B]=v,v+=1},_.size=function(){return v},_.indexOf=function(B){return i[B]},_.contains=function(B){return typeof i[B]<"u"},_};return s},nr=function(x,w,g){for(var l=er(x,w),n=0;n<w;n+=1)for(var s=0;s<x;s+=1)l.setPixel(s,n,g(s,n));var t=j();l.write(t);for(var r=rr(),h=t.toByteArray(),i=0;i<h.length;i+=1)r.writeByte(h[i]);return r.flush(),"data:image/gif;base64,"+r};return N})();return(function(){J.stringToBytesFuncs["UTF-8"]=function(N){function E(O){for(var L=[],k=0;k<O.length;k++){var M=O.charCodeAt(k);M<128?L.push(M):M<2048?L.push(192|M>>6,128|M&63):M<55296||M>=57344?L.push(224|M>>12,128|M>>6&63,128|M&63):(k++,M=65536+((M&1023)<<10|O.charCodeAt(k)&1023),L.push(240|M>>18,128|M>>12&63,128|M>>6&63,128|M&63))}return L}return E(N)}})(),J})();
  const MET = {"normal":[280,280,350,550,550,890,660,190,330,330,390,580,280,330,280,280,550,550,550,550,550,550,550,550,550,550,280,280,580,580,580,550,1010,660,660,720,720,660,610,780,720,280,500,660,550,830,720,780,660,780,720,660,610,720,660,940,660,660,610,280,280,280,470,550,330,550,550,500,550,550,280,550,550,220,220,500,220,830,550,550,550,550,330,500,280,550,500,720,500,500,500,330,260,330,580,530,530,530,530,530,530,530,530,530,530,530,530,530,530,530,530,530,530,530,530,530,530,530,530,530,530,530,530,530,530,530,530,530,530,330,550,550,550,550,530,550,330,730,370,550,580,530,730,330,400,580,530,530,330,550,530,280,330,530,360,550,530,530,530,610,660,660,660,660,660,660,1000,720,660,660,660,660,280,280,280,280,530,720,780,780,780,780,780,530,780,720,720,720,720,530,530,610,550,550,550,550,550,550,890,500,550,550,550,550,280,280,280,280,530,550,550,550,550,550,550,580,610,550,550,550,550,530,530,500],"bold":[280,330,470,550,550,890,720,240,330,330,390,580,280,330,280,280,550,550,550,550,550,550,550,550,550,550,330,330,580,580,580,610,970,720,720,720,720,660,610,780,720,280,550,720,610,830,720,780,660,780,720,660,610,720,660,940,660,660,610,330,280,330,580,550,330,550,610,550,610,550,330,610,610,280,280,550,280,890,610,610,610,610,390,550,330,610,550,780,550,550,500,390,280,390,580,560,560,560,560,560,560,560,560,560,560,560,560,560,560,560,560,560,560,560,560,560,560,560,560,560,560,560,560,560,560,560,560,560,560,330,550,550,550,550,560,550,330,730,370,550,580,560,730,330,400,580,560,560,330,610,550,280,330,560,360,550,560,560,560,610,720,720,720,720,720,720,1000,720,660,660,660,660,280,280,280,280,560,720,780,780,780,780,780,560,780,720,720,720,720,560,560,610,550,550,550,550,550,550,890,550,550,550,550,550,280,280,280,280,560,610,610,610,610,610,610,580,610,610,610,610,610,560,560,550]};
  const XW = { '\u203a': [330, 330], '\u2013': [550, 550], '\u2014': [1000, 1000], '\u2026': [1000, 1000], '\u2022': [350, 350], '\u201c': [330, 500], '\u201d': [330, 500], '\u2018': [220, 280], '\u2019': [220, 280], '\u20ac': [530, 560] };
  const PT = 25.4 / 72;
  const C = { bg: '#F4F6F8', card: '#FFFFFF', line: '#E2E8F0', dark: '#1E293B', teal: '#0F766E', amber: '#B45309', coral: '#DC2626', slate: '#475569', gray: '#64748B', ink: '#1E293B', mut: '#64748B', soft: '#F8FAFC', faint: '#CBD5E1' };
  const tone = (k) => C[k] || C.slate;

  /* Text both outputs can show: Helvetica's WinAnsi characters. */
  function clean(s) {
    return String(s == null ? '' : s).replace(/[\u00a0\u202f\u2007\u2009]/g, ' ').replace(/\u2212/g, '-').replace(/\u2192/g, '\u203a').replace(/\u0394/g, 'Dif. ')
      .replace(/\u2264/g, '<=').replace(/\u2265/g, '>=').replace(/[\u2715\u2716]/g, 'x').replace(/[\u2713\u2714]/g, 'v').replace(/\s+/g, ' ')
      .replace(/[^\x20-\x7e\u00a1-\u00ff\u203a\u2013\u2014\u2026\u2022\u201c\u201d\u2018\u2019\u20ac]/g, '').trim();
  }
  function textW(s, pt, bold) {
    const a = MET[bold ? 'bold' : 'normal'];
    let u = 0;
    for (const ch of String(s)) { const c = ch.charCodeAt(0); u += c >= 32 && c < 256 ? a[c - 32] : XW[ch] ? XW[ch][bold ? 1 : 0] : 556; }
    return (u / 1000) * pt * PT;
  }
  function ell(s, pt, bold, w) {
    if (textW(s, pt, bold) <= w) return s;
    let t = s;
    while (t.length > 1 && textW(t + '\u2026', pt, bold) > w) t = t.slice(0, -1);
    return t.replace(/\s+$/, '') + '\u2026';
  }
  /* Lines of at most w mm; the last one ends in an ellipsis when the text goes on. */
  function wrap(s, pt, bold, w, max) {
    const words = clean(s).split(' ').filter(Boolean), out = [];
    let cur = '';
    for (let i = 0; i < words.length; i++) {
      let wd = words[i];
      while (textW(wd, pt, bold) > w) { let k = wd.length - 1; while (k > 1 && textW(wd.slice(0, k), pt, bold) > w) k--; if (cur) { out.push(cur); cur = ''; } out.push(wd.slice(0, k)); wd = wd.slice(k); }
      const tryL = cur ? cur + ' ' + wd : wd;
      if (textW(tryL, pt, bold) <= w) cur = tryL; else { out.push(cur); cur = wd; }
    }
    if (cur) out.push(cur);
    if (out.length > max) { const keep = out.slice(0, max); keep[max - 1] = ell(keep[max - 1] + ' ' + out[max], pt, bold, w); return keep; }
    return out;
  }
  /* The largest size from pt down to min that fits; below that, an ellipsis. */
  function fit(s, pt, bold, w, min) {
    let p = pt;
    while (p > min && textW(s, p, bold) > w) p -= 0.5;
    return { s: ell(s, p, bold, w), pt: p };
  }

  function qr(text) {
    if (typeof QRGEN !== 'function') return null;
    const q = QRGEN(0, 'L');
    q.addData(text); q.make();
    const n = q.getModuleCount(), m = [];
    for (let r = 0; r < n; r++) { const row = []; for (let c = 0; c < n; c++) row.push(q.isDark(r, c)); m.push(row); }
    return m;
  }

  function layout(M) {
    const W = 277, H = 190, P = 5, G = 4, IW = W - 2 * P, it = [];
    const rect = (x, y, w, h, o) => it.push(Object.assign({ t: 'rect', x, y, w, h, r: 0 }, o));
    const text = (x, y, s, pt, o) => { const v = clean(s); if (v) it.push(Object.assign({ t: 'text', x, y, s: v, pt, bold: false, color: C.ink, anchor: 'start' }, o)); };
    const line = (x1, y1, x2, y2, o) => it.push(Object.assign({ t: 'line', x1, y1, x2, y2, color: C.line, sw: 0.25 }, o));
    const circ = (cx, cy, r, o) => it.push(Object.assign({ t: 'circle', cx, cy, r }, o));
    const poly = (pts, o) => it.push(Object.assign({ t: 'poly', pts, color: C.ink, sw: 0.4 }, o));
    const card = (x, y, w, h, fill) => rect(x, y, w, h, { r: 2.6, fill: fill || C.card, stroke: fill ? null : C.line, sw: 0.3 });
    const check = (x, y, s, ok, col) => {
      if (ok) { rect(x, y, s, s, { r: 0.6, fill: col }); poly([[x + s * 0.22, y + s * 0.52], [x + s * 0.43, y + s * 0.74], [x + s * 0.8, y + s * 0.28]], { color: '#FFFFFF', sw: 0.45 }); }
      else rect(x, y, s, s, { r: 0.6, fill: '#FFFFFF', stroke: col, sw: 0.35 });
    };
    const head = (x, y, n, lab, col) => {
      circ(x + 6.5, y + 6.6, 3, { fill: col });
      text(x + 6.5, y + 7.75, String(n), 7, { bold: true, color: '#FFFFFF', anchor: 'middle' });
      text(x + 11.6, y + 7.9, lab, 7.5, { bold: true, color: C.ink, spacing: 0.25 });
    };
    rect(0, 0, W, H, { r: 3, fill: C.bg });

    /* Band 1: title card and saving card. */
    const y1 = P, h1 = 34, wL = Math.round((IW - G) * 0.7 * 10) / 10, wR = IW - G - wL, xR = P + wL + G;
    card(P, y1, wL, h1, C.dark);
    const bd = M.badge || { text: '', tone: 'slate' }, bdT = clean(bd.text).toUpperCase(), bdW = textW(bdT, 6.5, true) + 6;
    text(P + 6, y1 + 8, M.code || '', 7, { bold: true, color: '#94A3B8', spacing: 0.3 });
    if (bdT) { rect(P + wL - 6 - bdW, y1 + 4.3, bdW, 5.4, { r: 2.7, fill: tone(bd.tone) }); text(P + wL - 6 - bdW / 2, y1 + 8, bdT, 6.5, { bold: true, color: '#FFFFFF', anchor: 'middle', spacing: 0.2 }); }
    const ttl = fit(clean(M.title), 15, true, wL - 12, 11);
    text(P + 6, y1 + 18, ttl.s, ttl.pt, { bold: true, color: '#FFFFFF' });
    (M.desc || []).slice(0, 2).forEach((d, i) => text(P + 6, y1 + 24.6 + i * 4.4, ell(clean(d), 7.5, false, wL - 12), 7.5, { color: '#CBD5E1' }));
    const sv = M.saving || {}, svC = tone(sv.tone === 'gray' ? 'gray' : sv.tone || 'teal');
    card(xR, y1, wR, h1, svC);
    text(xR + 6, y1 + 8, sv.label || '', 7, { bold: true, color: '#FFFFFF', spacing: 0.4, op: 0.85 });
    const big = fit(clean(sv.big), 19, true, wR - 12, 11);
    text(xR + 6, y1 + 20.5, big.s, big.pt, { bold: true, color: '#FFFFFF' });
    if (sv.sub) text(xR + 6, y1 + 28.4, ell(clean(sv.sub), 7, false, wR - 12), 7, { color: '#FFFFFF', op: 0.9 });

    /* Band 2: the four pillars. */
    const y2 = y1 + h1 + G, h2 = 60, pw = (IW - 3 * G) / 4, pc = [C.dark, C.amber, C.teal, C.slate];
    const pl = M.p || [];
    for (let i = 0; i < 4; i++) {
      const x = P + i * (pw + G), q = pl[i] || {}, cw = pw - 10, x0 = x + 5;
      card(x, y2, pw, h2);
      head(x, y2, i + 1, clean(q.label).toUpperCase(), pc[i]);
      if (i === 0) {
        const ls = wrap(q.text || '', 7.5, false, cw, 6);
        ls.forEach((l, k) => text(x0, y2 + 17 + k * 3.7, l, 7.5, { color: C.ink }));
        const by = y2 + h2 - 18;
        line(x0, by - 2.5, x0 + cw, by - 2.5);
        if (q.img) it.push({ t: 'img', x: x0, y: by, w: 14, h: 14, src: q.img });
        else { rect(x0 + 2, by + 1.5, 8.5, 11, { r: 0.8, fill: '#FFFFFF', stroke: C.faint, sw: 0.35 }); [4.5, 6.5, 8.5].forEach((d) => line(x0 + 4, by + 1.5 + d, x0 + 8.5, by + 1.5 + d, { color: C.faint, sw: 0.35 })); }
        const tg = (Array.isArray(q.tag) ? q.tag : [q.tag || '']).filter(Boolean);
        let ty2 = by + 4.2;
        tg.forEach((l, k) => wrap(l, 6.5, k === 0, cw - 18, k === 0 ? 1 : 3 - (ty2 > by + 5 ? 1 : 0)).forEach((w) => { if (ty2 < by + 14) { text(x0 + 17, ty2, w, 6.5, { color: k === 0 ? C.ink : C.mut, bold: k === 0 }); ty2 += 3.3; } }));
      } else if (i === 1) {
        (q.items || []).slice(0, 6).forEach((o, k) => {
          const yy = y2 + 14.5 + k * 6.3;
          check(x0, yy, 3.4, !!o.ok, o.ok ? C.teal : C.amber);
          text(x0 + 5.4, yy + 2.65, ell(clean(o.t), 7, false, cw - 5.4), 7, { color: o.ok ? C.ink : C.amber, bold: !o.ok });
        });
        if (q.foot) text(x0, y2 + h2 - 4.5, ell(clean(q.foot), 6.5, false, cw), 6.5, { color: C.mut });
      } else if (i === 2) {
        const rows = (q.rows || []).slice(0, 5);
        rows.forEach(([a, b], k) => { const yy = y2 + 17 + k * 4.9; text(x0, yy, ell(clean(a), 7, false, cw * 0.55), 7, { color: C.mut }); text(x0 + cw, yy, b, 7, { anchor: 'end', num: true }); });
        const yt = y2 + 17 + rows.length * 4.9 - 1.6;
        line(x0, yt, x0 + cw, yt, { color: C.faint, sw: 0.35 });
        if (q.total) { text(x0, yt + 5, ell(clean(q.total[0]), 7.5, true, cw * 0.6), 7.5, { bold: true }); text(x0 + cw, yt + 5, q.total[1], 7.5, { bold: true, anchor: 'end', num: true, color: C.teal }); }
        (q.unit || []).slice(0, 2).forEach((u, k) => text(x0, y2 + h2 - 8.2 + k * 3.6, ell(clean(u), 6.5, false, cw), 6.5, { color: C.mut, num: true }));
      } else {
        (q.lines || []).slice(0, 2).forEach((l, k) => text(x0, y2 + 17 + k * 4.2, ell(clean(l), 7, k === 0, cw), 7, { color: C.ink, bold: k === 0 }));
        const st = (q.steps || []).slice(0, 3), ty = y2 + 31, xs = [x0 + 3, x0 + cw / 2, x0 + cw - 3];
        line(xs[0], ty, xs[2], ty, { color: C.faint, sw: 0.6 });
        const dc = [C.dark, C.amber, C.teal];
        st.forEach((s, k) => {
          circ(xs[k], ty, 1.9, { fill: s.warn ? C.coral : dc[k], stroke: '#FFFFFF', sw: 0.5 });
          const an = k === 0 ? 'start' : k === 2 ? 'end' : 'middle', ax = k === 0 ? xs[0] - 2 : k === 2 ? xs[2] + 2 : xs[1];
          const mw = k === 1 ? cw * 0.44 : cw * 0.3;
          text(ax, ty + 5.6, ell(clean(s.lab), 6, true, mw), 6, { bold: true, anchor: an, color: s.warn ? C.coral : C.ink });
          text(ax, ty + 9, ell(clean(s.date), 6, false, mw), 6, { anchor: an, color: s.warn ? C.coral : C.mut, num: true });
        });
        const ya = y2 + h2 - 11;
        if (q.alert) {
          rect(x0, ya, cw, 7, { r: 1.4, fill: '#FEF2F2', stroke: '#FCA5A5', sw: 0.3 });
          circ(x0 + 3.4, ya + 3.5, 1.7, { fill: C.coral });
          text(x0 + 3.4, ya + 4.55, '!', 6, { bold: true, color: '#FFFFFF', anchor: 'middle' });
          text(x0 + 6.3, ya + 4.5, ell(clean(q.alert), 6.5, true, cw - 7.5), 6.5, { bold: true, color: C.coral });
        } else if (q.ok) text(x0, ya + 4.5, ell(clean(q.ok), 6.5, false, cw), 6.5, { color: C.mut });
      }
    }

    /* Band 3: annual cash flow chart and the KPI row. */
    const y3 = y2 + h2 + G, fh = 14, h3 = H - P - fh - G - y3, wc = Math.round((IW - G) * 0.46 * 10) / 10, wk = IW - G - wc, xk = P + wc + G;
    card(P, y3, wc, h3);
    const ch = M.chart || {};
    text(P + 5, y3 + 7, clean(ch.title).toUpperCase(), 7.5, { bold: true, spacing: 0.25 });
    if (ch.sub) text(P + 5, y3 + 11.2, ell(clean(ch.sub), 6.5, false, wc - 10), 6.5, { color: C.mut });
    const net = (ch.net || []).filter(Number.isFinite), n = net.length;
    if (n) {
      const px = P + 17, pw2 = wc - 22, py = y3 + 16, ph = h3 - 24, cum = ch.cum || [];
      const all = net.concat(cum, [0]), lo0 = Math.min.apply(null, all), hi0 = Math.max.apply(null, all), pad = (hi0 - lo0 || 1) * 0.12;
      const lo = lo0 < 0 ? lo0 - pad : 0, hi = hi0 > 0 ? hi0 + pad : 0, span = hi - lo || 1;
      const Y = (v) => py + ((hi - v) / span) * ph;
      const fm = typeof ch.fmt === 'function' ? ch.fmt : (v) => String(Math.round(v));
      [hi0, lo0].forEach((v) => { if (v !== 0) { line(px, Y(v), px + pw2, Y(v), { color: '#EEF2F6', sw: 0.25 }); text(px - 1.5, Y(v) + 1.1, fm(v), 5.6, { anchor: 'end', color: C.mut, num: true }); } });
      line(px, Y(0), px + pw2, Y(0), { color: '#94A3B8', sw: 0.35 });
      text(px - 1.5, Y(0) + 1.1, fm(0), 5.6, { anchor: 'end', color: C.mut, num: true });
      const slot = pw2 / n, bw = Math.min(11, slot * 0.52), CX = (k) => px + slot * (k + 0.5);
      net.forEach((v, k) => {
        const cx = CX(k), y0 = Y(0), yv = Y(v), top = Math.min(y0, yv), hh = Math.max(0.3, Math.abs(yv - y0));
        rect(cx - bw / 2, top, bw, hh, { r: 0.5, fill: v < 0 ? C.coral : C.teal });
        text(cx, py + ph + 4.6, (ch.years || [])[k] || '', 6, { anchor: 'middle', color: C.mut, num: true });
        if (n <= 7 && v !== 0) {
          const lb = fm(v), inside = hh >= 4.6 && textW(lb, 5.2, true) <= bw - 0.8;
          if (inside) text(cx, v < 0 ? yv - 1.3 : yv + 3.1, lb, 5.2, { anchor: 'middle', color: '#FFFFFF', bold: true, num: true });
          else text(cx, v < 0 ? yv + 2.9 : yv - 1.2, lb, 5.4, { anchor: 'middle', color: v < 0 ? C.coral : C.teal, bold: true, num: true });
        }
      });
      if (cum.length === n) {
        const pts = cum.map((v, k) => [CX(k), Y(v)]);
        if (n > 1) poly(pts, { color: C.dark, sw: 0.55 });
        pts.forEach(([x, y]) => circ(x, y, 0.8, { fill: C.dark }));
        let k0 = -1;
        for (let k = 1; k < n; k++) if (cum[k - 1] < 0 && cum[k] >= 0) { k0 = k; break; }
        if (ch.pb && k0 > 0) {
          const fr = -cum[k0 - 1] / (cum[k0] - cum[k0 - 1]), xp = CX(k0 - 1) + slot * fr, yp = Y(0);
          const lab = clean(ch.pbLabel || 'PAYBACK'), lw = textW(lab, 5.6, true) + 3.2;
          line(xp, py, xp, py + ph, { color: C.amber, sw: 0.35, dash: [0.9, 0.7] });
          const lx = Math.min(xp + 1.8, px + pw2 - lw), ly = Math.min(yp + 1.6, py + ph - 4);
          rect(lx, ly, lw, 3.8, { r: 0.8, fill: '#FFFFFF', stroke: C.amber, sw: 0.25 });
          text(lx + lw / 2, ly + 2.8, lab, 5.6, { bold: true, color: C.amber, anchor: 'middle', spacing: 0.2 });
          circ(xp, yp, 1.35, { fill: C.amber, stroke: '#FFFFFF', sw: 0.4 });
        }
      }
    } else if (ch.empty) text(P + wc / 2, y3 + h3 / 2, ch.empty, 7, { anchor: 'middle', color: C.mut });

    card(xk, y3, wk, h3);
    const ks = (M.kpis || []).slice(0, 4), kw = (wk - 8) / 4, kh = 27;
    ks.forEach((k, i) => {
      const x = xk + 4 + i * kw, cx = x + 3;
      if (i) line(x, y3 + 5, x, y3 + kh, { color: C.line, sw: 0.3 });
      text(cx, y3 + 9, clean(k.lab).toUpperCase(), 6.3, { bold: true, color: C.mut, spacing: 0.25 });
      const v = fit(clean(k.val), 14, true, kw - 6, 9);
      text(cx, y3 + 18, v.s, v.pt, { bold: true, color: k.tone ? tone(k.tone) : C.ink, num: true });
      wrap(k.sub || '', 5.8, false, kw - 6, 2).forEach((l, j) => text(cx, y3 + 22.3 + j * 2.9, l, 5.8, { color: C.mut, num: true }));
    });
    const sy = y3 + kh + 3.5, sh = h3 - kh - 7.5, sx = xk + 5, sw = wk - 10, sp = M.strip || {};
    rect(sx, sy, sw, sh, { r: 1.8, fill: C.soft, stroke: C.line, sw: 0.3 });
    circ(sx + 5, sy + 5.3, 1.6, { fill: tone(sp.tone) });
    text(sx + 8.6, sy + 6.4, ell(clean(sp.title), 7.5, true, sw - 12), 7.5, { bold: true });
    let ly = sy + 11.2;
    for (const l of sp.lines || []) {
      const ws = wrap(l, 6.8, false, sw - 12, 2);
      for (const w of ws) { if (ly > sy + sh - 1.5) break; text(sx + 8.6, ly, w, 6.8, { color: C.ink }); ly += 3.5; }
      ly += 0.6;
    }

    /* Band 4: methodology note, link and QR code. */
    const y4 = H - P - fh, qs = 13, xq = P + IW - qs, lk = M.link;
    const ft = M.foot || {}, nw = IW - (lk ? 58 : 70);
    wrap(ft.note || '', 6.3, false, nw, 2).forEach((l, k) => text(P + 1, y4 + 4.6 + k * 3.2, l, 6.3, { color: C.mut, num: true }));
    if (ft.sign) text(P + 1, y4 + 12.4, ft.sign, 6.3, { bold: true, color: C.ink });
    if (lk && lk.url) {
      const mods = qr(lk.url);
      if (mods) {
        const nmod = mods.length, ms = qs / nmod;
        rect(xq - 0.6, y4 + 0.4, qs + 1.2, qs + 1.2, { r: 0.6, fill: '#FFFFFF' });
        it.push({ t: 'qr', x: xq, y: y4 + 1, s: qs, ms, mods });
        text(xq - 1.4, y4 + qs + 0.6, M.qrCap || 'QR', 5, { anchor: 'end', color: C.mut, bold: true });
      }
      const lab = clean(lk.label), lw = textW(lab, 7.5, true), lx = xq - 5 - lw, lyy = y4 + 6.2;
      const ix = lx - 6.5;
      rect(ix, lyy - 2.5, 3.4, 1.9, { r: 0.95, stroke: C.teal, sw: 0.4 });
      rect(ix + 1.9, lyy - 1.6, 3.4, 1.9, { r: 0.95, stroke: C.teal, sw: 0.4 });
      text(lx, lyy, lab, 7.5, { bold: true, color: C.teal, underline: true });
      if (lk.sub) text(xq - 5, lyy + 4, ell(clean(lk.sub), 5.8, false, 50), 5.8, { anchor: 'end', color: C.mut });
      it.push({ t: 'link', x: ix - 1, y: lyy - 4.2, w: xq - 4 - ix + 1, h: 9.5, url: lk.url });
      it.push({ t: 'link', x: xq, y: y4 + 1, w: qs, h: qs, url: lk.url });
    } else if (M.linkHint) wrap(M.linkHint, 6, false, 60, 2).forEach((l, k) => text(P + IW, y4 + 4.6 + k * 3.1, l, 6, { anchor: 'end', color: C.mut }));
    return { W, H, items: it, url: lk && lk.url ? lk.url : '' };
  }

  const ex = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const f2 = (v) => Math.round(v * 100) / 100;
  function qrRuns(o, cb) {
    o.mods.forEach((row, r) => { let c = 0; while (c < row.length) { if (!row[c]) { c++; continue; } let e = c; while (e < row.length && row[e]) e++; cb(o.x + c * o.ms, o.y + r * o.ms, (e - c) * o.ms, o.ms); c = e; } });
  }
  /* SVG in millimetres; links are real <a href>. */
  function svg(L, o) {
    o = o || {};
    const p = [];
    for (const i of L.items) {
      if (i.t === 'rect') p.push(`<rect x="${f2(i.x)}" y="${f2(i.y)}" width="${f2(i.w)}" height="${f2(i.h)}"${i.r ? ` rx="${i.r}"` : ''} fill="${i.fill || 'none'}"${i.stroke ? ` stroke="${i.stroke}" stroke-width="${i.sw}"` : ''}/>`);
      else if (i.t === 'text') p.push(`<text x="${f2(i.x)}" y="${f2(i.y)}" font-size="${f2(i.pt * PT)}"${i.bold ? ' font-weight="700"' : ''} fill="${i.color}"${i.op ? ` fill-opacity="${i.op}"` : ''}${i.anchor !== 'start' ? ` text-anchor="${i.anchor}"` : ''}${i.spacing ? ` letter-spacing="${i.spacing * 0.35}"` : ''}${i.underline ? ' text-decoration="underline"' : ''}>${ex(i.s)}</text>`);
      else if (i.t === 'line') p.push(`<line x1="${f2(i.x1)}" y1="${f2(i.y1)}" x2="${f2(i.x2)}" y2="${f2(i.y2)}" stroke="${i.color}" stroke-width="${i.sw}"${i.dash ? ` stroke-dasharray="${i.dash.join(' ')}"` : ''}/>`);
      else if (i.t === 'circle') p.push(`<circle cx="${f2(i.cx)}" cy="${f2(i.cy)}" r="${i.r}" fill="${i.fill || 'none'}"${i.stroke ? ` stroke="${i.stroke}" stroke-width="${i.sw}"` : ''}/>`);
      else if (i.t === 'poly') p.push(`<polyline points="${i.pts.map((q) => f2(q[0]) + ',' + f2(q[1])).join(' ')}" fill="none" stroke="${i.color}" stroke-width="${i.sw}" stroke-linejoin="round" stroke-linecap="round"/>`);
      else if (i.t === 'img') p.push(`<image href="${ex(i.src)}" x="${f2(i.x)}" y="${f2(i.y)}" width="${i.w}" height="${i.h}" preserveAspectRatio="xMidYMid slice"/>`);
      else if (i.t === 'qr') { let d = ''; qrRuns(i, (x, y, w, h) => { d += `M${f2(x)} ${f2(y)}h${f2(w)}v${f2(h)}h${f2(-w)}z`; }); p.push(`<path d="${d}" fill="#000000" shape-rendering="crispEdges"/>`); }
      else if (i.t === 'link') p.push(`<a href="${ex(i.url)}" target="_blank" rel="noopener"><rect x="${f2(i.x)}" y="${f2(i.y)}" width="${f2(i.w)}" height="${f2(i.h)}" fill="#ffffff" fill-opacity="0"/></a>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L.W} ${L.H}"${o.mm ? ` width="${L.W}mm" height="${L.H}mm"` : ''} role="img"${o.label ? ` aria-label="${ex(o.label)}"` : ''} font-family="Helvetica, Arial, sans-serif" style="font-variant-numeric:tabular-nums;display:block">${p.join('')}</svg>`;
  }
  /* The same layout drawn with jsPDF (unit mm), from ox, oy. Text stays text and links stay links. */
  function pdf(doc, L, ox, oy) {
    const X = (x) => ox + x, Y = (y) => oy + y;
    for (const i of L.items) {
      if (i.t === 'rect') {
        const st = i.fill && i.stroke ? 'FD' : i.fill ? 'F' : 'S';
        if (i.fill) doc.setFillColor(i.fill);
        if (i.stroke) { doc.setDrawColor(i.stroke); doc.setLineWidth(i.sw); }
        if (i.r) doc.roundedRect(X(i.x), Y(i.y), i.w, i.h, i.r, i.r, st); else doc.rect(X(i.x), Y(i.y), i.w, i.h, st);
      } else if (i.t === 'text') {
        doc.setFont('helvetica', i.bold ? 'bold' : 'normal'); doc.setFontSize(i.pt);
        let col = i.color;
        if (i.op && col === '#FFFFFF') col = '#E6F4F1';
        doc.setTextColor(col);
        const opt = { align: i.anchor === 'end' ? 'right' : i.anchor === 'middle' ? 'center' : 'left' };
        if (i.spacing) opt.charSpace = i.spacing * 0.35;
        doc.text(i.s, X(i.x), Y(i.y), opt);
        if (i.underline) { const w = textW(i.s, i.pt, i.bold); doc.setDrawColor(col); doc.setLineWidth(0.2); doc.line(X(i.x), Y(i.y) + 0.6, X(i.x) + w, Y(i.y) + 0.6); }
      } else if (i.t === 'line') {
        doc.setDrawColor(i.color); doc.setLineWidth(i.sw);
        if (i.dash) doc.setLineDashPattern(i.dash, 0);
        doc.line(X(i.x1), Y(i.y1), X(i.x2), Y(i.y2));
        if (i.dash) doc.setLineDashPattern([], 0);
      } else if (i.t === 'circle') {
        if (i.fill) doc.setFillColor(i.fill);
        if (i.stroke) { doc.setDrawColor(i.stroke); doc.setLineWidth(i.sw); }
        doc.circle(X(i.cx), Y(i.cy), i.r, i.fill && i.stroke ? 'FD' : i.fill ? 'F' : 'S');
      } else if (i.t === 'poly') {
        doc.setDrawColor(i.color); doc.setLineWidth(i.sw); if (doc.setLineJoin) doc.setLineJoin('round');
        const d = []; for (let k = 1; k < i.pts.length; k++) d.push([i.pts[k][0] - i.pts[k - 1][0], i.pts[k][1] - i.pts[k - 1][1]]);
        doc.lines(d, X(i.pts[0][0]), Y(i.pts[0][1]), [1, 1], 'S', false);
      } else if (i.t === 'img') {
        try { const fm = /^data:image\/png/.test(i.src) ? 'PNG' : 'JPEG'; doc.addImage(i.src, fm, X(i.x), Y(i.y), i.w, i.h); } catch (e) { /* a picture that cannot be read is left out */ }
      } else if (i.t === 'qr') {
        doc.setFillColor('#000000');
        qrRuns(i, (x, y, w, h) => doc.rect(X(x), Y(y), w + 0.01, h + 0.01, 'F'));
      } else if (i.t === 'link') doc.link(X(i.x), Y(i.y), i.w, i.h, { url: i.url });
    }
  }
  self.FBCOnePage = { layout, svg, pdf, qr, clean, textW, wrap, C };
})();
